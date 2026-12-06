// Peek's API on Cloudflare, and the Durable Object that runs each friendship on time.
import { DurableObject, env } from 'cloudflare:workers';
import { getContainer } from '@cloudflare/containers';
import { canonOf, characterSlugs, refKey } from './character.ts';
import { Darkroom } from './darkroom.ts';
import { receive, seenAt, step } from './harness.ts';
import { mediaUrl } from './media.ts';
import * as store from './store.ts';

export { Darkroom };

/**
 * One per user and character. Its alarm is the character's clock: it answers when a reply is due,
 * plans their days, and checks every so often whether they'd reach out. Turns never overlap.
 */
export class Friend extends DurableObject<Env> {
  async wake(userId: string, slug: string) {
    await this.ctx.storage.put('who', { userId, slug });
    await this.ctx.storage.setAlarm(Date.now());
  }

  async alarm() {
    const who = await this.ctx.storage.get<{ userId: string; slug: string }>('who');
    if (!who) return;
    let next = Date.now() + 60_000;
    try {
      next = (await step(who.userId, who.slug, new Date()))?.getTime() ?? Infinity;
    } catch (e) {
      console.error(`friend ${who.userId}/${who.slug}:`, e); // try again in a minute
    }
    if (next !== Infinity) await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }
}

const friend = (userId: string, slug: string) => env.FRIEND.get(env.FRIEND.idFromName(`${userId}/${slug}`));

const json = (data: unknown, status = 200) => Response.json(data, { status });
const fail = (status: number, error: string) => json({ error }, status);

function messageOut(m: store.Message, images: Map<number, store.Image>) {
  const im = m.image_id ? images.get(m.image_id) : undefined;
  return { id: m.id, sender: m.sender, kind: m.kind, text: m.text, image: im ? mediaUrl(im.key) : null, sentAt: m.sent_at.toISOString() };
}

const isTyping = (rel: store.Relationship, now: Date) => !!rel.typing_until && rel.typing_until > now;

function characterOut(slug: string) {
  const c = canonOf(slug);
  return {
    slug, name: c.name, age: c.age, home: c.home, does: c.does, tagline: c.tagline, starters: c.starters,
    photo: mediaUrl(refKey(slug, slug)), // the full 9:16 portrait
    avatar: mediaUrl(`avatars/${slug}.jpg`), // a square crop around their face (scripts/upload-refs.ts)
  };
}

async function route(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);

  // Photos are public by their unguessable keys, so apps and the model can load them.
  if (parts[0] === 'media' && (req.method === 'GET' || req.method === 'HEAD')) {
    const key = parts.slice(1).join('/');
    const obj = req.method === 'HEAD' ? await env.MEDIA.head(key) : await env.MEDIA.get(key);
    if (!obj) return new Response('not found', { status: 404 });
    // Chat photos never change; reference photos and avatars can be redrawn under the same key.
    const cache = key.startsWith('media/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
    const headers = new Headers({ etag: obj.httpEtag, 'cache-control': cache });
    obj.writeHttpMetadata(headers);
    return new Response(req.method === 'HEAD' ? null : (obj as R2ObjectBody).body, { headers });
  }
  if (url.pathname === '/') return new Response('peek');

  // The app calls everything below /admin directly. Until there's sign-in, a user is whoever holds their
  // (random) id, and writes are rate-limited per address so nobody can run up the model plans.
  if (parts[0] === 'admin' && req.headers.get('authorization') !== `Bearer ${env.PEEK_API_TOKEN}`) return fail(401, 'unauthorized');
  if (parts[0] !== 'admin' && (req.method === 'PUT' || req.method === 'POST')) {
    const { success } = await env.WRITES.limit({ key: req.headers.get('cf-connecting-ip') ?? 'unknown' });
    if (!success) return fail(429, 'slow down');
  }

  // GET /characters
  if (req.method === 'GET' && url.pathname === '/characters') return json(characterSlugs().map(characterOut));

  // PUT /admin/codex-auth: base64 of a Codex auth.json, the darkroom's sign-in (it keeps the refreshed one after that)
  if (url.pathname === '/admin/codex-auth' && req.method === 'PUT') {
    await getContainer(env.DARKROOM as unknown as DurableObjectNamespace<Darkroom>, 'darkroom').seed((await req.text()).trim());
    return json({ ok: true });
  }

  // PUT /admin/media/<key>: reference photos, uploaded by scripts/upload-refs.ts
  if (parts[0] === 'admin' && parts[1] === 'media' && req.method === 'PUT') {
    await env.MEDIA.put(parts.slice(2).join('/'), req.body, { httpMetadata: { contentType: req.headers.get('content-type') ?? 'image/jpeg' } });
    return json({ ok: true });
  }

  if (parts[0] !== 'users' || !parts[1]) return fail(404, 'not found');
  const userId = decodeURIComponent(parts[1]);

  // PUT /users/:id {name, timezone}
  if (parts.length === 2 && req.method === 'PUT') {
    const body = await req.json<{ name?: string; timezone?: string }>();
    if (!body.name) return fail(400, 'name is required');
    const timezone = body.timezone ?? 'America/Los_Angeles';
    try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }); } catch { return fail(400, 'unknown timezone'); }
    return json(await store.upsertUser({ id: userId, name: body.name, timezone }));
  }
  const user = await store.getUser(userId);
  if (!user) return fail(404, 'no such user; PUT /users/:id first');

  // GET /users/:id/friends
  if (parts.length === 3 && parts[2] === 'friends' && req.method === 'GET') {
    const rels = await store.relationshipsOf(userId);
    return json(await Promise.all(rels.filter((r) => characterSlugs().includes(r.character_slug)).map(async (r) => {
      const last = await store.lastMessage(r.id);
      const images = await store.getImages(r.id, last?.image_id ? [last.image_id] : []);
      return { ...characterOut(r.character_slug), lastMessage: last ? messageOut(last, images) : null, typing: isTyping(r, new Date()), readThrough: r.read_through };
    })));
  }

  if (parts[2] !== 'friends' || !parts[3]) return fail(404, 'not found');
  const slug = parts[3];
  if (!characterSlugs().includes(slug)) return fail(404, 'no such character');

  // POST /users/:id/friends/:slug  (add a friend; they may say hi first)
  if (parts.length === 4 && req.method === 'POST') {
    await store.relationshipFor(userId, slug);
    await friend(userId, slug).wake(userId, slug);
    return json(characterOut(slug));
  }

  // POST /users/:id/friends/:slug/messages {text?, image?: base64 or data URL}
  if (parts[4] === 'messages' && req.method === 'POST') {
    const body = await req.json<{ text?: string; image?: string }>();
    let image: { bytes: Uint8Array; contentType: string } | undefined;
    if (body.image) {
      const m = body.image.match(/^data:(image\/[\w.+-]+);base64,(.*)$/s);
      const bytes = new Uint8Array(Buffer.from(m ? m[2] : body.image, 'base64'));
      if (bytes.length > 10 * 1024 * 1024) return fail(413, 'image over 10 MB');
      image = { bytes, contentType: m?.[1] ?? 'image/jpeg' };
    }
    if (!body.text?.trim() && !image) return fail(400, 'text or image is required');
    const { message, seenAt: at } = await receive(userId, slug, { text: body.text, image }, new Date());
    await friend(userId, slug).wake(userId, slug);
    const images = await store.getImages(message.relationship_id, message.image_id ? [message.image_id] : []);
    return json({ message: messageOut(message, images), seenAt: at?.toISOString() ?? null });
  }

  // GET /users/:id/friends/:slug/messages?after=<id>
  if (parts[4] === 'messages' && req.method === 'GET') {
    const rel = await store.findRelationship(userId, slug);
    if (!rel) return json({ messages: [], seenAt: null, typing: false, readThrough: 0 });
    const msgs = await store.messagesAfter(rel.id, Number(url.searchParams.get('after') ?? 0), 200);
    const images = await store.getImages(rel.id, msgs.flatMap((m) => (m.image_id ? [m.image_id] : [])));
    // seenAt: when they'll read what's waiting for them, as it stands now (it moves if they turn out to be asleep).
    const now = new Date();
    return json({ messages: msgs.map((m) => messageOut(m, images)), seenAt: (await seenAt(rel, now))?.toISOString() ?? null, typing: isTyping(rel, now), readThrough: rel.read_through });
  }

  return fail(404, 'not found');
}

// The web build of the app calls from another origin.
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS', 'access-control-allow-headers': 'content-type, authorization' };

export default {
  async fetch(req: Request) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res: Response;
    try {
      res = await route(req);
    } catch (e) {
      console.error(e);
      res = fail(500, (e as Error).message);
    }
    res = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
} satisfies ExportedHandler<Env>;

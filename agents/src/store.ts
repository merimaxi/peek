// Every read and write of the harness's tables, in D1. Times are stored as epoch ms and read back as Dates.
import { env } from 'cloudflare:workers';
import type { Call, Usage } from './model.ts';

export type User = { id: string; name: string; timezone: string };
export type Relationship = {
  id: number; user_id: string; character_slug: string; storylines: string;
  reply_due_at: Date | null; last_proactive_at: Date | null; remembered_through: number; typing_until: Date | null; read_through: number;
};
export type Image = {
  id: number; relationship_id: number; owner: 'user' | 'character'; key: string;
  width: number | null; height: number | null; description: string | null; prompt: string | null;
};
export type Message = {
  id: number; relationship_id: number; sender: 'user' | 'character'; kind: 'text' | 'snap';
  text: string | null; image_id: number | null; sent_at: Date;
};
export type Memory = {
  id: number; kind: 'fact' | 'episode' | 'followup' | 'rapport'; text: string;
  photo_ids: number[]; due_at: Date | null; created_at: Date;
};
export type LifeEntry = {
  id: number; starts_at: Date; ends_at: Date; activity: string; place: string | null;
  availability: 'free' | 'busy' | 'asleep'; mood: string | null; snap_worthy: boolean; source: 'planned' | 'improvised';
};
export type NewLifeEntry = Omit<LifeEntry, 'id'>;

type Row = Record<string, unknown>;
const q = (sql: string, ...args: unknown[]) => env.DB.prepare(sql).bind(...args.map((a) => (a === undefined ? null : a)));
const all = async (sql: string, ...args: unknown[]) => (await q(sql, ...args).all<Row>()).results;
const first = (sql: string, ...args: unknown[]) => q(sql, ...args).first<Row>();
const ms = (d: Date | null | undefined) => (d ? d.getTime() : null);
const date = (v: unknown) => (v == null ? null : new Date(v as number));

const toRel = (r: Row): Relationship => ({
  id: r.id as number, user_id: r.user_id as string, character_slug: r.character_slug as string, storylines: r.storylines as string,
  reply_due_at: date(r.reply_due_at), last_proactive_at: date(r.last_proactive_at), remembered_through: r.remembered_through as number,
  typing_until: date(r.typing_until), read_through: r.read_through as number,
});
const toMessage = (r: Row): Message => ({ ...(r as Message), sent_at: new Date(r.sent_at as number) });
const toMemory = (r: Row): Memory => ({
  id: r.id as number, kind: r.kind as Memory['kind'], text: r.text as string,
  photo_ids: JSON.parse(r.photo_ids as string), due_at: date(r.due_at), created_at: new Date(r.created_at as number),
});
const toLife = (r: Row): LifeEntry => ({
  ...(r as LifeEntry), starts_at: new Date(r.starts_at as number), ends_at: new Date(r.ends_at as number), snap_worthy: !!r.snap_worthy,
});

// Users and relationships

export async function upsertUser(u: User) {
  await q(`insert into users (id, name, timezone, created_at) values (?, ?, ?, ?)
           on conflict (id) do update set name = excluded.name, timezone = excluded.timezone`, u.id, u.name, u.timezone, Date.now()).run();
  return u;
}

export async function getUser(id: string) {
  return (await first('select id, name, timezone from users where id = ?', id)) as User | null;
}

export async function relationshipFor(userId: string, slug: string) {
  await q('insert into relationships (user_id, character_slug, created_at) values (?, ?, ?) on conflict (user_id, character_slug) do nothing', userId, slug, Date.now()).run();
  return toRel((await first('select * from relationships where user_id = ? and character_slug = ?', userId, slug))!);
}

export async function findRelationship(userId: string, slug: string) {
  const r = await first('select * from relationships where user_id = ? and character_slug = ?', userId, slug);
  return r ? toRel(r) : null;
}

export async function getRelationship(id: number) {
  return toRel((await first('select * from relationships where id = ?', id))!);
}

export async function relationshipsOf(userId: string) {
  return (await all('select * from relationships where user_id = ? order by id', userId)).map(toRel);
}

export const setReplyDue = (id: number, at: Date | null) => q('update relationships set reply_due_at = ? where id = ?', ms(at), id).run();
export const setProactive = (id: number, at: Date) => q('update relationships set last_proactive_at = ? where id = ?', ms(at), id).run();
/** Everything up to this message was in front of them on a turn. */
export const setReadThrough = (id: number, messageId: number) =>
  q('update relationships set read_through = max(read_through, ?) where id = ?', messageId, id).run();

/** Shows them typing to the user until `until` (a cap in case a turn dies); null stops it. */
export const setTyping = (id: number, until: Date | null) => q('update relationships set typing_until = ? where id = ?', ms(until), id).run();
export const setStorylines = (id: number, s: string) => q('update relationships set storylines = ? where id = ?', s, id).run();

/** Clears the pending reply, unless the user sent more while the character was answering. */
export const answeredThrough = (id: number, seenMessageId: number) => q(
  `update relationships set reply_due_at = null where id = ?1 and not exists
   (select 1 from messages where relationship_id = ?1 and sender = 'user' and id > ?2)`, id, seenMessageId).run();

// Characters

export async function saveCharacterVersion(slug: string, hash: string, canon: unknown) {
  await q('insert into character_versions (slug, hash, canon, created_at) values (?, ?, ?, ?) on conflict (slug, hash) do nothing', slug, hash, JSON.stringify(canon), Date.now()).run();
  return (await first('select id from character_versions where slug = ? and hash = ?', slug, hash))!.id as number;
}

// Images and messages

export async function addImage(i: Omit<Image, 'id'>) {
  const r = await first(`insert into images (relationship_id, owner, key, width, height, description, prompt, created_at)
                         values (?, ?, ?, ?, ?, ?, ?, ?) returning *`, i.relationship_id, i.owner, i.key, i.width, i.height, i.description, i.prompt, Date.now());
  return r as Image;
}

export async function getImages(relationshipId: number, ids: number[]) {
  if (!ids.length) return new Map<number, Image>();
  const rows = await all(`select * from images where relationship_id = ? and id in (select value from json_each(?))`, relationshipId, JSON.stringify(ids));
  return new Map(rows.map((r) => [r.id as number, r as Image]));
}

export async function addMessage(m: Omit<Message, 'id'> & { turn_id?: number | null }) {
  const r = await first(`insert into messages (relationship_id, sender, kind, text, image_id, sent_at, turn_id)
                         values (?, ?, ?, ?, ?, ?, ?) returning *`, m.relationship_id, m.sender, m.kind, m.text, m.image_id, ms(m.sent_at), m.turn_id ?? null);
  return toMessage(r!);
}

export async function messagesAfter(relationshipId: number, afterId: number, limit = 100_000) {
  return (await all('select * from messages where relationship_id = ? and id > ? order by id limit ?', relationshipId, afterId, limit)).map(toMessage);
}

export async function recentMessages(relationshipId: number, n: number) {
  return (await all('select * from messages where relationship_id = ? order by id desc limit ?', relationshipId, n)).map(toMessage).reverse();
}

export async function lastMessage(relationshipId: number) {
  return (await recentMessages(relationshipId, 1))[0] ?? null;
}

// Compaction

export async function lastCompaction(relationshipId: number) {
  return (await first('select through_message_id, summary from compactions where relationship_id = ? order by id desc limit 1', relationshipId)) as
    { through_message_id: number; summary: string } | null;
}

export const addCompaction = (relationshipId: number, throughMessageId: number, summary: string) =>
  q('insert into compactions (relationship_id, through_message_id, summary, created_at) values (?, ?, ?, ?)', relationshipId, throughMessageId, summary, Date.now()).run();

// Memories

export async function activeMemories(relationshipId: number) {
  return (await all(`select * from memories where relationship_id = ? and status = 'active' order by id`, relationshipId)).map(toMemory);
}

export async function dueFollowups(relationshipId: number, now: Date) {
  return (await all(`select * from memories where relationship_id = ? and status = 'active' and kind = 'followup' and due_at <= ? order by due_at`,
    relationshipId, ms(now))).map(toMemory);
}

export type MemoryChanges = {
  add: { kind: Memory['kind']; text: string; photo_ids: number[]; due_at: Date | null }[];
  replace: { id: number; text: string }[];
  done: number[];
  life: NewLifeEntry[];
  photos: { id: number; description: string }[];
};

/** Applies one memory-writer pass and moves the relationship's read marker, all at once. */
export async function applyMemoryChanges(relationshipId: number, sourceIds: number[], throughId: number, c: MemoryChanges) {
  const now = Date.now();
  const src = JSON.stringify(sourceIds);
  await env.DB.batch([
    ...c.add.map((m) => q(`insert into memories (relationship_id, kind, text, photo_ids, source_message_ids, due_at, created_at) values (?, ?, ?, ?, ?, ?, ?)`,
      relationshipId, m.kind, m.text, JSON.stringify(m.photo_ids), src, ms(m.due_at), now)),
    // A replaced memory keeps its kind, photos and due time; the old one points at the new.
    ...c.replace.flatMap((r) => [
      q(`insert into memories (relationship_id, kind, text, photo_ids, source_message_ids, due_at, created_at)
         select relationship_id, kind, ?, photo_ids, ?, due_at, ? from memories where id = ? and relationship_id = ? and status = 'active'`,
        r.text, src, now, r.id, relationshipId),
      q(`update memories set status = 'replaced', replaced_by = last_insert_rowid() where id = ? and relationship_id = ? and status = 'active'`, r.id, relationshipId),
    ]),
    ...(c.done.length ? [q(`update memories set status = 'done' where relationship_id = ? and id in (select value from json_each(?))`, relationshipId, JSON.stringify(c.done))] : []),
    ...c.life.map((e) => insertLife(relationshipId, e)),
    ...c.photos.map((p) => q('update images set description = ? where id = ? and relationship_id = ?', p.description, p.id, relationshipId)),
    q('update relationships set remembered_through = max(remembered_through, ?) where id = ?', throughId, relationshipId),
  ]);
}

// Life log

const insertLife = (relationshipId: number, e: NewLifeEntry) => q(
  `insert into life_log (relationship_id, starts_at, ends_at, activity, place, availability, mood, snap_worthy, source, created_at)
   values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  relationshipId, ms(e.starts_at), ms(e.ends_at), e.activity, e.place, e.availability, e.mood, e.snap_worthy ? 1 : 0, e.source, Date.now());

export async function addLife(relationshipId: number, entries: NewLifeEntry[]) {
  if (entries.length) await env.DB.batch(entries.map((e) => insertLife(relationshipId, e)));
}

/** What they're doing at `at`. Something they said in chat wins over the plan. */
export async function lifeAt(relationshipId: number, at: Date) {
  const r = await first(`select * from life_log where relationship_id = ?1 and starts_at <= ?2 and ends_at > ?2
                         order by (source = 'improvised') desc, id desc limit 1`, relationshipId, ms(at));
  return r ? toLife(r) : null;
}

export async function lifeBetween(relationshipId: number, from: Date, to: Date) {
  return (await all('select * from life_log where relationship_id = ? and starts_at < ? and ends_at > ? order by starts_at, id',
    relationshipId, ms(to), ms(from))).map(toLife);
}

export async function hasPlan(relationshipId: number, from: Date, to: Date) {
  return !!(await first(`select 1 from life_log where relationship_id = ? and source = 'planned' and starts_at >= ? and starts_at < ? limit 1`,
    relationshipId, ms(from), ms(to)));
}

// Recall: search what fell out of the conversation, ranked by how many of the words match, then by recency.

export type Found = { kind: 'memory' | 'message' | 'photo'; id: number; text: string; at: Date; sender?: string };

export async function recall(relationshipId: number, query: string): Promise<Found[]> {
  const words = [...new Set(query.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter((w) => w.length > 1))].slice(0, 8);
  if (!words.length) return [];
  const any = (col: string) => words.map(() => `instr(lower(${col}), ?) > 0`).join(' or ');
  const [mem, msg, img] = await Promise.all([
    all(`select id, text, created_at as at from memories where relationship_id = ? and (${any('text')})`, relationshipId, ...words),
    all(`select id, text, sent_at as at, sender from messages where relationship_id = ? and text is not null and (${any('text')})`, relationshipId, ...words),
    all(`select id, description as text, created_at as at, owner as sender from images where relationship_id = ? and description is not null and (${any('description')})`, relationshipId, ...words),
  ]);
  const found = [
    ...mem.map((r) => ({ kind: 'memory' as const, r })), ...msg.map((r) => ({ kind: 'message' as const, r })), ...img.map((r) => ({ kind: 'photo' as const, r })),
  ].map(({ kind, r }) => {
    const text = r.text as string;
    return { kind, id: r.id as number, text, at: new Date(r.at as number), sender: r.sender as string | undefined, score: words.filter((w) => text.toLowerCase().includes(w)).length };
  });
  return found.sort((a, b) => b.score - a.score || b.at.getTime() - a.at.getTime()).slice(0, 25) as Found[];
}

// Turns

/** Runs `fn` as a recorded turn. */
export async function recorded<T extends { usage?: Usage; calls?: Call[]; output?: string }>(
  relationshipId: number | null, kind: string, characterVersionId: number | null, model: string,
  fn: (turnId: number) => Promise<T>,
): Promise<T> {
  const id = (await first('insert into turns (relationship_id, kind, character_version_id, model, created_at) values (?, ?, ?, ?, ?) returning id',
    relationshipId, kind, characterVersionId, model, Date.now()))!.id as number;
  const t0 = Date.now();
  const finish = (r: { usage?: Usage; calls?: Call[]; output?: string; error?: string }) => q(
    `update turns set prompt_tokens = ?, completion_tokens = ?, cached_tokens = ?, duration_ms = ?, calls = ?, output = ?, error = ? where id = ?`,
    r.usage?.promptTokens ?? null, r.usage?.completionTokens ?? null, r.usage?.cachedTokens ?? null, Date.now() - t0,
    JSON.stringify(r.calls ?? []), r.output ?? null, r.error ?? null, id).run();
  try {
    const r = await fn(id);
    await finish(r);
    return r;
  } catch (e) {
    await finish({ error: (e as Error).stack ?? String(e) });
    throw e;
  }
}

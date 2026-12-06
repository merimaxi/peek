// Chat with a hosted character from a terminal:
//   node --env-file=.env scripts/chat.ts <character> --name <your name> [--user id] [--tz zone] [--open]
// Type to text them; /snap <image> [caption] sends a photo. Their replies show up as they come.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { parseArgs } from 'node:util';

const api = process.env.PEEK_API_URL;
const token = process.env.PEEK_API_TOKEN;
if (!api || !token) throw new Error('PEEK_API_URL and PEEK_API_TOKEN must be set (.env)');

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { user: { type: 'string', default: 'dev' }, name: { type: 'string' }, tz: { type: 'string' }, open: { type: 'boolean', default: false } },
});
const slug = positionals[0];

async function call<T>(method: string, route: string, body?: unknown): Promise<T> {
  const res = await fetch(`${api}${route}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

type Msg = { id: number; sender: string; kind: string; text: string | null; image: string | null; sentAt: string };
const characters = await call<{ slug: string; name: string; age: number; home: string; does: string }[]>('GET', '/characters');
if (!slug || !characters.some((c) => c.slug === slug)) {
  console.log('Characters:\n' + characters.map((c) => `  ${c.slug}: ${c.name}, ${c.age}, ${c.home} — ${c.does}`).join('\n'));
  process.exit(0);
}
const who = characters.find((c) => c.slug === slug)!;
const me = `/users/${encodeURIComponent(values.user!)}`;
if (values.name) await call('PUT', me, { name: values.name, timezone: values.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone });
await call('POST', `${me}/friends/${slug}`);

let after = 0;
const show = (m: Msg) => {
  const from = m.sender === 'user' ? 'you' : who.name.split(' ')[0];
  if (m.kind === 'snap') {
    console.log(`${from} sent a snap${m.text ? `: "${m.text}"` : ''}\n  ${m.image}`);
    if (values.open && m.sender !== 'user' && m.image) spawn('open', [m.image], { stdio: 'ignore', detached: true }).unref();
  } else console.log(`${from}: ${m.text}`);
};
const poll = async () => {
  const { messages } = await call<{ messages: Msg[] }>('GET', `${me}/friends/${slug}/messages?after=${after}`);
  for (const m of messages) { if (m.sender !== 'user' || after === 0) show(m); after = m.id; }
};
await poll();
setInterval(() => poll().catch((e) => console.error(e.message)), 3000);

console.log(`Chatting with ${who.name}. Type to text, /snap <image> [caption] to send a photo, Ctrl-C to leave.`);
for await (const raw of readline.createInterface({ input: process.stdin })) {
  const line = raw.trim();
  if (!line) continue;
  let body: { text?: string; image?: string } = { text: line };
  if (line.startsWith('/snap ')) {
    const [file, ...caption] = line.slice(6).trim().split(/\s+/);
    const bytes = await fs.readFile(path.resolve(file.replace(/^~/, process.env.HOME ?? '~')));
    const type = file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    body = { text: caption.join(' '), image: `data:${type};base64,${bytes.toString('base64')}` };
  }
  const { message, seenAt } = await call<{ message: Msg; seenAt: string }>('POST', `${me}/friends/${slug}/messages`, body);
  after = Math.max(after, message.id);
  const wait = Date.parse(seenAt) - Date.now();
  if (wait > 60_000) console.log(`  (they'll see it around ${new Date(seenAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})`);
}

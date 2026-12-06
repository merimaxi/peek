import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { Persona } from '@/data/personas';
import type { Attachment, Message } from '@/store/peek';

/**
 * Peek's reply engine (client side).
 *
 * Replies come from the server route in `src/app/api/chat+api.ts`, which holds the
 * model credentials. The app never sees an API key.
 *
 * Where the route lives:
 *  - the same origin on web
 *  - EXPO_PUBLIC_PEEK_API_URL on devices (required for release builds)
 *  - otherwise the dev server while developing on a device
 *
 * If no server is configured, or the server has no credentials yet, a small
 * on-device mock answers so the app still demos. Any other failure is thrown,
 * so the chat can say so honestly instead of faking a reply.
 */
function apiUrl() {
  // Web is always served next to the route, so stay same-origin there.
  if (Platform.OS === 'web') return '/api/chat';
  if (process.env.EXPO_PUBLIC_PEEK_API_URL) return process.env.EXPO_PUBLIC_PEEK_API_URL;
  const host = Constants.expoConfig?.hostUri;
  return __DEV__ && host ? `http://${host}/api/chat` : undefined;
}

const HISTORY_LIMIT = 40;
const TIMEOUT_MS = 45_000;

/** A message as plain text, with media named rather than shown. */
export function describe(m: Message) {
  if (!m.media) return m.text;
  const what = m.media.alt ? `[${m.media.kind}: ${m.media.alt}]` : `[sent a ${m.media.kind}]`;
  return m.text ? `${what} ${m.text}` : what;
}

/** One thing a friend sends back: a text, or a photo. */
export type Reply = { text?: string; photo?: { uri: string; alt: string } };

/**
 * Returns one or more replies, in order, the way a person sends a burst of messages.
 * `attachment` is the photo (or video frame) that came with the latest message, for the friend to look at.
 */
export async function getReply(persona: Persona, history: Message[], attachment?: Attachment): Promise<Reply[]> {
  const url = apiUrl();
  if (!url) return mock(persona, history);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        personaId: persona.id,
        messages: history.slice(-HISTORY_LIMIT).map((m) => ({ role: m.from === 'me' ? 'user' : 'assistant', content: describe(m) })),
        image: attachment,
      }),
    });
    // The server is up but has no model credentials yet: stay in demo mode.
    if (res.status === 503) return mock(persona, history);
    if (!res.ok) throw new Error(`Peek API ${res.status}`);
    const data = (await res.json()) as { messages: Reply[] };
    if (!data.messages?.length) throw new Error('Peek API returned no reply');
    return data.messages;
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── Demo mode ───────────────────────── */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

const VOICE: Record<string, string[]> = {
  dani: ["ok so what's the smallest version of that. like ten minutes small", 'when. give me a time, not a vibe'],
  eli: ['Short version: it scatters. Want the real version? It involves why sunsets are red.', "Honestly nobody fully knows. Here's the best current guess."],
  rae: ["what's in the fridge. I'll work with anything", "add an egg to it. I'm serious, that fixes most lunches"],
  dre: ['Three days is plenty. Squat, press, pull. Tell me what you have to lift with.', 'Good. Same weight next time, one more rep.'],
  june: ['ok. in for four, out for six. three rounds, then tell me the number again', "you don't have to solve it tonight. what's the loudest part"],
  tess: ['no to the second one. yes to the first with different shoes', "what's the weather doing. that decides the jacket"],
  owen: ['Start with one number: what lands in your account each month?', "That's normal. Most people don't know theirs either."],
  nora: ["Here's what they're really asking with that question.", 'Lead with the result. One line, one number.'],
  finn: ['NO. ok continue', "respectfully that's the most you thing you could have done"],
  ines: ['Casi. "Estoy cansado", not "soy cansado". Soy would mean you are a tiring person.', '¿Y qué pediste? Dímelo en español, I will help.'],
};

async function mock(p: Persona, history: Message[]): Promise<Reply[]> {
  await wait(700 + Math.random() * 700);
  const last = [...history].reverse().find((m) => m.from === 'me')?.text.toLowerCase() ?? '';
  if (/^(hi|hey|hello|yo|sup|hola)\b/.test(last)) return [{ text: p.greeting }];
  return [{ text: pick(VOICE[p.id] ?? ['Tell me more.']) }];
}

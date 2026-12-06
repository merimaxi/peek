/**
 * The client side of Peek's API: the agents Worker on Cloudflare, called directly from every
 * platform. It holds the model keys; the app holds none. Set EXPO_PUBLIC_PEEK_API_URL to point a
 * build at another deployment.
 */
const API_URL = (process.env.EXPO_PUBLIC_PEEK_API_URL ?? 'https://peek-api.nick-401.workers.dev').replace(/\/+$/, '');

/** Someone you can add, as the agents API describes them. */
export type Character = {
  slug: string;
  /** Full name, e.g. "Juno Reyes". The app shows `first`. */
  name: string;
  first: string;
  age: number;
  home: string;
  /** What they do, in a sentence (written for the model, so lowercase). */
  does: string;
  /** Their one-line bio, in their own voice. */
  tagline: string;
  starters: string[];
  /** Public portrait URL (9:16), for full-screen views. */
  photo: string;
  /** Square crop around their face, for avatars. */
  avatar: string;
};

export type ChatMessage = {
  id: number;
  sender: 'user' | 'character';
  kind: 'text' | 'snap';
  text: string | null;
  /** Public photo URL, for snaps. */
  image: string | null;
  sentAt: string;
};

/** `typing`: they're writing to you right now. `readThrough`: the newest message of yours they've read. */
export type Friend = Character & { lastMessage: ChatMessage | null; typing: boolean; readThrough: number };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 30_000;

async function call<T>(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) throw new ApiError(res.status, data?.error ?? `Peek API ${res.status}`);
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

type RawCharacter = Omit<Character, 'first'>;
const withFirst = <T extends RawCharacter>(c: T) => ({ ...c, first: c.name.split(' ')[0] ?? c.name });
const u = (id: string) => `/users/${encodeURIComponent(id)}`;

export const api = {
  characters: async () => (await call<RawCharacter[]>('GET', '/characters')).map(withFirst),

  putUser: (id: string, name: string, timezone?: string) => call<unknown>('PUT', u(id), { name, timezone }),

  friends: async (id: string): Promise<Friend[]> =>
    (await call<(RawCharacter & { lastMessage: ChatMessage | null; typing: boolean; readThrough: number })[]>('GET', `${u(id)}/friends`)).map(withFirst),

  addFriend: (id: string, slug: string) => call<RawCharacter>('POST', `${u(id)}/friends/${slug}`),

  /** The chat after `after`, when they'll read what's waiting for them (null if nothing is), whether they're typing, and what they've read. */
  messages: (id: string, slug: string, after = 0) =>
    call<{ messages: ChatMessage[]; seenAt: string | null; typing: boolean; readThrough: number }>('GET', `${u(id)}/friends/${slug}/messages${after ? `?after=${after}` : ''}`),

  /** `image` is a JPEG data URL or bare base64. Returns the stored message and when they'll read it (null: not known yet). */
  send: (id: string, slug: string, msg: { text?: string; image?: string }) =>
    call<{ message: ChatMessage; seenAt: string | null }>('POST', `${u(id)}/friends/${slug}/messages`, msg),
};

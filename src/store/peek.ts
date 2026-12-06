import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { api, ApiError, type Character, type ChatMessage } from '@/lib/api';
import { haptic } from '@/lib/haptics';

/**
 * Peek's client state. The server (the agents API) owns friends and chats; this store keeps a
 * cache of them so the app opens instantly, plus what only this device knows: who you are,
 * what you've read, messages still on their way out, and when each chat's messages disappear.
 *
 * Disappearing is only about what this screen shows: the server keeps the whole conversation, so a
 * friend still remembers what you talked about after it's gone from your chat.
 */

export type Media = {
  kind: 'photo' | 'video';
  uri: string;
  /** Width divided by height. */
  aspect: number;
  /** Still frame to show for a video. */
  poster?: string;
  /** Video length in milliseconds. */
  duration?: number;
};

/** When a chat's messages disappear: after viewing (the default), 24 hours after viewing, or never. */
export type Expiry = 'view' | 'day' | 'keep';

/** The JPEG a friend looks at: the photo, or one frame of a video. */
export type Attachment = { base64: string; mediaType: 'image/jpeg' };

/** A message you sent that the server hasn't confirmed yet. */
export type Outgoing = {
  key: string;
  text?: string;
  /** The photo or video, shown while it uploads. */
  media?: Media;
  /** What the friend gets to see of it, as a data URL, kept to retry with. */
  dataUrl?: string;
  status: 'sending' | 'failed';
  at: number;
};

type PeekState = {
  userId: string;
  name: string;
  characters: Character[];
  friends: string[];
  /** Each chat, oldest first, as the server has it. */
  threads: Record<string, ChatMessage[]>;
  /** The newest message id fetched from the server for each chat; the next fetch starts after it. */
  synced: Record<string, number>;
  /** The newest message id you've seen in each chat. Their messages after it are unread. */
  lastSeen: Record<string, number>;
  /** Snaps opened from stories, by message id. */
  seenSnaps: Record<string, true>;
  /** Each chat's disappearing rule; unset is 'view'. */
  expiry: Record<string, Expiry>;
  /** When you left a chat with each message on screen, by message id. Messages disappear counting from then. */
  viewedAt: Record<string, number>;
  /** Messages you held to keep past their chat's rule, by message id. */
  saved: Record<string, true>;
  /** Photos and videos you sent, as this device has them (the server has only a still), by message id. */
  sentMedia: Record<string, Media>;

  /** Not persisted. */
  outbox: Record<string, Outgoing[]>;
  /** Who's writing to you right now, as the server last said. */
  typing: Record<string, boolean>;
  /** The newest message of yours each friend has read, as the server last said. */
  readThrough: Record<string, number>;
  charactersError: boolean;
  hydrated: boolean;

  setName: (name: string) => Promise<void>;
  loadCharacters: () => Promise<void>;
  syncFriends: () => Promise<void>;
  /** Fetch new messages in one chat. Resolves to how many new messages the character sent. */
  syncThread: (slug: string) => Promise<number>;
  addFriend: (slug: string) => Promise<boolean>;
  send: (slug: string, msg: { text?: string; media?: Media; attachment?: Attachment }) => void;
  retry: (slug: string, key: string) => void;
  discard: (slug: string, key: string) => void;
  markSeen: (slug: string) => void;
  markSnapSeen: (id: number) => void;
  setExpiry: (slug: string, expiry: Expiry) => void;
  toggleSaved: (id: number) => void;
  /** Call when the chat screen closes: everything in it counts as viewed, and starts to disappear by the chat's rule. */
  leaveChat: (slug: string) => void;
};

const newId = () => `u-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
const deviceTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

/** Merge server messages into a thread by id, oldest first. */
function merge(thread: ChatMessage[] | undefined, incoming: ChatMessage[]) {
  const byId = new Map((thread ?? []).map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

const PAGE = 200; // the API returns at most this many messages per call

/** Web pages are also rendered on the server, where there's nothing to persist to. */
const onServer = typeof window === 'undefined';
const serverStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

export const usePeek = create<PeekState>()(
  persist(
    (set, get) => {
      /* The user exists on the server once per launch (and again whenever their name changes). */
      let userReady: Promise<void> | null = null;
      const ensureUser = (force = false) => {
        if (force || !userReady) {
          const { userId, name } = get();
          userReady = api.putUser(userId, name, deviceTimezone()).then(
            () => undefined,
            (e) => {
              userReady = null;
              throw e;
            },
          );
        }
        return userReady;
      };
      /** Run a user-scoped call; if the server has lost the user, recreate them and try once more. */
      const asUser = async <T,>(fn: () => Promise<T>) => {
        await ensureUser();
        try {
          return await fn();
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404 && /no such user/.test(e.message))) throw e;
          await ensureUser(true);
          return fn();
        }
      };

      const inflight = new Map<string, Promise<number>>();
      /** Friends being added right now, kept in the list even if a sync lands before the server has them. */
      const adding = new Set<string>();

      const deliver = async (slug: string, item: Outgoing) => {
        const setItem = (patch: Partial<Outgoing> | null) =>
          set((s) => ({
            outbox: {
              ...s.outbox,
              [slug]: (s.outbox[slug] ?? []).flatMap((o) => (o.key !== item.key ? [o] : patch ? [{ ...o, ...patch }] : [])),
            },
          }));
        setItem({ status: 'sending' });
        try {
          if (!get().friends.includes(slug) && !(await get().addFriend(slug))) throw new Error('could not add friend');
          const { message } = await asUser(() =>
            api.send(get().userId, slug, { text: item.text, image: item.dataUrl }),
          );
          const media = item.media;
          set((s) => ({
            threads: { ...s.threads, [slug]: merge(s.threads[slug], [message]) },
            sentMedia: media ? { ...s.sentMedia, [message.id]: media } : s.sentMedia,
          }));
          setItem(null);
        } catch (e) {
          console.warn('[peek] send failed', e);
          setItem({ status: 'failed' });
        }
      };

      return {
        // EXPO_PUBLIC_PEEK_USER_ID pins a fresh install to a known test user; unset, each install makes its own.
        userId: process.env.EXPO_PUBLIC_PEEK_USER_ID || newId(),
        name: '',
        characters: [],
        friends: [],
        threads: {},
        synced: {},
        lastSeen: {},
        seenSnaps: {},
        expiry: {},
        viewedAt: {},
        saved: {},
        sentMedia: {},
        outbox: {},
        typing: {},
        readThrough: {},
        charactersError: false,
        hydrated: false,

        setName: async (name) => {
          const clean = name.trim();
          if (!clean) return;
          // Save it on the server first, so a failure leaves you where you were.
          await api.putUser(get().userId, clean, deviceTimezone());
          userReady = Promise.resolve();
          set({ name: clean });
        },

        loadCharacters: async () => {
          try {
            const characters = await api.characters();
            set({ characters, charactersError: false });
          } catch (e) {
            console.warn('[peek] could not load characters', e);
            set({ charactersError: true });
          }
        },

        syncFriends: async () => {
          const list = await asUser(() => api.friends(get().userId));
          set((s) => {
            // Friends carry the character too; keep the cast current with what they say.
            const bySlug = new Map(s.characters.map((c) => [c.slug, c]));
            for (const { lastMessage: _last, typing: _typing, readThrough: _read, ...c } of list) bySlug.set(c.slug, c);
            const friends = list.map((f) => f.slug);
            return {
              friends: [...[...adding].filter((slug) => !friends.includes(slug)), ...friends],
              characters: [...bySlug.values()],
              typing: Object.fromEntries(list.map((f) => [f.slug, f.typing])),
              readThrough: { ...s.readThrough, ...Object.fromEntries(list.map((f) => [f.slug, f.readThrough])) },
            };
          });
          await Promise.all(
            list.filter((f) => f.lastMessage && f.lastMessage.id > (get().synced[f.slug] ?? 0)).map((f) => get().syncThread(f.slug)),
          );
        },

        syncThread: (slug) => {
          const running = inflight.get(slug);
          if (running) return running;
          const run = (async () => {
            const { userId } = get();
            const start = get().synced[slug] ?? 0;
            const fresh: ChatMessage[] = [];
            let typing = false;
            let read = 0;
            for (let after = start; ; ) {
              const page = await asUser(() => api.messages(userId, slug, after));
              fresh.push(...page.messages);
              typing = page.typing;
              read = page.readThrough;
              if (page.messages.length < PAGE) break;
              after = page.messages[page.messages.length - 1].id;
            }
            const theirs = fresh.filter((m) => m.sender === 'character');
            set((s) => {
              const live = { typing: { ...s.typing, [slug]: typing }, readThrough: { ...s.readThrough, [slug]: read } };
              if (fresh.length === 0) return live;
              return {
                ...live,
                threads: { ...s.threads, [slug]: merge(s.threads[slug], fresh) },
                synced: { ...s.synced, [slug]: Math.max(start, ...fresh.map((m) => m.id)) },
              };
            });
            return start === 0 ? 0 : theirs.length;
          })().finally(() => inflight.delete(slug));
          inflight.set(slug, run);
          return run;
        },

        addFriend: async (slug) => {
          if (get().friends.includes(slug)) return true;
          haptic.success();
          adding.add(slug);
          set((s) => ({ friends: [slug, ...s.friends] }));
          try {
            await asUser(() => api.addFriend(get().userId, slug));
            return true;
          } catch (e) {
            console.warn('[peek] could not add friend', e);
            set((s) => ({ friends: s.friends.filter((f) => f !== slug) }));
            return false;
          } finally {
            adding.delete(slug);
          }
        },

        send: (slug, { text, media, attachment }) => {
          const clean = text?.trim() || undefined;
          const dataUrl = attachment && `data:${attachment.mediaType};base64,${attachment.base64}`;
          // A video with no readable frame has nothing the friend can see, so it can't go alone.
          if (!clean && !dataUrl) return;
          haptic.send();
          const item: Outgoing = { key: newId(), text: clean, media: dataUrl ? media : undefined, dataUrl, status: 'sending', at: Date.now() };
          set((s) => ({ outbox: { ...s.outbox, [slug]: [...(s.outbox[slug] ?? []), item] } }));
          void deliver(slug, item);
        },

        retry: (slug, key) => {
          const item = get().outbox[slug]?.find((o) => o.key === key);
          if (item) void deliver(slug, item);
        },

        discard: (slug, key) =>
          set((s) => ({ outbox: { ...s.outbox, [slug]: (s.outbox[slug] ?? []).filter((o) => o.key !== key) } })),

        markSeen: (slug) => {
          const newest = get().threads[slug]?.at(-1)?.id ?? 0;
          if (newest > (get().lastSeen[slug] ?? 0)) set((s) => ({ lastSeen: { ...s.lastSeen, [slug]: newest } }));
        },

        markSnapSeen: (id) => {
          if (!get().seenSnaps[id]) set((s) => ({ seenSnaps: { ...s.seenSnaps, [id]: true } }));
        },

        setExpiry: (slug, expiry) => set((s) => ({ expiry: { ...s.expiry, [slug]: expiry } })),

        toggleSaved: (id) =>
          set((s) => {
            const { [id]: was, ...rest } = s.saved;
            return { saved: was ? rest : { ...rest, [id]: true } };
          }),

        leaveChat: (slug) => {
          const now = Date.now();
          const fresh = (get().threads[slug] ?? []).filter((m) => get().viewedAt[m.id] === undefined);
          if (fresh.length) set((s) => ({ viewedAt: { ...s.viewedAt, ...Object.fromEntries(fresh.map((m) => [m.id, now])) } }));
        },
      };
    },
    {
      name: 'peek-store-v6',
      storage: createJSONStorage(() => (onServer ? serverStorage : AsyncStorage)),
      partialize: ({ outbox: _o, typing: _t, charactersError: _c, hydrated: _h, ...rest }) => rest,
      // The server renders the splash state; the device decides once its storage has loaded.
      onRehydrateStorage: () => () => {
        if (!onServer) usePeek.setState({ hydrated: true });
      },
    },
  ),
);

/* ───────────────────────── Derived ───────────────────────── */

export const useCharacter = (slug: string | undefined) => usePeek((s) => s.characters.find((c) => c.slug === slug));

export const lastMessage = (thread: ChatMessage[] | undefined) => thread?.[thread.length - 1];

export const atOf = (m: { sentAt: string }) => Date.parse(m.sentAt);

const DAY = 24 * 3_600_000;

/** Whether a message has disappeared from your chat by its rule. The friend still remembers it. */
export function isGone(
  m: ChatMessage,
  s: { expiry: Record<string, Expiry>; viewedAt: Record<string, number>; saved: Record<string, true> },
  slug: string,
  now = Date.now(),
) {
  const viewed = s.viewedAt[m.id];
  if (viewed === undefined || s.saved[m.id]) return false;
  const rule = s.expiry[slug] ?? 'view';
  return rule === 'view' || (rule === 'day' && now - viewed >= DAY);
}

/** A message in a chat list's preview line. */
export const preview = (m: ChatMessage) => m.text ?? (m.image ? 'Sent a snap' : '');

/** Their messages you haven't seen yet. */
export function unreadCount(thread: ChatMessage[] | undefined, lastSeen: number | undefined) {
  return (thread ?? []).filter((m) => m.sender === 'character' && m.id > (lastSeen ?? 0)).length;
}

/** Snaps they've sent you, oldest first. */
export const snapsFrom = (thread: ChatMessage[] | undefined) =>
  (thread ?? []).filter((m): m is ChatMessage & { image: string } => m.sender === 'character' && !!m.image);

/** Their snaps from the last day: their story. */
export const storyOf = (thread: ChatMessage[] | undefined, now = Date.now()) =>
  snapsFrom(thread).filter((m) => now - atOf(m) < DAY);

export const isSnapSeen = (m: ChatMessage, seenSnaps: Record<string, true>, lastSeen: number | undefined) =>
  !!seenSnaps[m.id] || m.id <= (lastSeen ?? 0);

/**
 * What a chat shows while you wait: their typing dots whenever they're writing to you, and under
 * your last message "Delivered" until they've read it, then "Read".
 */
export type ChatStatus = { kind: 'typing' } | { kind: 'delivered' } | { kind: 'read' };

export function chatStatus(thread: ChatMessage[] | undefined, readThrough: number | undefined, typing: boolean | undefined): ChatStatus | null {
  if (typing) return { kind: 'typing' };
  const last = thread?.at(-1);
  if (!last || last.sender !== 'user') return null;
  return last.id <= (readThrough ?? 0) ? { kind: 'read' } : { kind: 'delivered' };
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Days in a row, up to today or yesterday, on which you both sent something. */
export function streakOf(thread: ChatMessage[] | undefined) {
  const mine = new Set<string>();
  const theirs = new Set<string>();
  for (const m of thread ?? []) (m.sender === 'user' ? mine : theirs).add(dayKey(atOf(m)));
  const both = (t: number) => mine.has(dayKey(t)) && theirs.has(dayKey(t));
  const day = 86_400_000;
  let t = Date.now();
  if (!both(t)) t -= day;
  let n = 0;
  while (both(t)) {
    n++;
    t -= day;
  }
  return n;
}

/** Snapchat allows eight best friends. */
export const BEST_FRIEND_SLOTS = 8;

/** Best friends, most-talked-to first: the people you text the most, with streaks breaking ties. */
export function rankBestFriends(friends: string[], threads: Record<string, ChatMessage[]>) {
  const score = (slug: string) => (threads[slug] ?? []).filter((m) => m.sender === 'user').length * 3 + streakOf(threads[slug]);
  return [...friends].sort((a, b) => score(b) - score(a)).slice(0, BEST_FRIEND_SLOTS);
}

export function timeAgo(at: number) {
  const m = Math.floor((Date.now() - at) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}


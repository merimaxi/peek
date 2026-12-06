import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { getPersona } from '@/data/personas';
import { describe, getReply } from '@/lib/ai';
import { haptic } from '@/lib/haptics';

export type Media = {
  kind: 'photo' | 'video';
  uri: string;
  /** Width divided by height. */
  aspect: number;
  /** Still frame to show for a video. */
  poster?: string;
  /** Video length in milliseconds. */
  duration?: number;
  /** What a photo from a friend shows, in words. */
  alt?: string;
};

export type Message = {
  id: string;
  from: 'me' | 'ai';
  text: string;
  at: number;
  media?: Media;
  /** Set when you leave the chat with this message on screen. */
  viewedAt?: number;
  /** Kept in the chat past its expiry. Toggle by holding the message. */
  saved?: boolean;
  /** Gone from the chat. Kept, without media, only so the friend remembers the conversation. */
  hidden?: boolean;
};

/** When a chat's messages disappear: after viewing (the default), 24 hours after viewing, or never. */
export type Expiry = 'view' | 'day' | 'keep';

/** What the friend gets to look at for the message being sent: the photo, or one frame of the video. Never stored. */
export type Attachment = { base64: string; mediaType: 'image/jpeg' };

type PeekState = {
  friends: string[];
  threads: Record<string, Message[]>;
  unread: Record<string, number>;
  streaks: Record<string, number>;
  seenStories: Record<string, boolean>;
  expiry: Record<string, Expiry>;
  /** Not persisted: who is typing, and whose last reply failed to arrive. */
  typing: Record<string, boolean>;
  failed: Record<string, boolean>;
  addFriend: (id: string) => void;
  removeFriend: (id: string) => void;
  markRead: (id: string) => void;
  markStorySeen: (storyId: string) => void;
  send: (id: string, text: string, media?: Media, attachment?: Attachment) => void;
  /** Ask again for a reply to the current thread, after a failure. */
  retry: (id: string) => void;
  setExpiry: (id: string, expiry: Expiry) => void;
  toggleSaved: (id: string, messageId: string) => void;
  /** Call when the chat screen closes: everything on screen counts as viewed, then expires by the chat's rule. */
  leaveChat: (id: string) => void;
  /** Expire anything whose time has come, across all chats. */
  sweep: () => void;
};

const uid = () => Math.random().toString(36).slice(2, 10);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3_600_000;
/** How many disappeared messages a friend remembers. */
const MEMORY = 40;

function greetingThread(id: string, at = Date.now()): Message[] {
  const p = getPersona(id);
  return p ? [{ id: uid(), from: 'ai', text: p.greeting, at }] : [];
}

/** Hide what has expired, and forget disappeared messages beyond the memory limit. */
function expire(thread: Message[], mode: Expiry, now: number): Message[] {
  const next = thread.map((m): Message => {
    const due = m.viewedAt !== undefined && (mode === 'view' || (mode === 'day' && now - m.viewedAt >= 24 * HOUR));
    if (m.hidden || m.saved || mode === 'keep' || !due) return m;
    // Media is dropped for good; a short note stands in for it in the friend's memory.
    return { id: m.id, from: m.from, at: m.at, viewedAt: m.viewedAt, hidden: true, text: describe(m) };
  });
  const hidden = next.filter((m) => m.hidden).length;
  let drop = Math.max(0, hidden - MEMORY);
  return drop === 0 ? next : next.filter((m) => !(m.hidden && drop-- > 0));
}

const SEED_FRIENDS = ['dani', 'eli', 'rae', 'finn'];

export const usePeek = create<PeekState>()(
  persist(
    (set, get) => {
      const append = (id: string, message: Message) =>
        set((s) => ({ threads: { ...s.threads, [id]: [...(s.threads[id] ?? []), message] } }));

      /** Fetch a reply for the thread as it stands and deliver it as a burst of texts and photos. */
      const requestReply = async (id: string, attachment?: Attachment) => {
        const persona = getPersona(id);
        if (!persona) return;
        set((s) => ({ typing: { ...s.typing, [id]: true }, failed: { ...s.failed, [id]: false } }));
        try {
          const replies = await getReply(persona, get().threads[id] ?? [], attachment);
          for (const [i, reply] of replies.entries()) {
            // People pause between texts; longer texts take longer to "type".
            if (i > 0) await wait(Math.min(1400, 350 + (reply.text?.length ?? 40) * 14));
            append(id, {
              id: uid(),
              from: 'ai',
              text: reply.text ?? '',
              at: Date.now(),
              media: reply.photo ? { kind: 'photo', uri: reply.photo.uri, aspect: 3 / 4, alt: reply.photo.alt } : undefined,
            });
            haptic.receive();
          }
        } catch {
          set((s) => ({ failed: { ...s.failed, [id]: true } }));
        } finally {
          set((s) => ({ typing: { ...s.typing, [id]: false } }));
        }
      };

      return {
        friends: SEED_FRIENDS,
        threads: Object.fromEntries(SEED_FRIENDS.map((id, i) => [id, greetingThread(id, Date.now() - (i + 1) * 2.3 * HOUR)])),
        unread: { dani: 1, finn: 1 },
        streaks: { dani: 14, eli: 6, rae: 31, finn: 3 },
        seenStories: {},
        expiry: {},
        typing: {},
        failed: {},

        addFriend: (id) => {
          if (get().friends.includes(id)) return;
          haptic.success();
          set((s) => ({
            friends: [id, ...s.friends],
            threads: { ...s.threads, [id]: s.threads[id]?.some((m) => !m.hidden) ? s.threads[id] : greetingThread(id) },
            unread: { ...s.unread, [id]: 1 },
          }));
        },

        removeFriend: (id) => set((s) => ({ friends: s.friends.filter((f) => f !== id) })),

        markRead: (id) => {
          if (get().unread[id]) set((s) => ({ unread: { ...s.unread, [id]: 0 } }));
        },

        markStorySeen: (storyId) => {
          if (!get().seenStories[storyId]) set((s) => ({ seenStories: { ...s.seenStories, [storyId]: true } }));
        },

        send: (id, text, media, attachment) => {
          if (!getPersona(id) || (!text.trim() && !media)) return;
          haptic.send();
          append(id, { id: uid(), from: 'me', text: text.trim(), at: Date.now(), media });
          set((s) => ({ streaks: { ...s.streaks, [id]: Math.max(1, s.streaks[id] ?? 0) } }));
          void requestReply(id, attachment);
        },

        retry: (id) => void requestReply(id),

        setExpiry: (id, expiry) => set((s) => ({ expiry: { ...s.expiry, [id]: expiry } })),

        toggleSaved: (id, messageId) =>
          set((s) => ({
            threads: { ...s.threads, [id]: (s.threads[id] ?? []).map((m) => (m.id === messageId ? { ...m, saved: !m.saved } : m)) },
          })),

        leaveChat: (id) => {
          const now = Date.now();
          set((s) => {
            const viewed = (s.threads[id] ?? []).map((m) => (m.viewedAt === undefined ? { ...m, viewedAt: now } : m));
            return { threads: { ...s.threads, [id]: expire(viewed, s.expiry[id] ?? 'view', now) } };
          });
        },

        sweep: () => {
          const now = Date.now();
          set((s) => ({
            threads: Object.fromEntries(Object.entries(s.threads).map(([id, t]) => [id, expire(t, s.expiry[id] ?? 'view', now)])),
          }));
        },
      };
    },
    {
      name: 'peek-store-v6',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ typing: _typing, failed: _failed, ...rest }) => rest,
    },
  ),
);

/** Snapchat allows eight best friends. */
export const BEST_FRIEND_SLOTS = 8;

/**
 * Best friends, most-talked-to first: the people you text the most, with streaks
 * breaking ties and keeping a friend ranked on a quiet day.
 */
export function rankBestFriends(friends: string[], threads: Record<string, Message[]>, streaks: Record<string, number>) {
  const score = (id: string) => (threads[id] ?? []).filter((m) => m.from === 'me').length * 3 + (streaks[id] ?? 0);
  return [...friends].sort((a, b) => score(b) - score(a)).slice(0, BEST_FRIEND_SLOTS);
}

/** The latest message, including one that has since disappeared (for the time and who spoke last). */
export const lastMessage = (thread: Message[] | undefined) => thread?.[thread.length - 1];

export function timeAgo(at: number) {
  const m = Math.floor((Date.now() - at) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

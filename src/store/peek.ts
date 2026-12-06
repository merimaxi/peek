import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { getPersona } from '@/data/personas';
import { getReply } from '@/lib/ai';
import { haptic } from '@/lib/haptics';

export type Message = {
  id: string;
  from: 'me' | 'ai';
  text: string;
  at: number;
};

type PeekState = {
  friends: string[];
  threads: Record<string, Message[]>;
  unread: Record<string, number>;
  streaks: Record<string, number>;
  seenStories: Record<string, boolean>;
  /** Not persisted: who is typing, and whose last reply failed to arrive. */
  typing: Record<string, boolean>;
  failed: Record<string, boolean>;
  addFriend: (id: string) => void;
  removeFriend: (id: string) => void;
  markRead: (id: string) => void;
  markStorySeen: (storyId: string) => void;
  send: (id: string, text: string) => void;
  /** Ask again for a reply to the current thread, after a failure. */
  retry: (id: string) => void;
};

const uid = () => Math.random().toString(36).slice(2, 10);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3_600_000;

function greetingThread(id: string, at = Date.now()): Message[] {
  const p = getPersona(id);
  return p ? [{ id: uid(), from: 'ai', text: p.greeting, at }] : [];
}

const SEED_FRIENDS = ['dani', 'eli', 'rae', 'finn'];

export const usePeek = create<PeekState>()(
  persist(
    (set, get) => {
      const append = (id: string, message: Message) =>
        set((s) => ({ threads: { ...s.threads, [id]: [...(s.threads[id] ?? []), message] } }));

      /** Fetch a reply for the thread as it stands and deliver it as a burst of texts. */
      const requestReply = async (id: string) => {
        const persona = getPersona(id);
        if (!persona) return;
        set((s) => ({ typing: { ...s.typing, [id]: true }, failed: { ...s.failed, [id]: false } }));
        try {
          const texts = await getReply(persona, get().threads[id] ?? []);
          for (const [i, text] of texts.entries()) {
            // People pause between texts; longer texts take longer to "type".
            if (i > 0) await wait(Math.min(1400, 350 + text.length * 14));
            append(id, { id: uid(), from: 'ai', text, at: Date.now() });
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
        typing: {},
        failed: {},

        addFriend: (id) => {
          if (get().friends.includes(id)) return;
          haptic.success();
          set((s) => ({
            friends: [id, ...s.friends],
            threads: { ...s.threads, [id]: s.threads[id] ?? greetingThread(id) },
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

        send: (id, text) => {
          if (!getPersona(id) || !text.trim()) return;
          haptic.send();
          append(id, { id: uid(), from: 'me', text: text.trim(), at: Date.now() });
          set((s) => ({ streaks: { ...s.streaks, [id]: Math.max(1, s.streaks[id] ?? 0) } }));
          void requestReply(id);
        },

        retry: (id) => void requestReply(id),
      };
    },
    {
      name: 'peek-store-v4',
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

/** Friend emoji, Snapchat style: gold heart for your #1, a smile for the rest of the list. */
export const friendEmoji = (rank: number) => (rank === 0 ? '💛' : rank > 0 ? '😊' : '');

export const lastMessage = (thread: Message[] | undefined) => thread?.[thread.length - 1];

export function timeAgo(at: number) {
  const m = Math.floor((Date.now() - at) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

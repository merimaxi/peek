import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CircleButton } from '@/components/CircleButton';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, hairline, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { friendEmoji, lastMessage, rankBestFriends, timeAgo, usePeek } from '@/store/peek';

const AVATAR = 48;
/** Width of the avatar slot: the avatar plus room for a story ring. */
const SLOT = AVATAR + 10;

type Filter = 'All' | 'Unread' | 'Streaks';
const FILTERS: Filter[] = ['All', 'Unread', 'Streaks'];

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const threads = usePeek((s) => s.threads);
  const unread = usePeek((s) => s.unread);
  const streaks = usePeek((s) => s.streaks);
  const [filter, setFilter] = useState<Filter>('All');

  const best = useMemo(() => rankBestFriends(friends, threads, streaks), [friends, threads, streaks]);
  const unreadCount = friends.filter((id) => (unread[id] ?? 0) > 0).length;

  const rows = useMemo(
    () =>
      friends
        .filter((id) => filter === 'All' || (filter === 'Unread' ? (unread[id] ?? 0) > 0 : (streaks[id] ?? 0) > 0))
        .map((id) => getPersona(id))
        .filter((p): p is Persona => !!p)
        .sort((a, b) => (lastMessage(threads[b.id])?.at ?? 0) - (lastMessage(threads[a.id])?.at ?? 0)),
    [friends, threads, unread, streaks, filter],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavBar
        title="Chat"
        left={
          <>
            <Tap onPress={() => router.navigate('/me')} accessibilityLabel="My profile" style={styles.meChip}>
              <Text style={styles.meInitial}>Y</Text>
            </Tap>
            <CircleButton icon="search" label="Search" onPress={openBrowse} />
          </>
        }
        right={<CircleButton icon="addPerson" label="Add friends" tone="accent" onPress={openBrowse} />}
      />

      {friends.length > 0 && (
        <View style={styles.filters}>
          {FILTERS.map((f) => {
            const active = f === filter;
            return (
              <Tap key={f} feedback="none" haptics="select" onPress={() => setFilter(f)} style={[styles.filter, active && styles.filterOn]}>
                <Text style={[Type.button, !active && { color: Colors.text2 }]}>{f}</Text>
                {f === 'Unread' && unreadCount > 0 && (
                  <View style={styles.count}>
                    <Text style={styles.countText}>{unreadCount}</Text>
                  </View>
                )}
              </Tap>
            );
          })}
        </View>
      )}

      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 88 }}
        ItemSeparatorComponent={Separator}
        renderItem={({ item }) => <ChatRow persona={item} emoji={friendEmoji(best.indexOf(item.id))} />}
        ListEmptyComponent={friends.length === 0 ? <Empty /> : <Text style={[Type.sub, styles.none]}>Nothing here right now.</Text>}
      />

      {friends.length > 0 && (
        <Tap onPress={openBrowse} style={styles.fab} accessibilityLabel="New chat">
          <Icon name="compose" size={24} color={Colors.onAccent} />
        </Tap>
      )}
    </View>
  );
}

const Separator = () => <View style={styles.separator} />;

function ChatRow({ persona: p, emoji }: { persona: Persona; emoji: string }) {
  const last = usePeek((s) => lastMessage(s.threads[p.id]));
  const unread = usePeek((s) => s.unread[p.id] ?? 0);
  const streak = usePeek((s) => s.streaks[p.id] ?? 0);
  const typing = usePeek((s) => !!s.typing[p.id]);
  const storyNew = usePeek((s) => p.stories.some((st) => !s.seenStories[st.id]));

  // Status grammar: a small glyph plus a word, instead of a message preview.
  const isNew = unread > 0;
  const status = typing ? 'Typing…' : isNew ? 'New Chat' : last?.from === 'me' ? 'Delivered' : 'Received';
  const openChat = () => router.push({ pathname: '/chat/[id]', params: { id: p.id } });

  return (
    <Tap feedback="row" style={styles.row} onPress={openChat} accessibilityLabel={`${p.name}, ${status}`}>
      {/* An unseen story rings the avatar; tapping the avatar plays it. */}
      <Tap
        style={styles.slot}
        disabled={!storyNew}
        onPress={() => router.push({ pathname: '/story/[id]', params: { id: p.id } })}
        accessibilityLabel={`${p.name}'s story`}>
        <Avatar uri={avatarUri(p)} size={storyNew ? AVATAR : AVATAR + 4} ring={storyNew ? 'new' : 'none'} />
      </Tap>
      <View style={styles.rowBody}>
        <Text style={Type.name} numberOfLines={1}>
          {p.name}
        </Text>
        <View style={styles.statusRow}>
          {last?.from === 'me' && !typing && !isNew ? (
            <Icon name="sent" size={11} color={Colors.text3} />
          ) : (
            <View style={[styles.glyph, isNew || typing ? styles.glyphNew : styles.glyphRead]} />
          )}
          <Text style={[Type.sub, (isNew || typing) && styles.statusNew]}>{status}</Text>
          {last && <Text style={Type.sub}>· {timeAgo(last.at)}</Text>}
        </View>
      </View>
      {(streak > 0 || !!emoji) && (
        <Text style={styles.marks}>
          {streak > 0 ? `${streak}🔥` : ''}
          {emoji ? ` ${emoji}` : ''}
        </Text>
      )}
      {isNew ? (
        <Button title="Reply" icon="chat" size="pill" variant="secondary" onPress={openChat} />
      ) : (
        <View style={styles.action}>
          <Icon name="chatLine" size={22} color={Colors.text2} />
        </View>
      )}
    </Tap>
  );
}

function Empty() {
  return (
    <View style={styles.empty}>
      <Text style={Type.h1}>No friends yet</Text>
      <Text style={[Type.body, styles.emptyBody]}>Add someone. They text back.</Text>
      <Button title="Find people" onPress={() => router.navigate('/discover')} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  meChip: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  meInitial: { ...Type.button, color: Colors.onAccent, fontSize: 17, fontWeight: '700' },

  filters: { flexDirection: 'row', gap: 4, paddingHorizontal: Gutter - 4, paddingTop: 4, paddingBottom: 8 },
  filter: { height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  filterOn: { backgroundColor: Colors.fillHi },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: Colors.text, alignItems: 'center', justifyContent: 'center' },
  countText: { ...Type.tab, fontSize: 11, fontWeight: '700', color: Colors.bg },

  row: { height: 72, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: Gutter - 4, paddingRight: Gutter },
  slot: { width: SLOT, height: SLOT, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, gap: 3 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  glyph: { width: 10, height: 10, borderRadius: 2.5 },
  glyphNew: { backgroundColor: Colors.chat },
  glyphRead: { borderWidth: 1.5, borderColor: Colors.chat },
  statusNew: { color: Colors.chat, fontWeight: '600' },
  marks: { ...Type.sub, color: Colors.text, fontSize: 14, fontWeight: '500' },
  action: { width: 34, alignItems: 'flex-end' },
  separator: { height: hairline, backgroundColor: Colors.line, marginLeft: Gutter - 4 + SLOT + 10 },
  none: { textAlign: 'center', paddingTop: 48 },

  fab: {
    position: 'absolute',
    right: Gutter,
    bottom: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },

  empty: { alignItems: 'center', paddingHorizontal: 40, paddingTop: 96, gap: 8 },
  emptyBody: { color: Colors.text2, textAlign: 'center', marginBottom: 16 },
});

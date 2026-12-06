import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, TabBarSpace, Type } from '@/constants/theme';
import type { Character, ChatMessage } from '@/lib/api';
import { useNow } from '@/lib/hooks';
import { atOf, chatStatus, isGone, isSnapSeen, lastMessage, storyOf, streakOf, timeAgo, unreadCount, usePeek } from '@/store/peek';

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const characters = usePeek((s) => s.characters);
  const threads = usePeek((s) => s.threads);
  const syncFriends = usePeek((s) => s.syncFriends);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(5000);

  const rows = useMemo(() => {
    const at = (c: Character) => {
      const last = lastMessage(threads[c.slug]);
      return last ? atOf(last) : Infinity; // a friend you just added, who hasn't written yet, sits on top
    };
    return friends
      .map((slug) => characters.find((c) => c.slug === slug))
      .filter((c): c is Character => !!c)
      .sort((a, b) => at(b) - at(a));
  }, [friends, characters, threads]);

  const refresh = async () => {
    setRefreshing(true);
    await syncFriends().catch(() => undefined);
    setRefreshing(false);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <FlatList
        data={rows}
        keyExtractor={(c) => c.slug}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.text2} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + TabBarSpace }}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text style={Type.large}>Chats</Text>
              <IconButton icon="addPerson" label="Add friends" onPress={openBrowse} />
            </View>
            <Stories characters={rows} />
          </>
        }
        renderItem={({ item }) => <ChatRow character={item} now={now} />}
        ListEmptyComponent={<Empty />}
      />
    </View>
  );
}

/** Friends who snapped you in the last day, unseen first. No snaps, no row. */
function Stories({ characters }: { characters: Character[] }) {
  const threads = usePeek((s) => s.threads);
  const seen = usePeek((s) => s.seenSnaps);
  const lastSeen = usePeek((s) => s.lastSeen);

  const stories = characters
    .map((c) => {
      const snaps = storyOf(threads[c.slug]);
      return { c, snaps, fresh: snaps.some((m) => !isSnapSeen(m, seen, lastSeen[c.slug])) };
    })
    .filter((s) => s.snaps.length > 0)
    .sort((a, b) => Number(b.fresh) - Number(a.fresh) || atOf(b.snaps[b.snaps.length - 1]) - atOf(a.snaps[a.snaps.length - 1]));
  if (stories.length === 0) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories}>
      {stories.map(({ c, fresh }) => (
        <Tap
          key={c.slug}
          style={styles.story}
          onPress={() => router.push({ pathname: '/story/[id]', params: { id: c.slug } })}
          accessibilityLabel={`${c.first}'s story`}>
          <Avatar uri={c.avatar} size={62} ring={fresh ? 'new' : 'seen'} />
          <Text style={[Type.caption, fresh && { color: Colors.text }]} numberOfLines={1}>
            {c.first}
          </Text>
        </Tap>
      ))}
    </ScrollView>
  );
}

/** What the row says under the name. Once a message has disappeared, only its status is left. */
function previewOf(m: ChatMessage | undefined, gone: boolean) {
  if (!m) return 'Say hi';
  const mine = m.sender === 'user';
  if (gone) return mine ? 'Opened' : 'Received';
  const what = m.text || 'Photo';
  return mine ? `You: ${what}` : what;
}

function ChatRow({ character: c, now }: { character: Character; now: number }) {
  const thread = usePeek((s) => s.threads[c.slug]);
  const unread = usePeek((s) => unreadCount(s.threads[c.slug], s.lastSeen[c.slug]) > 0);
  const typing = usePeek((s) => s.typing[c.slug]);
  const readThrough = usePeek((s) => s.readThrough[c.slug]);
  const sending = usePeek((s) => s.outbox[c.slug]?.at(-1));
  const last = lastMessage(thread);
  const gone = usePeek((s) => !!last && isGone(last, s, c.slug, now));
  const streak = streakOf(thread);
  const waiting = chatStatus(thread, readThrough, typing);

  const preview = sending
    ? sending.status === 'failed'
      ? 'Not sent. Tap to retry'
      : 'Sending…'
    : waiting?.kind === 'typing'
      ? 'typing…'
      : waiting?.kind === 'read' && gone
        ? 'Read'
        : previewOf(last, gone);

  return (
    <Tap
      feedback="row"
      style={styles.row}
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.slug } })}
      accessibilityLabel={`${c.first}${unread ? ', unread' : ''}`}>
      <Avatar uri={c.avatar} size={56} />
      <View style={styles.rowBody}>
        <View style={styles.line}>
          <Text style={[Type.name, { flexShrink: 1 }]} numberOfLines={1}>
            {c.first}
          </Text>
          {streak > 0 && (
            <View style={styles.streak}>
              <Icon name="flame" size={12} color={Colors.text3} />
              <Text style={[Type.caption, { color: Colors.text3 }]}>{streak}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          {last && <Text style={[Type.caption, { color: Colors.text3 }]}>{timeAgo(atOf(last))}</Text>}
        </View>
        <View style={styles.line}>
          <Text style={[Type.sub, { flex: 1 }, unread && { color: Colors.text }]} numberOfLines={1}>
            {preview}
          </Text>
          {unread && <View style={styles.dot} />}
        </View>
      </View>
    </Tap>
  );
}

function Empty() {
  return (
    <View style={styles.empty}>
      <Text style={Type.title}>No chats yet</Text>
      <Text style={[Type.sub, styles.emptyBody]}>Add someone and say hi.</Text>
      <Button title="Find people" onPress={() => router.navigate('/discover')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: Gutter, paddingRight: 16, paddingTop: 8, paddingBottom: 6 },

  stories: { paddingHorizontal: Gutter - 5, paddingTop: 12, paddingBottom: 18, gap: 10 },
  story: { width: 76, alignItems: 'center', gap: 7 },

  row: { height: 78, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Gutter },
  rowBody: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.accent },

  empty: { alignItems: 'center', paddingTop: 140, gap: 6 },
  emptyBody: { marginBottom: 22 },
});

import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, TabBarSpace, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { lastMessage, timeAgo, usePeek, type Message } from '@/store/peek';

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const threads = usePeek((s) => s.threads);

  const rows = useMemo(
    () =>
      friends
        .map((id) => getPersona(id))
        .filter((p): p is Persona => !!p)
        .sort((a, b) => (lastMessage(threads[b.id])?.at ?? 0) - (lastMessage(threads[a.id])?.at ?? 0)),
    [friends, threads],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + TabBarSpace }}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text style={Type.large}>Chats</Text>
              <IconButton icon="addPerson" label="Add friends" onPress={openBrowse} />
            </View>
            {rows.length > 0 && <Stories personas={rows} />}
          </>
        }
        renderItem={({ item }) => <ChatRow persona={item} />}
        ListEmptyComponent={<Empty />}
      />
    </View>
  );
}

function Stories({ personas }: { personas: Persona[] }) {
  const seen = usePeek((s) => s.seenStories);
  const isSeen = (p: Persona) => p.stories.every((st) => seen[st.id]);
  // Unseen first.
  const ordered = [...personas].sort((a, b) => Number(isSeen(a)) - Number(isSeen(b)));

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories}>
      {ordered.map((p) => (
        <Tap
          key={p.id}
          style={styles.story}
          onPress={() => router.push({ pathname: '/story/[id]', params: { id: p.id } })}
          accessibilityLabel={`${p.name}'s story`}>
          <Avatar uri={avatarUri(p)} size={62} ring={isSeen(p) ? 'seen' : 'new'} />
          <Text style={[Type.caption, !isSeen(p) && { color: Colors.text }]} numberOfLines={1}>
            {p.name}
          </Text>
        </Tap>
      ))}
    </ScrollView>
  );
}

/** What the row says under the name. Once a chat has disappeared, only its status is left. */
function previewOf(last: Message | undefined) {
  if (!last) return 'Say hi';
  if (last.hidden) return last.from === 'me' ? 'Opened' : 'Received';
  const what = last.text || (last.media?.kind === 'video' ? 'Video' : 'Photo');
  return last.from === 'me' ? `You: ${what}` : what;
}

function ChatRow({ persona: p }: { persona: Persona }) {
  const last = usePeek((s) => lastMessage(s.threads[p.id]));
  const unread = usePeek((s) => (s.unread[p.id] ?? 0) > 0);
  const streak = usePeek((s) => s.streaks[p.id] ?? 0);
  const typing = usePeek((s) => !!s.typing[p.id]);

  return (
    <Tap
      feedback="row"
      style={styles.row}
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.id } })}
      accessibilityLabel={`${p.name}${unread ? ', unread' : ''}`}>
      <Avatar uri={avatarUri(p)} size={56} />
      <View style={styles.rowBody}>
        <View style={styles.line}>
          <Text style={[Type.name, { flexShrink: 1 }]} numberOfLines={1}>
            {p.name}
          </Text>
          {streak > 0 && (
            <View style={styles.streak}>
              <Icon name="flame" size={12} color={Colors.text3} />
              <Text style={[Type.caption, { color: Colors.text3 }]}>{streak}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          {last && <Text style={[Type.caption, { color: Colors.text3 }]}>{timeAgo(last.at)}</Text>}
        </View>
        <View style={styles.line}>
          <Text style={[Type.sub, { flex: 1 }, unread && { color: Colors.text }]} numberOfLines={1}>
            {typing ? 'typing…' : previewOf(last)}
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

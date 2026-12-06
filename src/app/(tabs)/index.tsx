import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CircleButton } from '@/components/CircleButton';
import { Icon } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, NavHeight, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { lastMessage, timeAgo, usePeek } from '@/store/peek';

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
      <View style={styles.header}>
        <Text style={Type.h1}>Chats</Text>
        <View style={styles.headerActions}>
          <CircleButton icon="search" label="Search" onPress={openBrowse} />
          <CircleButton icon="addPerson" label="Add friends" onPress={openBrowse} />
        </View>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={rows.length > 0 ? <Stories personas={rows} /> : undefined}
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
          <Avatar uri={avatarUri(p)} size={56} ring={isSeen(p) ? 'seen' : 'new'} />
          <Text style={[Type.sub, styles.storyName]} numberOfLines={1}>
            {p.name}
          </Text>
        </Tap>
      ))}
    </ScrollView>
  );
}

function ChatRow({ persona: p }: { persona: Persona }) {
  const last = usePeek((s) => lastMessage(s.threads[p.id]));
  const unread = usePeek((s) => (s.unread[p.id] ?? 0) > 0);
  const streak = usePeek((s) => s.streaks[p.id] ?? 0);
  const typing = usePeek((s) => !!s.typing[p.id]);

  const preview = typing ? 'Typing…' : last ? `${last.from === 'me' ? 'You: ' : ''}${last.text}` : 'Say hi';

  return (
    <Tap
      feedback="row"
      style={styles.row}
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.id } })}
      accessibilityLabel={`${p.name}${unread ? ', unread' : ''}`}>
      <Avatar uri={avatarUri(p)} size={52} />
      <View style={styles.rowBody}>
        <View style={styles.nameRow}>
          <Text style={Type.name} numberOfLines={1}>
            {p.name}
          </Text>
          {streak > 0 && (
            <View style={styles.streak}>
              <Icon name="flame" size={12} color={Colors.text2} />
              <Text style={[Type.sub, { fontSize: 13 }]}>{streak}</Text>
            </View>
          )}
        </View>
        <View style={styles.previewRow}>
          <Text style={[Type.sub, styles.preview, unread && styles.previewNew]} numberOfLines={1}>
            {preview}
          </Text>
          {last && !typing && (
            <Text style={[Type.sub, styles.time]} numberOfLines={1}>
              {' · '}
              {timeAgo(last.at)}
            </Text>
          )}
        </View>
      </View>
      {unread && <View style={styles.dot} />}
    </Tap>
  );
}

function Empty() {
  return (
    <View style={styles.empty}>
      <Text style={Type.name}>No chats yet</Text>
      <Text style={[Type.sub, styles.emptyBody]}>Add someone to start talking.</Text>
      <Button title="Find people" onPress={() => router.navigate('/discover')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  header: { height: NavHeight, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: Gutter, paddingRight: 8 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },

  stories: { paddingHorizontal: Gutter - 4, paddingTop: 10, paddingBottom: 14, gap: 12 },
  story: { width: 66, alignItems: 'center', gap: 6 },
  storyName: { fontSize: 12 },

  row: { height: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter },
  rowBody: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  previewRow: { flexDirection: 'row', alignItems: 'center' },
  preview: { flexShrink: 1 },
  time: { flexShrink: 0 },
  previewNew: { color: Colors.text, fontWeight: '500' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.accent },

  empty: { alignItems: 'center', paddingTop: 120, gap: 4 },
  emptyBody: { marginBottom: 20 },
});

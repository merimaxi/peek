import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { NavBar } from '@/components/NavBar';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, onPhoto, Type } from '@/constants/theme';
import { goBack } from '@/lib/nav';
import { isSnapSeen, snapsFrom, storyOf, timeAgo, atOf, useCharacter, usePeek } from '@/store/peek';

export default function PersonaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const character = useCharacter(id);
  const insets = useSafeAreaInsets();
  const added = usePeek((s) => s.friends.includes(id));
  const thread = usePeek((s) => s.threads[id]);
  const seen = usePeek((s) => s.seenSnaps);
  const lastSeen = usePeek((s) => s.lastSeen[id]);
  const addFriend = usePeek((s) => s.addFriend);
  const send = usePeek((s) => s.send);

  if (!character) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={Type.sub}>We could not find this person.</Text>
        <IconButton icon="close" label="Close" onPress={goBack} />
      </View>
    );
  }

  const c = character;
  const story = storyOf(thread);
  const hasNewStory = story.some((m) => !isSnapSeen(m, seen, lastSeen));
  // Every snap they've sent you, newest first.
  const snaps = [...snapsFrom(thread)].reverse();
  const openChat = () => {
    goBack();
    router.push({ pathname: '/chat/[id]', params: { id: c.slug } });
  };
  const ask = async (text: string) => {
    openChat();
    if (!added && !(await addFriend(c.slug))) return;
    send(c.slug, { text });
  };
  const openStory = () => router.push({ pathname: '/story/[id]', params: { id: c.slug } });
  const does = c.does.charAt(0).toUpperCase() + c.does.slice(1);

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: 10 }}>
        <NavBar
          left={<IconButton icon="close" label="Close" onPress={goBack} />}
          right={<IconButton icon="share" label="Share" onPress={() => Share.share({ message: `${c.first} on Peek` })} />}
        />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={styles.head}>
          <Tap onPress={story.length ? openStory : undefined} disabled={!story.length} accessibilityLabel={`${c.first}'s story`}>
            <Avatar uri={c.avatar} size={104} ring={hasNewStory ? 'new' : 'none'} />
          </Tap>
          <Text style={[Type.title, { marginTop: 16 }]}>{c.first}</Text>
          <Text style={Type.sub}>
            {c.age} · {c.home}
          </Text>
          <Text style={[Type.body, styles.bio]}>{c.tagline}</Text>
        </View>

        <View style={styles.actions}>
          {added ? (
            <Button title="Message" onPress={openChat} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" haptics="none" onPress={() => addFriend(c.slug)} style={{ flex: 1 }} />
          )}
        </View>

        <Text style={[Type.sub, styles.does]}>{does}</Text>

        <Text style={[Type.name, styles.section]}>Ask {c.first}</Text>
        {c.starters.map((s) => (
          <Tap key={s} feedback="row" haptics="none" style={styles.ask} onPress={() => ask(s)}>
            <Text style={[Type.body, { flex: 1 }]} numberOfLines={1}>
              {s}
            </Text>
            <Icon name="sent" size={14} color={Colors.text3} />
          </Tap>
        ))}

        {snaps.length > 0 && <Text style={[Type.name, styles.section]}>Stories</Text>}
        <View style={styles.grid}>
          {snaps.map((m) => (
            <Tap
              key={m.id}
              style={styles.tile}
              onPress={() => router.push({ pathname: '/media/[id]', params: { id: c.slug, m: String(m.id) } })}
              accessibilityLabel={m.text ?? 'Snap'}>
              <Image source={{ uri: m.image }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <Text style={[Type.caption, onPhoto, styles.tileText]} numberOfLines={1}>
                {timeAgo(atOf(m))}
              </Text>
            </Tap>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  head: { alignItems: 'center', paddingTop: 4, gap: 3, paddingHorizontal: 36 },
  bio: { textAlign: 'center', color: Colors.text2, marginTop: 10 },
  does: { textAlign: 'center', color: Colors.text3, paddingTop: 16, paddingHorizontal: 40 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: Gutter, paddingTop: 22 },
  section: { paddingHorizontal: Gutter, paddingTop: 36, paddingBottom: 6 },
  ask: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: Gutter, paddingTop: 6 },
  tile: { width: 108, aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden', backgroundColor: Colors.surface, justifyContent: 'flex-end' },
  tileText: { color: Colors.text, fontWeight: '600', padding: 10 },
});

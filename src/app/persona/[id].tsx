import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CircleButton } from '@/components/CircleButton';
import { Icon, type IconName } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, Type } from '@/constants/theme';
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

  if (!character) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={Type.sub}>We could not find this person.</Text>
        <CircleButton icon="close" label="Close" onPress={goBack} />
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
  const openStory = () => router.push({ pathname: '/story/[id]', params: { id: c.slug } });
  const does = c.does.charAt(0).toUpperCase() + c.does.slice(1);

  return (
    <View style={styles.screen}>
      <NavBar
        title={c.slug}
        left={<CircleButton icon="down" label="Close" onPress={goBack} />}
        right={<CircleButton icon="share" label="Share" onPress={() => Share.share({ message: `${c.first} on Peek` })} />}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={styles.head}>
          <Tap onPress={story.length ? openStory : undefined} disabled={!story.length} accessibilityLabel={`${c.first}'s story`}>
            <Avatar uri={c.avatar} size={96} ring={hasNewStory ? 'new' : 'none'} />
          </Tap>
          <Text style={[Type.h1, { fontSize: 20, marginTop: 12 }]}>{c.first}</Text>
          <Text style={Type.sub}>
            {c.age} · {c.home}
          </Text>
        </View>

        <View style={styles.actions}>
          {added ? (
            <Button title="Message" onPress={openChat} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" haptics="none" onPress={() => addFriend(c.slug)} style={{ flex: 1 }} />
          )}
          {story.length > 0 && <Square icon="play" label="Story" onPress={openStory} />}
        </View>

        <Text style={[Type.body, styles.bio]}>{c.tagline}</Text>
        <Text style={[Type.sub, styles.does]}>{does}</Text>

        <View style={styles.grid}>
          {snaps.map((m) => (
            <Tap
              key={m.id}
              style={styles.tile}
              onPress={() => router.push({ pathname: '/photo', params: { uri: m.image, caption: m.text ?? '', from: c.first } })}
              accessibilityLabel={m.text ?? 'Snap'}>
              <Image source={{ uri: m.image }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={styles.tileShade} />
              <Text style={[Type.sub, styles.tileText]} numberOfLines={1}>
                {timeAgo(atOf(m))}
              </Text>
            </Tap>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function Square({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Tap style={styles.square} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={17} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  head: { alignItems: 'center', paddingTop: 12, gap: 2 },
  actions: { flexDirection: 'row', gap: 6, paddingHorizontal: Gutter, paddingTop: 18 },
  square: { width: 44, height: 44, borderRadius: 8, backgroundColor: Colors.fillHi, alignItems: 'center', justifyContent: 'center' },
  bio: { textAlign: 'center', fontSize: 15, paddingTop: 16, paddingHorizontal: 40 },
  does: { textAlign: 'center', fontSize: 13.5, lineHeight: 18, paddingTop: 8, paddingHorizontal: 40 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 1.5, paddingTop: 24 },
  tile: { width: '33%', flexGrow: 1, maxWidth: '33.34%', aspectRatio: 3 / 4, backgroundColor: Colors.fill, justifyContent: 'flex-end' },
  tileShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.2)' },
  tileText: { color: Colors.text, fontSize: 12.5, fontWeight: '600', padding: 8 },
});

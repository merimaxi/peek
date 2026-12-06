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
import { avatarUri, getPersona, thumbUri } from '@/data/personas';
import { goBack } from '@/lib/nav';
import { usePeek } from '@/store/peek';

export default function PersonaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const persona = getPersona(id);
  const insets = useSafeAreaInsets();
  const added = usePeek((s) => s.friends.includes(id));
  const seen = usePeek((s) => s.seenStories);
  const addFriend = usePeek((s) => s.addFriend);
  const removeFriend = usePeek((s) => s.removeFriend);

  if (!persona) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={Type.sub}>We could not find this person.</Text>
        <CircleButton icon="close" label="Close" onPress={goBack} />
      </View>
    );
  }

  const hasNewStory = persona.stories.some((s) => !seen[s.id]);
  const openChat = () => {
    goBack();
    router.push({ pathname: '/chat/[id]', params: { id: persona.id } });
  };
  const openStory = () => router.push({ pathname: '/story/[id]', params: { id: persona.id } });

  return (
    <View style={styles.screen}>
      <NavBar
        title={persona.handle}
        left={<CircleButton icon="down" label="Close" onPress={goBack} />}
        right={<CircleButton icon="share" label="Share" onPress={() => Share.share({ message: `${persona.name} on Peek` })} />}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={styles.head}>
          <Tap onPress={openStory} accessibilityLabel={`${persona.name}'s story`}>
            <Avatar uri={avatarUri(persona)} size={96} ring={hasNewStory ? 'new' : 'none'} />
          </Tap>
          <Text style={[Type.h1, { fontSize: 20, marginTop: 12 }]}>{persona.name}</Text>
          <Text style={Type.sub}>
            {persona.role} · {persona.city} · AI
          </Text>
        </View>

        <View style={styles.actions}>
          {added ? (
            <Button title="Message" onPress={openChat} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" haptics="none" onPress={() => addFriend(persona.id)} style={{ flex: 1 }} />
          )}
          <Square icon="play" label="Story" onPress={openStory} />
          {added && <Square icon="check" label="Remove friend" onPress={() => removeFriend(persona.id)} />}
        </View>

        <Text style={[Type.body, styles.bio]}>{persona.tagline}</Text>

        <View style={styles.grid}>
          {persona.stories.map((s) => (
            <Tap key={s.id} style={styles.tile} onPress={openStory} accessibilityLabel={s.kicker}>
              <Image source={{ uri: thumbUri(persona) }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={styles.tileShade} />
              <Text style={[Type.sub, styles.tileText]} numberOfLines={1}>
                {s.kicker}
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 1.5, paddingTop: 24 },
  tile: { width: '33%', flexGrow: 1, maxWidth: '33.34%', aspectRatio: 3 / 4, backgroundColor: Colors.fill, justifyContent: 'flex-end' },
  tileShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.2)' },
  tileText: { color: Colors.text, fontSize: 12.5, fontWeight: '600', padding: 8 },
});

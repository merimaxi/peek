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
  const send = usePeek((s) => s.send);

  if (!persona) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={Type.sub}>We could not find this person.</Text>
        <IconButton icon="close" label="Close" onPress={goBack} />
      </View>
    );
  }

  const hasNewStory = persona.stories.some((s) => !seen[s.id]);
  const openChat = () => {
    goBack();
    router.push({ pathname: '/chat/[id]', params: { id: persona.id } });
  };
  const ask = (text: string) => {
    addFriend(persona.id);
    send(persona.id, text);
    openChat();
  };
  const openStory = () => router.push({ pathname: '/story/[id]', params: { id: persona.id } });

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: 10 }}>
        <NavBar
          left={<IconButton icon="close" label="Close" onPress={goBack} />}
          right={<IconButton icon="share" label="Share" onPress={() => Share.share({ message: `${persona.name} on Peek` })} />}
        />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={styles.head}>
          <Tap onPress={openStory} accessibilityLabel={`${persona.name}'s story`}>
            <Avatar uri={avatarUri(persona)} size={104} ring={hasNewStory ? 'new' : 'none'} />
          </Tap>
          <Text style={[Type.title, { marginTop: 16 }]}>{persona.name}</Text>
          <Text style={Type.sub}>
            {persona.role} · {persona.city} · AI
          </Text>
          <Text style={[Type.body, styles.bio]}>{persona.tagline}</Text>
        </View>

        <View style={styles.actions}>
          {added ? (
            <Button title="Message" onPress={openChat} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" haptics="none" onPress={() => addFriend(persona.id)} style={{ flex: 1 }} />
          )}
          {added && <Button title="Remove" variant="secondary" onPress={() => removeFriend(persona.id)} />}
        </View>

        <Text style={[Type.name, styles.section]}>Ask {persona.name}</Text>
        {persona.starters.map((s) => (
          <Tap key={s} feedback="row" haptics="none" style={styles.ask} onPress={() => ask(s)}>
            <Text style={[Type.body, { flex: 1 }]} numberOfLines={1}>
              {s}
            </Text>
            <Icon name="sent" size={14} color={Colors.text3} />
          </Tap>
        ))}

        <Text style={[Type.name, styles.section]}>Stories</Text>
        <View style={styles.grid}>
          {persona.stories.map((s) => (
            <Tap key={s.id} style={styles.tile} onPress={openStory} accessibilityLabel={s.kicker}>
              <Image source={{ uri: thumbUri(persona) }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <Text style={[Type.caption, onPhoto, styles.tileText]} numberOfLines={1}>
                {s.kicker}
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
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: Gutter, paddingTop: 22 },
  section: { paddingHorizontal: Gutter, paddingTop: 36, paddingBottom: 6 },
  ask: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter },
  grid: { flexDirection: 'row', gap: 8, paddingHorizontal: Gutter, paddingTop: 6 },
  tile: { width: 108, aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden', backgroundColor: Colors.surface, justifyContent: 'flex-end' },
  tileText: { color: Colors.text, fontWeight: '600', padding: 10 },
});

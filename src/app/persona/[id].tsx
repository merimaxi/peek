import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card, CardRule, SectionTitle } from '@/components/Card';
import { CircleButton } from '@/components/CircleButton';
import { Icon, type IconName } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, hairline, Type } from '@/constants/theme';
import { avatarUri, getPersona, heroUri, thumbUri } from '@/data/personas';
import { goBack } from '@/lib/nav';
import { usePeek } from '@/store/peek';

const HERO = 340;

export default function PersonaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const persona = getPersona(id);
  const insets = useSafeAreaInsets();
  const added = usePeek((s) => s.friends.includes(id));
  const streak = usePeek((s) => s.streaks[id] ?? 0);
  const seen = usePeek((s) => s.seenStories);
  const addFriend = usePeek((s) => s.addFriend);
  const removeFriend = usePeek((s) => s.removeFriend);
  const send = usePeek((s) => s.send);

  if (!persona) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={[Type.body, { color: Colors.text2 }]}>We could not find this person.</Text>
        <CircleButton icon="close" label="Close" onPress={goBack} />
      </View>
    );
  }

  const first = persona.name.split(' ')[0];
  const hasNewStory = persona.stories.some((s) => !seen[s.id]);

  const openChat = () => {
    goBack();
    router.push({ pathname: '/chat/[id]', params: { id: persona.id } });
  };
  const openStory = () => router.push({ pathname: '/story/[id]', params: { id: persona.id } });
  const share = () => Share.share({ message: `${persona.name} on Peek. ${persona.tagline}` });
  const ask = (text: string) => {
    addFriend(persona.id);
    send(persona.id, text);
    openChat();
  };

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {/* Hero: their photo, with the avatar and name sitting on its lower edge. */}
        <View style={styles.hero}>
          <Image source={{ uri: heroUri(persona) }} style={styles.heroPhoto} contentFit="cover" />
          <LinearGradient colors={['rgba(17,17,17,0)', 'rgba(17,17,17,0.72)', Colors.bg]} locations={[0, 0.62, 1]} style={styles.heroScrim} />
          <View style={styles.heroInfo}>
            <Tap onPress={openStory} accessibilityLabel={`${first}'s story`}>
              <Avatar uri={avatarUri(persona)} size={72} ring={hasNewStory ? 'new' : 'seen'} />
            </Tap>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={Type.h1} numberOfLines={1}>
                {persona.name}
              </Text>
              <Text style={[Type.sub, { color: 'rgba(255,255,255,0.75)' }]} numberOfLines={1}>
                {persona.handle} · AI
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.chips}>
          <Chip text={persona.role} />
          <Chip text={persona.city} />
          {added && streak > 0 && <Chip text={`${streak}🔥 streak`} />}
        </View>

        <View style={styles.actions}>
          {added ? (
            <Button title="Chat" icon="chat" onPress={openChat} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" icon="addPerson" haptics="none" onPress={() => addFriend(persona.id)} style={{ flex: 1 }} />
          )}
          <IconPill icon="play" label="Story" onPress={openStory} />
          <IconPill icon="share" label="Share" onPress={share} />
          {added && <IconPill icon="check" label="Remove friend" onPress={() => removeFriend(persona.id)} />}
        </View>

        <SectionTitle title="About" />
        <Card style={styles.about}>
          <Text style={Type.body}>{persona.bio}</Text>
        </Card>

        <SectionTitle title={`Ask ${first}`} />
        <Card>
          {persona.starters.map((s, i) => (
            <View key={s}>
              {i > 0 && <CardRule inset={16} />}
              <Tap feedback="row" style={styles.ask} onPress={() => ask(s)}>
                <Text style={[Type.body, { flex: 1 }]} numberOfLines={1}>
                  {s}
                </Text>
                <Icon name="chevron" size={14} color={Colors.text3} />
              </Tap>
            </View>
          ))}
        </Card>

        <SectionTitle title="Stories" />
        <View style={styles.grid}>
          {persona.stories.map((s) => (
            <Tap key={s.id} style={styles.tile} onPress={openStory} accessibilityLabel={s.kicker}>
              <Image source={{ uri: thumbUri(persona) }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={styles.tileShade} />
              <Text style={[Type.sub, styles.tileText]} numberOfLines={2}>
                {s.kicker}
              </Text>
            </Tap>
          ))}
        </View>
      </ScrollView>

      <View style={styles.top}>
        <CircleButton icon="down" label="Close" tone="scrim" onPress={goBack} />
      </View>
    </View>
  );
}

function Chip({ text }: { text: string }) {
  return (
    <View style={styles.chip}>
      <Text style={[Type.sub, { color: Colors.text }]}>{text}</Text>
    </View>
  );
}

function IconPill({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Tap style={styles.iconPill} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={18} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  top: { position: 'absolute', top: 12, left: Gutter - 4 },

  hero: { height: HERO, justifyContent: 'flex-end' },
  heroPhoto: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: Colors.card },
  heroScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: HERO * 0.6 },
  heroInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter, paddingBottom: 6 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: Gutter, paddingTop: 12 },
  chip: { height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: hairline * 2, borderColor: Colors.line, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: Gutter, paddingTop: 16 },
  iconPill: { width: 56, height: 44, borderRadius: 22, backgroundColor: Colors.fillHi, alignItems: 'center', justifyContent: 'center' },

  about: { padding: 16 },
  ask: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  grid: { flexDirection: 'row', gap: 8, paddingHorizontal: Gutter },
  tile: { width: '31.5%', aspectRatio: 9 / 14, borderRadius: 12, overflow: 'hidden', backgroundColor: Colors.card, justifyContent: 'flex-end' },
  tileShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' },
  tileText: { color: Colors.text, fontWeight: '600', padding: 10 },
});

import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CircleButton } from '@/components/CircleButton';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { BEST_FRIEND_SLOTS, rankBestFriends, usePeek } from '@/store/peek';

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });
const invite = () => Share.share({ message: "I'm on Peek. Come find me." });

export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const threads = usePeek((s) => s.threads);
  const streaks = usePeek((s) => s.streaks);

  const sent = Object.values(threads).reduce((n, t) => n + t.filter((m) => m.from === 'me').length, 0);
  const topStreak = Math.max(0, ...friends.map((id) => streaks[id] ?? 0));
  const best = useMemo(
    () =>
      rankBestFriends(friends, threads, streaks)
        .map((id) => getPersona(id))
        .filter((p): p is Persona => !!p),
    [friends, threads, streaks],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavBar
        title="you"
        left={<CircleButton icon="addPerson" label="Add friends" onPress={openBrowse} />}
        right={<CircleButton icon="share" label="Share profile" onPress={invite} />}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.head}>
          <View style={styles.avatar}>
            <Icon name="me" size={44} color={Colors.text3} />
          </View>
          <Text style={[Type.name, { fontSize: 17, marginTop: 12 }]}>@you</Text>
        </View>

        <View style={styles.stats}>
          <Stat value={friends.length} label="Friends" />
          <Stat value={sent} label="Chats" />
          <Stat value={topStreak} label="Streak" />
        </View>

        <View style={styles.actions}>
          <Button title="Add friends" variant="secondary" onPress={openBrowse} style={{ flex: 1 }} />
          <Button title="Share profile" variant="secondary" onPress={invite} style={{ flex: 1 }} />
        </View>

        {best.length > 0 && (
          <Text style={[Type.section, styles.section]}>
            Best friends · {best.length}/{BEST_FRIEND_SLOTS}
          </Text>
        )}
        {best.map((p, i) => (
          <Tap key={p.id} feedback="row" style={styles.row} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.id } })}>
            <Text style={styles.rank}>{i + 1}</Text>
            <Avatar uri={avatarUri(p)} size={48} />
            <Text style={[Type.name, { flex: 1 }]} numberOfLines={1}>
              {p.name}
            </Text>
            {(streaks[p.id] ?? 0) > 0 && (
              <View style={styles.streak}>
                <Icon name="flame" size={13} color={Colors.text2} />
                <Text style={Type.sub}>{streaks[p.id]}</Text>
              </View>
            )}
          </Tap>
        ))}

        <Text style={[Type.sub, styles.footer]}>Friends on Peek are AI and can be wrong.</Text>
      </ScrollView>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[Type.name, { fontSize: 17, fontWeight: '700' }]}>{value}</Text>
      <Text style={[Type.sub, { fontSize: 13 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  head: { alignItems: 'center', paddingTop: 12 },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: Colors.fill, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', justifyContent: 'center', gap: 36, paddingTop: 16 },
  stat: { alignItems: 'center', gap: 1, minWidth: 56 },
  actions: { flexDirection: 'row', gap: 6, paddingHorizontal: Gutter, paddingTop: 18 },

  section: { paddingHorizontal: Gutter, paddingTop: 30, paddingBottom: 6 },
  row: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter },
  rank: { ...Type.name, width: 18, color: Colors.text2, fontVariant: ['tabular-nums'] },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  footer: { textAlign: 'center', color: Colors.text3, fontSize: 12.5, paddingTop: 36, paddingHorizontal: 48 },
});

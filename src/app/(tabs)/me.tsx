import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card, CardRule, SectionTitle } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, hairline, Type } from '@/constants/theme';
import { avatarUri, getPersona } from '@/data/personas';
import { BEST_FRIEND_SLOTS, friendEmoji, rankBestFriends, usePeek } from '@/store/peek';

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });

export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const threads = usePeek((s) => s.threads);
  const streaks = usePeek((s) => s.streaks);

  const sent = Object.values(threads).reduce((n, t) => n + t.filter((m) => m.from === 'me').length, 0);
  const topStreak = Math.max(0, ...friends.map((id) => streaks[id] ?? 0));
  const best = useMemo(() => rankBestFriends(friends, threads, streaks), [friends, threads, streaks]);
  // Always eight numbered slots, two per row; unfilled ones invite you to add someone.
  const slots = Array.from({ length: BEST_FRIEND_SLOTS }, (_, i) => best[i]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavBar title="@you" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.head}>
          <View style={styles.avatar}>
            <Text style={styles.initial}>Y</Text>
          </View>
          <Text style={[Type.h1, { fontSize: 22, marginTop: 12 }]}>You</Text>
        </View>

        <View style={styles.chips}>
          <Chip text={`${friends.length} friends`} />
          {sent > 0 && <Chip text={`${sent} chats sent`} />}
          {topStreak > 0 && <Chip text={`${topStreak}🔥 top streak`} />}
        </View>

        <View style={styles.actions}>
          <Button title="Add friends" icon="addPerson" onPress={openBrowse} style={{ flex: 1 }} />
          <Button
            title="Invite"
            icon="share"
            variant="secondary"
            onPress={() => Share.share({ message: "I'm on Peek. Come find me." })}
            style={{ flex: 1 }}
          />
        </View>

        <SectionTitle title="Best Friends" note={`${best.length} of ${BEST_FRIEND_SLOTS}`} />
        <Card>
          {[0, 2, 4, 6].map((start) => (
            <View key={start}>
              {start > 0 && <CardRule />}
              <View style={styles.pair}>
                <Slot rank={start} id={slots[start]} streak={streaks[slots[start] ?? ''] ?? 0} />
                <View style={styles.pairRule} />
                <Slot rank={start + 1} id={slots[start + 1]} streak={streaks[slots[start + 1] ?? ''] ?? 0} />
              </View>
            </View>
          ))}
        </Card>
        <Text style={[Type.sub, styles.hint]}>Ranked by who you chat with most. Only you can see this.</Text>

        <View style={styles.footer}>
          <Image source={require('@/assets/images/logo.png')} style={styles.logo} />
          <Text style={[Type.sub, styles.footerText]}>Friends on Peek are AI. They can be wrong, so check anything important.</Text>
        </View>
      </ScrollView>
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

/** One numbered best-friend slot: a friend, or an empty place that opens Add friends. */
function Slot({ rank, id, streak }: { rank: number; id?: string; streak: number }) {
  const p = id ? getPersona(id) : undefined;
  return (
    <Tap
      feedback="row"
      style={styles.slot}
      onPress={() => (p ? router.push({ pathname: '/chat/[id]', params: { id: p.id } }) : openBrowse())}
      accessibilityLabel={p ? `Best friend ${rank + 1}, ${p.name}` : `Best friend ${rank + 1}, empty. Add a friend`}>
      <Text style={[styles.rank, rank === 0 && !!p && { color: Colors.accent }]}>{rank + 1}</Text>
      {p ? (
        <Avatar uri={avatarUri(p)} size={40} />
      ) : (
        <View style={styles.vacant}>
          <Icon name="add" size={15} color={Colors.text3} />
        </View>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={[Type.name, { fontSize: 15.5 }, !p && { color: Colors.text3, fontWeight: '500' }]} numberOfLines={1}>
          {p ? `${p.name.split(' ')[0]} ${friendEmoji(rank)}` : 'Add'}
        </Text>
        {p && <Text style={[Type.sub, { fontSize: 12.5 }]}>{streak > 0 ? `${streak}🔥` : 'New friend'}</Text>}
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  head: { alignItems: 'center', paddingTop: 8 },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  initial: { ...Type.h1, fontSize: 38, fontWeight: '700', color: Colors.onAccent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingTop: 14, paddingHorizontal: Gutter },
  chip: { height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: hairline * 2, borderColor: Colors.line, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: Gutter, paddingTop: 18 },

  pair: { flexDirection: 'row' },
  pairRule: { width: hairline, backgroundColor: Colors.line },
  slot: { flex: 1, height: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 8 },
  rank: { ...Type.sub, width: 14, fontSize: 14, fontWeight: '700', color: Colors.text3, textAlign: 'center', fontVariant: ['tabular-nums'] },
  vacant: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.text3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { paddingHorizontal: Gutter + 2, paddingTop: 10, color: Colors.text3 },

  footer: { alignItems: 'center', gap: 12, paddingTop: 36, paddingHorizontal: 48 },
  logo: { width: 44, height: 44 },
  footerText: { textAlign: 'center', color: Colors.text3 },
});

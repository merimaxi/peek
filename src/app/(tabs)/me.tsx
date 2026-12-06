import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, TabBarSpace, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { BEST_FRIEND_SLOTS, rankBestFriends, usePeek } from '@/store/peek';

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });
const invite = () => Share.share({ message: "I'm on Peek. Come find me." });

export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const threads = usePeek((s) => s.threads);
  const streaks = usePeek((s) => s.streaks);

  const topStreak = Math.max(0, ...friends.map((id) => streaks[id] ?? 0));
  const best = useMemo(
    () =>
      rankBestFriends(friends, threads, streaks)
        .map((id) => getPersona(id))
        .filter((p): p is Persona => !!p),
    [friends, threads, streaks],
  );

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top }]}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + TabBarSpace + 16 }}>
      <View style={styles.header}>
        <Text style={Type.large}>You</Text>
        <IconButton icon="share" label="Invite a friend" onPress={invite} />
      </View>

      <Text style={[Type.sub, styles.summary]}>
        {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
        {topStreak > 0 ? ` · ${topStreak}-day streak` : ''}
      </Text>

      <Button title="Add friends" onPress={openBrowse} style={styles.action} />

      {best.length > 0 && (
        <View style={styles.sectionHead}>
          <Text style={Type.name}>Best friends</Text>
          <Text style={[Type.sub, { color: Colors.text3 }]}>
            {best.length} of {BEST_FRIEND_SLOTS}
          </Text>
        </View>
      )}
      {best.map((p, i) => (
        <Tap key={p.id} feedback="row" style={styles.row} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.id } })}>
          <Text style={styles.rank}>{i + 1}</Text>
          <Avatar uri={avatarUri(p)} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={Type.name} numberOfLines={1}>
              {p.name}
            </Text>
            <Text style={Type.sub} numberOfLines={1}>
              {p.role}
            </Text>
          </View>
          {(streaks[p.id] ?? 0) > 0 && (
            <View style={styles.streak}>
              <Icon name="flame" size={13} color={Colors.text2} />
              <Text style={Type.sub}>{streaks[p.id]}</Text>
            </View>
          )}
        </Tap>
      ))}

      <Text style={[Type.caption, styles.footer]}>Everyone on Peek is an AI. They can be wrong.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: Gutter, paddingRight: 16, paddingTop: 8, paddingBottom: 2 },
  summary: { paddingHorizontal: Gutter },
  action: { marginHorizontal: Gutter, marginTop: 24 },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: Gutter, paddingTop: 40, paddingBottom: 8 },
  row: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Gutter },
  rank: { ...Type.sub, width: 14, color: Colors.text3, fontVariant: ['tabular-nums'] },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  footer: { textAlign: 'center', color: Colors.text3, paddingTop: 40, paddingHorizontal: 48 },
});

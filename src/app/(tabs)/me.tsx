import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { Colors, Font, Gutter, inputReset, TabBarSpace, Type } from '@/constants/theme';
import type { Character } from '@/lib/api';
import { BEST_FRIEND_SLOTS, rankBestFriends, streakOf, usePeek } from '@/store/peek';

const openBrowse = () => router.navigate({ pathname: '/discover', params: { mode: 'browse' } });
const invite = () => Share.share({ message: "I'm on Peek. Come find me." });

export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const friends = usePeek((s) => s.friends);
  const threads = usePeek((s) => s.threads);
  const characters = usePeek((s) => s.characters);
  const name = usePeek((s) => s.name);
  const setName = usePeek((s) => s.setName);
  // Your name, editable in place: Edit name turns it into a field and the button into Save.
  const [draft, setDraft] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const editing = draft !== null;
  const save = async () => {
    if (draft === null) return;
    if (!draft.trim() || draft.trim() === name) return setDraft(null);
    try {
      await setName(draft);
      setDraft(null);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };

  const streaks = useMemo(() => Object.fromEntries(friends.map((slug) => [slug, streakOf(threads[slug])])), [friends, threads]);
  const topStreak = Math.max(0, ...Object.values(streaks));
  const best = useMemo(
    () =>
      rankBestFriends(friends, threads)
        .map((slug) => characters.find((c) => c.slug === slug))
        .filter((c): c is Character => !!c),
    [friends, threads, characters],
  );

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: insets.bottom + TabBarSpace + 16 }}>
      <View style={styles.header}>
        {editing ? (
          <TextInput
            value={draft}
            onChangeText={setDraft}
            autoFocus
            selectTextOnFocus
            maxLength={40}
            autoCapitalize="words"
            returnKeyType="done"
            keyboardAppearance="dark"
            onSubmitEditing={save}
            style={[styles.nameInput, inputReset]}
          />
        ) : (
          <Tap onPress={() => setDraft(name)} style={{ flexShrink: 1 }} accessibilityLabel={`${name}. Edit name`}>
            <Text style={Type.large} numberOfLines={1}>
              {name}
            </Text>
          </Tap>
        )}
        <IconButton icon="share" label="Invite a friend" onPress={invite} />
      </View>

      <Text style={[Type.sub, styles.summary]}>
        {saveFailed
          ? 'Couldn’t save. Try again.'
          : `${friends.length} ${friends.length === 1 ? 'friend' : 'friends'}${topStreak > 0 ? ` · ${topStreak}-day streak` : ''}`}
      </Text>

      <View style={styles.actions}>
        <Button title="Add friends" onPress={openBrowse} style={{ flex: 1 }} />
        <Button
          title={editing ? 'Save' : 'Edit name'}
          variant={editing ? 'primary' : 'secondary'}
          onPress={editing ? save : () => setDraft(name)}
          style={{ flex: 1 }}
        />
      </View>

      {best.length > 0 && (
        <View style={styles.sectionHead}>
          <Text style={Type.name}>Best friends</Text>
          <Text style={[Type.sub, { color: Colors.text3 }]}>
            {best.length} of {BEST_FRIEND_SLOTS}
          </Text>
        </View>
      )}
      {best.map((c, i) => (
        <Tap key={c.slug} feedback="row" style={styles.row} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.slug } })}>
          <Text style={styles.rank}>{i + 1}</Text>
          <Avatar uri={c.avatar} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={Type.name} numberOfLines={1}>
              {c.first}
            </Text>
            <Text style={Type.sub} numberOfLines={1}>
              {c.home}
            </Text>
          </View>
          {(streaks[c.slug] ?? 0) > 0 && (
            <View style={styles.streak}>
              <Icon name="flame" size={13} color={Colors.text2} />
              <Text style={Type.sub}>{streaks[c.slug]}</Text>
            </View>
          )}
        </Tap>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingLeft: Gutter, paddingRight: 16, paddingTop: 8, paddingBottom: 2, minHeight: 52 },
  nameInput: { flex: 1, height: 40, fontFamily: Font, color: Colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  summary: { paddingHorizontal: Gutter },
  actions: { flexDirection: 'row', gap: 8, marginHorizontal: Gutter, marginTop: 24 },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: Gutter, paddingTop: 40, paddingBottom: 8 },
  row: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Gutter },
  rank: { ...Type.sub, width: 14, color: Colors.text3, fontVariant: ['tabular-nums'] },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },

});

import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CircleButton } from '@/components/CircleButton';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { Tap } from '@/components/Tap';
import { Colors, Font, Gutter, inputReset, Type } from '@/constants/theme';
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

  const sent = friends.reduce((n, slug) => n + (threads[slug] ?? []).filter((m) => m.sender === 'user').length, 0);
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
          {editing ? (
            <View style={styles.nameEdit}>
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
              {saveFailed && <Text style={[Type.sub, { fontSize: 13 }]}>Couldn’t save. Try again.</Text>}
            </View>
          ) : (
            <Tap onPress={() => setDraft(name)} style={styles.nameTap} accessibilityLabel={`${name}. Edit name`}>
              <Text style={[Type.name, { fontSize: 17 }]}>{name}</Text>
            </Tap>
          )}
        </View>

        <View style={styles.stats}>
          <Stat value={friends.length} label="Friends" />
          <Stat value={sent} label="Sent" />
          <Stat value={topStreak} label="Streak" />
        </View>

        <View style={styles.actions}>
          <Button title="Add friends" variant="secondary" onPress={openBrowse} style={{ flex: 1 }} />
          <Button
            title={editing ? 'Save' : 'Edit name'}
            variant={editing ? 'primary' : 'secondary'}
            onPress={editing ? save : () => setDraft(name)}
            style={{ flex: 1 }}
          />
        </View>

        {best.length > 0 && (
          <Text style={[Type.section, styles.section]}>
            Best friends · {best.length}/{BEST_FRIEND_SLOTS}
          </Text>
        )}
        {best.map((c, i) => (
          <Tap key={c.slug} feedback="row" style={styles.row} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.slug } })}>
            <Text style={styles.rank}>{i + 1}</Text>
            <Avatar uri={c.avatar} size={48} />
            <Text style={[Type.name, { flex: 1 }]} numberOfLines={1}>
              {c.first}
            </Text>
            {(streaks[c.slug] ?? 0) > 0 && (
              <View style={styles.streak}>
                <Icon name="flame" size={13} color={Colors.text2} />
                <Text style={Type.sub}>{streaks[c.slug]}</Text>
              </View>
            )}
          </Tap>
        ))}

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
  nameTap: { marginTop: 12, paddingHorizontal: 8, paddingVertical: 2 },
  nameEdit: { marginTop: 8, alignItems: 'center', gap: 4 },
  nameInput: {
    minWidth: 160,
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.fill,
    paddingHorizontal: 12,
    textAlign: 'center',
    fontFamily: Font,
    color: Colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: Colors.fill, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', justifyContent: 'center', gap: 36, paddingTop: 16 },
  stat: { alignItems: 'center', gap: 1, minWidth: 56 },
  actions: { flexDirection: 'row', gap: 6, paddingHorizontal: Gutter, paddingTop: 18 },

  section: { paddingHorizontal: Gutter, paddingTop: 30, paddingBottom: 6 },
  row: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter },
  rank: { ...Type.name, width: 18, color: Colors.text2, fontVariant: ['tabular-nums'] },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },

});

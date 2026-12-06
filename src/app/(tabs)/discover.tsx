import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { Colors, Font, Gutter, inputReset, NavHeight, onPhoto, TabBarSpace, Type } from '@/constants/theme';
import type { Character } from '@/lib/api';
import { storyOf, usePeek } from '@/store/peek';

type Mode = 'For you' | 'Browse';
const MODES: Mode[] = ['For you', 'Browse'];

const openProfile = (id: string) => router.push({ pathname: '/persona/[id]', params: { id } });
const openChat = (id: string) => router.push({ pathname: '/chat/[id]', params: { id } });
const openStory = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  // The mode lives in the route, so the add-friend buttons elsewhere can link straight into Browse.
  const mode: Mode = params.mode === 'browse' ? 'Browse' : 'For you';
  const setMode = (m: Mode) => router.setParams({ mode: m === 'Browse' ? 'browse' : 'foryou' });

  return (
    <View style={styles.screen}>
      {mode === 'For you' ? <Feed /> : <Browse topInset={insets.top + NavHeight + 8} />}

      {/* One glass switch floats over both modes. */}
      <View style={[styles.top, { paddingTop: insets.top }]} pointerEvents="box-none">
        {mode === 'Browse' && (
          <LinearGradient colors={['rgba(0,0,0,1)', 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)']} locations={[0, 0.7, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        )}
        <View style={styles.topRow} pointerEvents="box-none">
          <Glass style={styles.switch}>
            {MODES.map((m) => {
              const active = m === mode;
              return (
                <Tap
                  key={m}
                  feedback="none"
                  haptics="select"
                  onPress={() => setMode(m)}
                  style={[styles.switchItem, active && styles.switchOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}>
                  <Text style={[Type.button, { fontSize: 15 }, !active && { color: Colors.text2, fontWeight: '500' }]}>{m}</Text>
                </Tap>
              );
            })}
          </Glass>
        </View>
      </View>
    </View>
  );
}

/* ───────────────────────── For you: one person per screen ───────────────────────── */

function Feed() {
  const [height, setHeight] = useState(0);
  const characters = usePeek((s) => s.characters);
  return (
    <View style={styles.screen} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {characters.length === 0 && <Unavailable />}
      {height > 0 && (
        <FlatList
          data={characters}
          keyExtractor={(c) => c.slug}
          pagingEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          initialNumToRender={2}
          windowSize={3}
          renderItem={({ item }) => <FeedPage character={item} height={height} />}
        />
      )}
    </View>
  );
}

function FeedPage({ character: c, height }: { character: Character; height: number }) {
  const insets = useSafeAreaInsets();
  const added = usePeek((s) => s.friends.includes(c.slug));
  const hasStory = usePeek((s) => storyOf(s.threads[c.slug]).length > 0);
  const addFriend = usePeek((s) => s.addFriend);

  return (
    <View style={{ height }}>
      <Image source={{ uri: c.photo }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={150} />
      <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={styles.scrimTop} pointerEvents="none" />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.94)']} locations={[0, 0.45, 1]} style={styles.scrimBottom} pointerEvents="none" />

      <View style={[styles.caption, { paddingBottom: insets.bottom + TabBarSpace }]}>
        <Tap onPress={() => openProfile(c.slug)} style={{ alignSelf: 'flex-start' }} accessibilityLabel={`${c.first}'s profile`}>
          <Text style={[Type.large, onPhoto]}>{c.first}</Text>
          <Text style={[Type.sub, onPhoto, { color: 'rgba(255,255,255,0.78)' }]}>
            {c.age} · {c.home}
          </Text>
        </Tap>
        <Text style={[Type.body, onPhoto, { marginTop: 8 }]} numberOfLines={2}>
          {c.tagline}
        </Text>
        <View style={styles.actions}>
          {added ? (
            <Button title="Message" onPress={() => openChat(c.slug)} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" haptics="none" onPress={() => addFriend(c.slug)} style={{ flex: 1 }} />
          )}
          {hasStory && <IconButton icon="play" label="Story" size={50} onPress={() => openStory(c.slug)} />}
          <IconButton icon="share" label="Share" size={50} onPress={() => Share.share({ message: `Meet ${c.first} on Peek. ${c.tagline}` })} />
        </View>
      </View>
    </View>
  );
}

/** No one to show: still loading, or the server couldn't be reached. */
function Unavailable() {
  const failed = usePeek((s) => s.charactersError);
  const loadCharacters = usePeek((s) => s.loadCharacters);
  if (!failed) return null;
  return (
    <Tap style={styles.unavailable} onPress={loadCharacters} accessibilityLabel="Retry">
      <Text style={Type.sub}>
        Couldn’t reach Peek. <Text style={{ color: Colors.text, fontWeight: '600' }}>Tap to retry</Text>
      </Text>
    </Tap>
  );
}

/* ───────────────────────── Browse: search and add ───────────────────────── */

function Browse({ topInset }: { topInset: number }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const characters = usePeek((s) => s.characters);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return characters.filter((c) => !q || [c.name, c.home, c.does, c.tagline].some((s) => s.toLowerCase().includes(q)));
  }, [query, characters]);

  return (
    <ScrollView
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: insets.bottom + TabBarSpace }}
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled">
      <View style={styles.search}>
        <Icon name="search" size={17} color={Colors.text2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={Colors.text3}
          style={[styles.searchInput, inputReset]}
          returnKeyType="search"
          autoCorrect={false}
          keyboardAppearance="dark"
          clearButtonMode="while-editing"
        />
      </View>
      <View style={{ height: 12 }} />

      {results.map((c) => (
        <PersonRow key={c.slug} character={c} />
      ))}
      {results.length === 0 && characters.length > 0 && <Text style={[Type.sub, styles.none]}>No one matches “{query}”.</Text>}
      {characters.length === 0 && <Unavailable />}
    </ScrollView>
  );
}

function PersonRow({ character: c }: { character: Character }) {
  const added = usePeek((s) => s.friends.includes(c.slug));
  const addFriend = usePeek((s) => s.addFriend);
  return (
    <Tap feedback="row" style={styles.row} onPress={() => openProfile(c.slug)} accessibilityLabel={c.first}>
      <Avatar uri={c.avatar} size={56} />
      <View style={styles.rowBody}>
        <Text style={Type.name} numberOfLines={1}>
          {c.first}
        </Text>
        <Text style={Type.sub} numberOfLines={1}>
          {c.home}
        </Text>
      </View>
      {added ? (
        <Button title="Message" size="small" variant="secondary" onPress={() => openChat(c.slug)} />
      ) : (
        <Button title="Add" size="small" haptics="none" onPress={() => addFriend(c.slug)} />
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },

  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingBottom: 20 },
  topRow: { height: NavHeight, alignItems: 'center', justifyContent: 'center' },
  switch: { flexDirection: 'row', height: 44, borderRadius: 22, padding: 4, gap: 2 },
  switchItem: { height: 36, borderRadius: 18, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  switchOn: { backgroundColor: 'rgba(255,255,255,0.14)' },

  scrimTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 160 },
  scrimBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '56%' },
  caption: { position: 'absolute', left: Gutter, right: Gutter, bottom: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },

  search: {
    height: 46,
    marginHorizontal: 16,
    borderRadius: 23,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, height: '100%', fontFamily: Font, color: Colors.text, fontSize: 17, letterSpacing: -0.35 },
  unavailable: { alignItems: 'center', paddingTop: 160 },
  row: { height: 78, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Gutter },
  rowBody: { flex: 1, gap: 3 },
  none: { textAlign: 'center', paddingTop: 48 },
});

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
import { avatarUri, CATEGORIES, coverUri, PERSONAS, type Persona } from '@/data/personas';
import { usePeek } from '@/store/peek';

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
  return (
    <View style={styles.screen} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && (
        <FlatList
          data={PERSONAS}
          keyExtractor={(p) => p.id}
          pagingEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          initialNumToRender={2}
          windowSize={3}
          renderItem={({ item }) => <FeedPage persona={item} height={height} />}
        />
      )}
    </View>
  );
}

function FeedPage({ persona: p, height }: { persona: Persona; height: number }) {
  const insets = useSafeAreaInsets();
  const added = usePeek((s) => s.friends.includes(p.id));
  const addFriend = usePeek((s) => s.addFriend);

  return (
    <View style={{ height }}>
      <Image source={{ uri: coverUri(p) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={styles.scrimTop} pointerEvents="none" />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.94)']} locations={[0, 0.45, 1]} style={styles.scrimBottom} pointerEvents="none" />

      <View style={[styles.caption, { paddingBottom: insets.bottom + TabBarSpace }]}>
        <Tap onPress={() => openProfile(p.id)} style={{ alignSelf: 'flex-start' }} accessibilityLabel={`${p.name}'s profile`}>
          <Text style={[Type.large, onPhoto]}>{p.name}</Text>
          <Text style={[Type.sub, onPhoto, { color: 'rgba(255,255,255,0.78)' }]}>
            {p.role} · {p.city} · AI
          </Text>
        </Tap>
        <Text style={[Type.body, onPhoto, { marginTop: 8 }]} numberOfLines={2}>
          {p.tagline}
        </Text>
        <View style={styles.actions}>
          {added ? (
            <Button title="Message" onPress={() => openChat(p.id)} style={{ flex: 1 }} />
          ) : (
            <Button title="Add friend" haptics="none" onPress={() => addFriend(p.id)} style={{ flex: 1 }} />
          )}
          <IconButton icon="play" label="Story" size={50} onPress={() => openStory(p.id)} />
          <IconButton icon="share" label="Share" size={50} onPress={() => Share.share({ message: `Meet ${p.name} on Peek. ${p.tagline}` })} />
        </View>
      </View>
    </View>
  );
}

/* ───────────────────────── Browse: search and add ───────────────────────── */

function Browse({ topInset }: { topInset: number }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PERSONAS.filter(
      (p) =>
        (category === 'All' || p.category === category) &&
        (!q || [p.name, p.role, p.city, p.category, p.tagline].some((s) => s.toLowerCase().includes(q))),
    );
  }, [query, category]);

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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats} keyboardShouldPersistTaps="handled">
        {CATEGORIES.map((c) => {
          const active = c === category;
          return (
            <Tap key={c} feedback="none" haptics="select" onPress={() => setCategory(c)} style={[styles.cat, active && styles.catOn]}>
              <Text style={[Type.sub, { color: active ? '#000000' : Colors.text, fontWeight: active ? '600' : '400' }]}>{c}</Text>
            </Tap>
          );
        })}
      </ScrollView>

      {results.map((p) => (
        <PersonRow key={p.id} persona={p} />
      ))}
      {results.length === 0 && <Text style={[Type.sub, styles.none]}>No one matches{query ? ` “${query}”` : ''}.</Text>}
    </ScrollView>
  );
}

function PersonRow({ persona: p }: { persona: Persona }) {
  const added = usePeek((s) => s.friends.includes(p.id));
  const addFriend = usePeek((s) => s.addFriend);
  return (
    <Tap feedback="row" style={styles.row} onPress={() => openProfile(p.id)} accessibilityLabel={p.name}>
      <Avatar uri={avatarUri(p)} size={56} />
      <View style={styles.rowBody}>
        <Text style={Type.name} numberOfLines={1}>
          {p.name}
        </Text>
        <Text style={Type.sub} numberOfLines={1}>
          {p.role} · {p.city}
        </Text>
      </View>
      {added ? (
        <Button title="Message" size="small" variant="secondary" onPress={() => openChat(p.id)} />
      ) : (
        <Button title="Add" size="small" haptics="none" onPress={() => addFriend(p.id)} />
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
  cats: { paddingHorizontal: 16, gap: 8, paddingTop: 14, paddingBottom: 12 },
  cat: { height: 36, borderRadius: 18, paddingHorizontal: 16, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  catOn: { backgroundColor: Colors.text },
  row: { height: 78, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Gutter },
  rowBody: { flex: 1, gap: 3 },
  none: { textAlign: 'center', paddingTop: 48 },
});

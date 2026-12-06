import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { Colors, Font, Gutter, inputReset, NavHeight, Type } from '@/constants/theme';
import type { Character } from '@/lib/api';
import { storyOf, usePeek } from '@/store/peek';

type Mode = 'For You' | 'Browse';
const MODES: Mode[] = ['For You', 'Browse'];

const openProfile = (id: string) => router.push({ pathname: '/persona/[id]', params: { id } });
const openChat = (id: string) => router.push({ pathname: '/chat/[id]', params: { id } });
const openStory = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  // The mode lives in the route, so search and add-friend buttons elsewhere can link straight into Browse.
  const mode: Mode = params.mode === 'browse' ? 'Browse' : 'For You';
  const setMode = (m: Mode) => router.setParams({ mode: m === 'Browse' ? 'browse' : 'foryou' });

  return (
    <View style={styles.screen}>
      {mode === 'For You' ? <Feed /> : <Browse topInset={insets.top + NavHeight} />}

      {/* Text tabs float over the feed and sit on black in Browse. */}
      <View style={[styles.tabs, { paddingTop: insets.top }, mode === 'Browse' && { backgroundColor: Colors.bg }]} pointerEvents="box-none">
        <View style={styles.tabsRow}>
          {MODES.map((m) => {
            const active = m === mode;
            return (
              <Tap key={m} feedback="none" haptics="select" onPress={() => setMode(m)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <Text style={[Type.nav, styles.tabText, !active && styles.tabTextOff]}>{m}</Text>
                <View style={[styles.underline, !active && { opacity: 0 }]} />
              </Tap>
            );
          })}
        </View>
        {mode === 'For You' && (
          <Tap style={styles.searchBtn} hitSlop={10} onPress={() => setMode('Browse')} accessibilityLabel="Search">
            <Icon name="search" size={24} />
          </Tap>
        )}
      </View>
    </View>
  );
}

/* ───────────────────────── For You: one person per screen ───────────────────────── */

function Feed() {
  const [height, setHeight] = useState(0);
  const characters = usePeek((s) => s.characters);
  return (
    <View style={styles.feed} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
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
  const added = usePeek((s) => s.friends.includes(c.slug));
  const hasStory = usePeek((s) => storyOf(s.threads[c.slug]).length > 0);
  const addFriend = usePeek((s) => s.addFriend);

  return (
    <View style={{ height }}>
      <Image source={{ uri: c.photo }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={150} />
      <LinearGradient colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']} style={styles.scrimTop} />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.88)']} locations={[0, 0.5, 1]} style={styles.scrimBottom} />

      <View style={styles.rail}>
        <Tap haptics={added ? 'tap' : 'none'} onPress={() => (added ? openProfile(c.slug) : addFriend(c.slug))} accessibilityLabel={added ? `${c.first}'s profile` : `Add ${c.first}`}>
          <View style={styles.railAvatar}>
            <Avatar uri={c.avatar} size={46} />
          </View>
          <View style={[styles.railPlus, added && { backgroundColor: Colors.text }]}>
            <Icon name={added ? 'check' : 'add'} size={13} color={Colors.onAccent} />
          </View>
        </Tap>
        <RailAction icon="chat" label="Chat" onPress={() => openChat(c.slug)} />
        {hasStory && <RailAction icon="play" label="Story" onPress={() => openStory(c.slug)} />}
        <RailAction icon="share" label="Share" onPress={() => Share.share({ message: `Meet ${c.first} on Peek. ${c.tagline}` })} />
      </View>

      <View style={styles.caption}>
        <Tap onPress={() => openProfile(c.slug)} style={{ alignSelf: 'flex-start' }}>
          <Text style={[Type.name, styles.captionName, styles.shadow]}>{c.first}</Text>
        </Tap>
        <Text style={[Type.sub, styles.captionRole, styles.shadow]} numberOfLines={1}>
          {c.age} · {c.home}
        </Text>
        <Text style={[Type.body, styles.captionBio, styles.shadow]} numberOfLines={2}>
          {c.tagline}
        </Text>
      </View>
    </View>
  );
}

function RailAction({ icon, label, onPress }: { icon: IconName; label: string; onPress?: () => void }) {
  return (
    <Tap onPress={onPress} style={styles.railAction} hitSlop={6} accessibilityLabel={label}>
      <Icon name={icon} size={30} />
      <Text style={[Type.tab, styles.railLabel, styles.shadow]}>{label}</Text>
    </Tap>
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

/* ───────────────────────── Browse: search and a flat list ───────────────────────── */

function Browse({ topInset }: { topInset: number }) {
  const [query, setQuery] = useState('');
  const characters = usePeek((s) => s.characters);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return characters.filter((c) => !q || [c.name, c.home, c.does, c.tagline].some((s) => s.toLowerCase().includes(q)));
  }, [query, characters]);

  return (
    <ScrollView
      style={{ marginTop: topInset }}
      contentContainerStyle={{ paddingBottom: 24 }}
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled">
      <View style={styles.search}>
        <Icon name="search" size={18} color={Colors.text2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={Colors.text3}
          style={[styles.searchInput, inputReset]}
          returnKeyType="search"
          autoCorrect={false}
          keyboardAppearance="dark"
        />
      </View>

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
      <Avatar uri={c.avatar} size={48} />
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
  feed: { flex: 1, backgroundColor: Colors.bg },

  tabs: { position: 'absolute', top: 0, left: 0, right: 0 },
  tabsRow: { height: NavHeight, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22 },
  tab: { alignItems: 'center', gap: 5, paddingTop: 7 },
  tabText: { fontSize: 16.5, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
  tabTextOff: { color: 'rgba(255,255,255,0.62)', fontWeight: '600' },
  underline: { width: 26, height: 2.5, borderRadius: 2, backgroundColor: Colors.text },
  searchBtn: { position: 'absolute', right: Gutter, bottom: 0, height: NavHeight, justifyContent: 'center' },

  scrimTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 150 },
  scrimBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '48%' },
  shadow: { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },

  rail: { position: 'absolute', right: 10, bottom: 22, alignItems: 'center', gap: 20 },
  railAvatar: { borderWidth: 1.5, borderColor: Colors.text, borderRadius: 26, marginBottom: 9 },
  railPlus: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railAction: { alignItems: 'center', gap: 3 },
  railLabel: { fontSize: 12, fontWeight: '600' },

  caption: { position: 'absolute', left: Gutter, right: 84, bottom: 20, gap: 3 },
  captionName: { fontSize: 17, fontWeight: '700' },
  captionRole: { color: 'rgba(255,255,255,0.8)' },
  captionBio: { fontSize: 15, marginTop: 3 },

  search: {
    height: 40,
    marginHorizontal: Gutter,
    marginTop: 6,
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: Colors.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, height: '100%', fontFamily: Font, color: Colors.text, fontSize: 16, letterSpacing: -0.2 },
  unavailable: { alignItems: 'center', paddingTop: 160 },
  row: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Gutter },
  rowBody: { flex: 1, gap: 2 },
  none: { textAlign: 'center', paddingTop: 40 },
});

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card, CardRule, SectionTitle } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { Colors, Font, Gutter, inputReset, NavHeight, Type } from '@/constants/theme';
import { avatarUri, CATEGORIES, coverUri, PERSONAS, type Persona } from '@/data/personas';
import { usePeek } from '@/store/peek';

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
  return (
    <View style={styles.feed} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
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
  const added = usePeek((s) => s.friends.includes(p.id));
  const addFriend = usePeek((s) => s.addFriend);

  return (
    <View style={{ height }}>
      <Image source={{ uri: coverUri(p) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      <LinearGradient colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']} style={styles.scrimTop} />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.88)']} locations={[0, 0.5, 1]} style={styles.scrimBottom} />

      <View style={styles.rail}>
        <Tap haptics={added ? 'tap' : 'none'} onPress={() => (added ? openProfile(p.id) : addFriend(p.id))} accessibilityLabel={added ? `${p.name}'s profile` : `Add ${p.name}`}>
          <View style={styles.railAvatar}>
            <Avatar uri={avatarUri(p)} size={46} />
          </View>
          <View style={[styles.railPlus, added && { backgroundColor: Colors.text }]}>
            <Icon name={added ? 'check' : 'add'} size={13} color={Colors.onAccent} />
          </View>
        </Tap>
        <RailAction icon="chat" label="Chat" onPress={() => openChat(p.id)} />
        <RailAction icon="play" label="Story" onPress={() => openStory(p.id)} />
        <RailAction icon="share" label="Share" onPress={() => Share.share({ message: `Meet ${p.name} on Peek. ${p.tagline}` })} />
      </View>

      <View style={styles.caption}>
        <View style={styles.captionTop}>
          <Tap onPress={() => openProfile(p.id)} style={{ flexShrink: 1 }}>
            <Text style={[Type.h1, styles.shadow]} numberOfLines={1}>
              {p.name}
            </Text>
          </Tap>
          {added ? (
            <Button title="Chat" size="pill" variant="light" onPress={() => openChat(p.id)} />
          ) : (
            <Button title="Add" icon="add" size="pill" haptics="none" onPress={() => addFriend(p.id)} />
          )}
        </View>
        <Text style={[Type.sub, styles.captionRole, styles.shadow]}>
          {p.role} · {p.city} · AI
        </Text>
        <Text style={[Type.body, styles.shadow]} numberOfLines={3}>
          {p.tagline}
        </Text>
      </View>
    </View>
  );
}

function RailAction({ icon, label, onPress }: { icon: IconName; label: string; onPress?: () => void }) {
  return (
    <Tap onPress={onPress} style={styles.railAction} hitSlop={6} accessibilityLabel={label}>
      <Icon name={icon} size={32} />
      <Text style={[Type.tab, styles.railLabel, styles.shadow]}>{label}</Text>
    </Tap>
  );
}

/* ───────────────────────── Browse: search plus a quick-add card ───────────────────────── */

function Browse({ topInset }: { topInset: number }) {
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
        {CATEGORIES.map((c) => {
          const active = c === category;
          return (
            <Tap key={c} feedback="none" haptics="select" onPress={() => setCategory(c)} style={[styles.chip, active && styles.chipOn]}>
              <Text style={[Type.button, styles.chipText, active && { color: Colors.bg }]}>{c}</Text>
            </Tap>
          );
        })}
      </ScrollView>

      <SectionTitle title={category === 'All' && !query ? 'Quick add' : 'Results'} note={`${results.length}`} />
      {results.length > 0 ? (
        <Card>
          {results.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <CardRule inset={12 + 48 + 12} />}
              <PersonRow persona={p} />
            </View>
          ))}
        </Card>
      ) : (
        <Text style={[Type.body, styles.none]}>No one matches{query ? ` “${query}”` : ''}.</Text>
      )}
    </ScrollView>
  );
}

function PersonRow({ persona: p }: { persona: Persona }) {
  const added = usePeek((s) => s.friends.includes(p.id));
  const addFriend = usePeek((s) => s.addFriend);
  return (
    <Tap feedback="row" style={styles.row} onPress={() => openProfile(p.id)} accessibilityLabel={p.name}>
      <Avatar uri={avatarUri(p)} size={48} />
      <View style={styles.rowBody}>
        <Text style={Type.name} numberOfLines={1}>
          {p.name}
        </Text>
        <Text style={Type.sub} numberOfLines={1}>
          {p.role} · {p.city}
        </Text>
      </View>
      {added ? (
        <Button title="Chat" size="pill" variant="secondary" onPress={() => openChat(p.id)} />
      ) : (
        <Button title="Add" icon="addPerson" size="pill" haptics="none" onPress={() => addFriend(p.id)} />
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  feed: { flex: 1, backgroundColor: Colors.black },

  tabs: { position: 'absolute', top: 0, left: 0, right: 0 },
  tabsRow: { height: NavHeight, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22 },
  tab: { alignItems: 'center', gap: 5, paddingTop: 7 },
  tabText: { fontSize: 17, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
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

  caption: { position: 'absolute', left: Gutter, right: 78, bottom: 22, gap: 5 },
  captionTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  captionRole: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '500', marginBottom: 2 },

  search: {
    height: 42,
    marginHorizontal: Gutter,
    marginTop: 6,
    borderRadius: 21,
    backgroundColor: Colors.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, height: '100%', fontFamily: Font, color: Colors.text, fontSize: 16, letterSpacing: -0.2 },
  chips: { paddingHorizontal: Gutter, gap: 8, paddingTop: 12 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: Colors.fill, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.text },
  chipText: { fontSize: 14.5 },
  row: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  rowBody: { flex: 1, gap: 2 },
  none: { color: Colors.text2, textAlign: 'center', paddingTop: 32 },
});

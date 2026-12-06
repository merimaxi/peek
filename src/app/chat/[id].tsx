import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { CircleButton } from '@/components/CircleButton';
import { Icon } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { TypingDots } from '@/components/TypingDots';
import { Colors, Font, Gutter, inputReset, NavHeight, Type } from '@/constants/theme';
import type { Character, ChatMessage } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { usePolling } from '@/lib/hooks';
import { goBack } from '@/lib/nav';
import { getSnap, type PreparedSnap } from '@/lib/snap';
import { chatStatus, streakOf, useCharacter, usePeek, type Outgoing } from '@/store/peek';

/** How often the open chat checks for new messages. */
const POLL_MS = 3000;
const EMPTY: ChatMessage[] = [];
const NONE: Outgoing[] = [];

/** One row in the thread: a message from the server, or one of yours still on its way. */
type Item = {
  key: string;
  mine: boolean;
  text: string | null;
  image: string | null;
  out?: Outgoing;
};

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const character = useCharacter(id);
  const loaded = usePeek((s) => s.characters.length > 0);
  const insets = useSafeAreaInsets();
  const thread = usePeek((s) => s.threads[id] ?? EMPTY);
  const outbox = usePeek((s) => s.outbox[id] ?? NONE);
  const typing = usePeek((s) => s.typing[id]);
  const readThrough = usePeek((s) => s.readThrough[id]);
  const isFriend = usePeek((s) => s.friends.includes(id));
  const send = usePeek((s) => s.send);
  const syncThread = usePeek((s) => s.syncThread);
  const markSeen = usePeek((s) => s.markSeen);
  const [draft, setDraft] = useState('');
  const [snap, setSnap] = useState<PreparedSnap | null>(null);
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // Replies, and messages they send first, show up on their own.
  usePolling(
    async () => {
      if ((await syncThread(id)) > 0) haptic.receive();
    },
    POLL_MS,
    focused && !!character,
  );

  // Everything on screen counts as seen while the chat is open.
  useFocusEffect(
    useCallback(() => {
      markSeen(id);
    }, [id, markSeen, thread.length]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Inverted list: newest first.
  const data = useMemo<Item[]>(() => {
    const sent = thread.map((m) => ({ key: String(m.id), mine: m.sender === 'user', text: m.text, image: m.image }));
    const pending = outbox.map((o) => ({ key: o.key, mine: true, text: o.text ?? null, image: o.image?.uri ?? null, out: o }));
    return [...sent, ...pending].reverse();
  }, [thread, outbox]);

  if (!character) {
    return (
      <View style={[styles.screen, styles.missing]}>
        {loaded && <Text style={[Type.body, { color: Colors.text2 }]}>This person is not on Peek anymore.</Text>}
        <CircleButton icon="back" label="Go back" onPress={goBack} />
      </View>
    );
  }

  const c = character;
  const status = outbox.length ? null : chatStatus(thread, readThrough, typing);
  const streak = streakOf(thread);
  const canSend = !!draft.trim() || !!snap;
  const submit = (text = draft) => {
    if (!text.trim() && !snap) return;
    send(c.slug, { text, image: snap ?? undefined });
    setDraft('');
    setSnap(null);
  };
  const attach = async (source: 'camera' | 'library') => {
    try {
      const picked = await getSnap(source);
      if (picked) setSnap(picked);
    } catch (e) {
      console.warn('[peek] could not use that photo', e);
    }
  };
  const showStarters = !snap && outbox.length === 0 && !thread.some((m) => m.sender === 'user') && c.starters.length > 0;
  const openProfile = () => router.push({ pathname: '/persona/[id]', params: { id: c.slug } });

  return (
    <KeyboardAvoidingView style={[styles.screen, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <CircleButton icon="back" label="Back" onPress={goBack} />
        <Tap style={styles.who} onPress={openProfile} accessibilityLabel={`${c.first}'s profile`}>
          <Avatar uri={c.avatar} size={36} />
          <View style={{ flexShrink: 1 }}>
            <Text style={Type.name} numberOfLines={1}>
              {c.first}
            </Text>
            <Text style={[Type.sub, { fontSize: 12.5 }]} numberOfLines={1}>
              {status?.kind === 'typing' ? 'Typing…' : c.home}
            </Text>
          </View>
        </Tap>
        {streak > 0 && (
          <View style={styles.streak}>
            <Icon name="flame" size={14} color={Colors.text2} />
            <Text style={Type.sub}>{streak}</Text>
          </View>
        )}
      </View>

      <FlatList
        inverted
        data={data}
        keyExtractor={(m) => m.key}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          status?.kind === 'typing' ? (
            <Typing name={c.first} />
          ) : status ? (
            <Text style={[Type.sub, styles.status]}>{status.kind === 'read' ? 'Read' : 'Delivered'}</Text>
          ) : undefined
        }
        ListFooterComponent={<Intro character={c} isFriend={isFriend} />}
        renderItem={({ item, index }) => (
          // In an inverted list, index + 1 is the item visually above.
          <Row item={item} name={c.first} startsGroup={data[index + 1]?.mine !== item.mine} />
        )}
      />

      {showStarters && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.startersWrap}
          contentContainerStyle={styles.starters}>
          {c.starters.map((s) => (
            <Tap key={s} haptics="none" onPress={() => submit(s)} style={styles.starter}>
              <Text style={[Type.sub, styles.starterText]}>{s}</Text>
            </Tap>
          ))}
        </ScrollView>
      )}

      {snap && (
        <View style={styles.attached}>
          <Image source={{ uri: snap.uri }} style={styles.attachedPhoto} contentFit="cover" />
          <Tap style={styles.attachedRemove} onPress={() => setSnap(null)} hitSlop={10} accessibilityLabel="Remove photo">
            <Icon name="close" size={14} />
          </Tap>
        </View>
      )}

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {/* Browsers have no camera to hand; the photo button opens their file picker. */}
        {Platform.OS !== 'web' && (
          <Tap style={styles.tool} onPress={() => attach('camera')} accessibilityLabel="Take a photo">
            <Icon name="camera" size={24} color={Colors.text2} />
          </Tap>
        )}
        <View style={styles.inputWrap}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={snap ? 'Add a caption…' : 'Message…'}
            placeholderTextColor={Colors.text3}
            style={[styles.input, inputReset]}
            // Web textareas swallow Return, so the composer is single-line there.
            multiline={Platform.OS !== 'web'}
            onSubmitEditing={() => submit()}
            submitBehavior="submit"
            returnKeyType="send"
            keyboardAppearance="dark"
          />
          {!snap && (
            <Tap style={styles.inlineTool} onPress={() => attach('library')} hitSlop={8} accessibilityLabel="Send a photo">
              <Icon name="photo" size={21} color={Colors.text2} />
            </Tap>
          )}
        </View>
        <Tap
          haptics="none"
          disabled={!canSend}
          onPress={() => submit()}
          style={[styles.send, !canSend && styles.sendOff]}
          accessibilityLabel="Send">
          <Icon name="send" size={20} color={canSend ? Colors.onAccent : Colors.text3} />
        </Tap>
      </View>
    </KeyboardAvoidingView>
  );
}

function Intro({ character: c, isFriend }: { character: Character; isFriend: boolean }) {
  const addFriend = usePeek((s) => s.addFriend);
  return (
    <View style={styles.intro}>
      <Avatar uri={c.avatar} size={80} />
      <Text style={[Type.h1, { fontSize: 20, marginTop: 10 }]}>{c.first}</Text>
      <Text style={Type.sub}>
        {c.age} · {c.home}
      </Text>
      {!isFriend && <Button title="Add friend" size="small" haptics="none" onPress={() => addFriend(c.slug)} style={{ marginTop: 14 }} />}
    </View>
  );
}

function Row({ item, name, startsGroup }: { item: Item; name: string; startsGroup: boolean }) {
  const retry = usePeek((s) => s.retry);
  const discard = usePeek((s) => s.discard);
  const { id } = useLocalSearchParams<{ id: string }>();
  const out = item.out;
  return (
    <View style={[{ marginTop: startsGroup ? 10 : 3 }, out?.status === 'sending' && styles.sending]}>
      {item.image ? <Snap item={item} name={name} /> : <Bubble mine={item.mine} text={item.text ?? ''} />}
      {out?.status === 'failed' && (
        <View style={styles.failed}>
          <Tap onPress={() => retry(id, out.key)} accessibilityLabel="Retry" hitSlop={6}>
            <Text style={Type.sub}>
              Not sent. <Text style={styles.failedAction}>Tap to retry</Text>
            </Text>
          </Tap>
          <Tap onPress={() => discard(id, out.key)} accessibilityLabel="Delete" hitSlop={6}>
            <Text style={[Type.sub, styles.failedAction]}>Delete</Text>
          </Tap>
        </View>
      )}
    </View>
  );
}

/** One text in a bubble: yours on the right in the accent, theirs on the left in gray. */
function Bubble({ mine, text, style }: { mine: boolean; text: string; style?: object }) {
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs, style]}>
      <Text style={[Type.body, mine && { color: Colors.onAccent }]} selectable>
        {text}
      </Text>
    </View>
  );
}

/** Each photo's shape once it has loaded, so it keeps it when the list re-renders. */
const aspects = new Map<string, number>();
/** Snaps keep their own shape, between a tall phone photo and a wide one. */
const clampAspect = (a: number) => Math.min(4 / 3, Math.max(9 / 16, a));

/** A snap: the photo, with its caption under it as a text from the same side. Tap for full screen. */
function Snap({ item, name }: { item: Item; name: string }) {
  const uri = item.image!;
  const [aspect, setAspect] = useState(() => aspects.get(uri) ?? 3 / 4);
  // Photos still uploading only exist on this device; open them once they've landed.
  const open = item.out
    ? undefined
    : () => router.push({ pathname: '/photo', params: { uri, caption: item.text ?? '', from: item.mine ? 'You' : name } });
  return (
    <View style={item.mine ? styles.right : styles.left}>
      <Tap onPress={open} disabled={!open} accessibilityLabel={item.mine ? 'Your snap' : `Snap from ${name}`}>
        <Image
          source={{ uri }}
          style={[styles.snap, { aspectRatio: aspect, width: aspect > 1 ? 260 : 220 }]}
          contentFit="cover"
          transition={150}
          onLoad={({ source }) => {
            if (!source.width || !source.height) return;
            const a = clampAspect(source.width / source.height);
            aspects.set(uri, a);
            setAspect(a);
          }}
        />
      </Tap>
      {!!item.text && <Bubble mine={item.mine} text={item.text} style={styles.caption} />}
    </View>
  );
}

function Typing({ name }: { name: string }) {
  return (
    <View style={[styles.bubble, styles.theirs, styles.typing]} accessibilityLabel={`${name} is typing`}>
      <TypingDots color={Colors.text2} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  header: { height: NavHeight, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4, paddingRight: Gutter },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  list: { paddingTop: 12, paddingBottom: 8, paddingHorizontal: Gutter - 4 },
  intro: { alignItems: 'center', gap: 2, paddingTop: 28, paddingBottom: 20 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20 },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.accent },
  theirs: { alignSelf: 'flex-start', backgroundColor: Colors.fillHi },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  snap: { borderRadius: 16, backgroundColor: Colors.fill },
  caption: { marginTop: 3 },
  sending: { opacity: 0.55 },
  typing: { marginTop: 10, paddingVertical: 14 },
  status: { alignSelf: 'flex-end', fontSize: 12.5, paddingTop: 6, paddingRight: 4 },
  failed: { flexDirection: 'row', justifyContent: 'flex-end', gap: 14, paddingTop: 4, paddingRight: 4 },
  failedAction: { color: Colors.text, fontWeight: '600' },
  startersWrap: { flexGrow: 0 },
  starters: { paddingHorizontal: Gutter - 4, gap: 8, paddingVertical: 8 },
  starter: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: Colors.fill, justifyContent: 'center' },
  starterText: { color: Colors.text, fontSize: 14.5 },
  attached: { alignSelf: 'flex-start', marginLeft: Gutter - 4, marginTop: 8 },
  attachedPhoto: { width: 72, height: 96, borderRadius: 10, backgroundColor: Colors.fill },
  attachedRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: Gutter - 4, paddingTop: 8 },
  tool: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  inputWrap: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: Colors.fill,
    borderRadius: 20,
    paddingLeft: 16,
    paddingRight: 6,
  },
  input: { flex: 1, fontFamily: Font, color: Colors.text, fontSize: 16, letterSpacing: -0.2, maxHeight: 120, paddingVertical: 9 },
  inlineTool: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: Colors.fill },
});

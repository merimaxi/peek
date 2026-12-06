import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { TypingDots } from '@/components/TypingDots';
import { Colors, Font, Gutter, inputReset, NavHeight, onPhoto, PhotoRadius, Type } from '@/constants/theme';
import type { Character, ChatMessage } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { useNow, usePolling } from '@/lib/hooks';
import { pickMedia, type Picked } from '@/lib/media';
import { goBack } from '@/lib/nav';
import { chatStatus, isGone, streakOf, useCharacter, usePeek, type Expiry, type Media, type Outgoing } from '@/store/peek';

/** How often the open chat checks for new messages. */
const POLL_MS = 3000;
const EMPTY: ChatMessage[] = [];
const NONE: Outgoing[] = [];

/** One row in the thread: a message from the server, or one of yours still on its way. */
type Item = {
  key: string;
  /** The server's id; unset while it's still sending. */
  id?: number;
  mine: boolean;
  text: string | null;
  media: Media | null;
  out?: Outgoing;
};

export const EXPIRY_NOTE: Record<Expiry, string> = {
  view: 'Chats disappear after you’ve seen them.',
  day: 'Chats disappear 24 hours after you’ve seen them.',
  keep: 'Chats are kept until you delete them.',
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
  const expiry = usePeek((s) => s.expiry[id] ?? 'view');
  const viewedAt = usePeek((s) => s.viewedAt);
  const saved = usePeek((s) => s.saved);
  const sentMedia = usePeek((s) => s.sentMedia);
  const send = usePeek((s) => s.send);
  const syncThread = usePeek((s) => s.syncThread);
  const markSeen = usePeek((s) => s.markSeen);
  const leaveChat = usePeek((s) => s.leaveChat);
  const [draft, setDraft] = useState('');
  const [staged, setStaged] = useState<Picked | null>(null);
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

  // Closing the chat is what counts as having seen it: that is when messages start to disappear.
  useEffect(() => () => leaveChat(id), [id, leaveChat]);

  // Inverted list: newest first. Messages that have disappeared are still on the server, as the friend's memory.
  const now = useNow(60_000); // a day-long rule runs out while the chat is open
  const data = useMemo<Item[]>(() => {
    const rule = { expiry: { [id]: expiry }, viewedAt, saved };
    const sent = thread
      .filter((m) => !isGone(m, rule, id, now))
      .map((m) => ({
        key: String(m.id),
        id: m.id,
        mine: m.sender === 'user',
        text: m.text,
        media: sentMedia[m.id] ?? (m.image ? { kind: 'photo' as const, uri: m.image, aspect: 0 } : null),
      }));
    const pending = outbox.map((o) => ({ key: o.key, mine: true, text: o.text ?? null, media: o.media ?? null, out: o }));
    return [...sent, ...pending].reverse();
  }, [id, thread, outbox, expiry, viewedAt, saved, sentMedia, now]);

  if (!character) {
    return (
      <View style={[styles.screen, styles.missing]}>
        {loaded && <Text style={Type.sub}>This person is not on Peek anymore.</Text>}
        <IconButton icon="back" label="Go back" onPress={goBack} />
      </View>
    );
  }

  const c = character;
  const status = outbox.length ? null : chatStatus(thread, readThrough, typing);
  const streak = streakOf(thread);
  const canSend = !!draft.trim() || !!staged?.attachment;
  const submit = (text = draft) => {
    if (!text.trim() && !staged?.attachment) return;
    send(c.slug, { text, media: staged?.media, attachment: staged?.attachment });
    setDraft('');
    setStaged(null);
  };
  const attach = async (source: 'camera' | 'library') => {
    try {
      const picked = await pickMedia(source);
      if (picked) setStaged(picked);
    } catch (e) {
      console.warn('[peek] could not use that photo', e);
    }
  };
  const showStarters = !staged && !draft && outbox.length === 0 && !thread.some((m) => m.sender === 'user') && c.starters.length > 0;
  const openProfile = () => router.push({ pathname: '/persona/[id]', params: { id: c.slug } });
  const openOptions = () => router.push({ pathname: '/chat-options/[id]', params: { id: c.slug } });
  const headerHeight = insets.top + NavHeight;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        inverted
        data={data}
        keyExtractor={(m) => m.key}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        // Inverted: paddingBottom is the top of the conversation, under the floating header.
        contentContainerStyle={[styles.list, { paddingBottom: headerHeight + 8 }]}
        // A short conversation keeps the introduction at the top and the messages by the composer.
        ListFooterComponentStyle={styles.introSlot}
        ListHeaderComponent={
          status?.kind === 'typing' ? (
            <Typing name={c.first} />
          ) : status ? (
            <Text style={[Type.caption, styles.status]}>{status.kind === 'read' ? 'Read' : 'Delivered'}</Text>
          ) : undefined
        }
        ListFooterComponent={<Intro character={c} expiry={expiry} isFriend={isFriend} />}
        renderItem={({ item, index }) => (
          // In an inverted list, index + 1 is the message visually above.
          <Bubble chatId={c.slug} item={item} startsGroup={data[index + 1]?.mine !== item.mine} />
        )}
      />

      {/* The header floats; the conversation fades out underneath it. */}
      <View style={[styles.header, { height: headerHeight + 24, paddingTop: insets.top }]} pointerEvents="box-none">
        <LinearGradient
          colors={['rgba(0,0,0,1)', 'rgba(0,0,0,1)', 'rgba(0,0,0,0)']}
          locations={[0, headerHeight / (headerHeight + 24), 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.headerRow} pointerEvents="box-none">
          <IconButton icon="back" label="Back" onPress={goBack} />
          <Tap style={styles.who} onPress={openProfile} accessibilityLabel={`${c.first}'s profile`}>
            <Avatar uri={c.avatar} size={32} />
            <View style={{ flexShrink: 1 }}>
              <View style={styles.nameRow}>
                <Text style={[Type.name, { fontSize: 16 }]} numberOfLines={1}>
                  {c.first}
                </Text>
                {streak > 0 && (
                  <View style={styles.streak} accessibilityLabel={`${streak} day streak`}>
                    <Icon name="flame" size={12} color={Colors.text2} />
                    <Text style={[Type.caption, { fontSize: 12.5 }]}>{streak}</Text>
                  </View>
                )}
              </View>
              <Text style={[Type.caption, { fontSize: 12.5 }]} numberOfLines={1}>
                {typing ? 'typing…' : c.home}
              </Text>
            </View>
          </Tap>
          <IconButton icon="more" label="Chat settings" onPress={openOptions} />
        </View>
      </View>

      {showStarters && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.startersWrap}
          contentContainerStyle={styles.starters}>
          {c.starters.map((s) => (
            <Tap key={s} haptics="none" onPress={() => submit(s)} style={styles.starter}>
              <Text style={[Type.sub, { color: Colors.text }]}>{s}</Text>
            </Tap>
          ))}
        </ScrollView>
      )}

      <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Glass style={styles.composer}>
          {staged && <Staged media={staged.media} onRemove={() => setStaged(null)} />}
          <View style={styles.inputRow}>
            {/* Browsers have no camera to hand; the photo button opens their file picker. */}
            {Platform.OS !== 'web' && (
              <IconButton variant="plain" size={40} icon="camera" label="Take a photo or video" onPress={() => attach('camera')} />
            )}
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={staged ? 'Add a message' : `Message ${c.first}`}
              placeholderTextColor={Colors.text3}
              style={[styles.input, inputReset]}
              // Web textareas swallow Return, so the composer is single-line there.
              multiline={Platform.OS !== 'web'}
              onSubmitEditing={() => submit()}
              submitBehavior="submit"
              returnKeyType="send"
              keyboardAppearance="dark"
            />
            {canSend ? (
              <Tap haptics="none" onPress={() => submit()} style={styles.send} accessibilityRole="button" accessibilityLabel="Send">
                <Icon name="send" size={18} color={Colors.onAccent} />
              </Tap>
            ) : (
              <IconButton variant="plain" size={40} icon="photo" label="Choose a photo or video" onPress={() => attach('library')} />
            )}
          </View>
        </Glass>
      </View>
    </KeyboardAvoidingView>
  );
}

function Intro({ character: c, expiry, isFriend }: { character: Character; expiry: Expiry; isFriend: boolean }) {
  const addFriend = usePeek((s) => s.addFriend);
  return (
    <View style={styles.intro}>
      <Avatar uri={c.avatar} size={96} />
      <Text style={[Type.title, { marginTop: 14 }]}>{c.first}</Text>
      <Text style={Type.sub}>
        {c.age} · {c.home}
      </Text>
      {!isFriend && <Button title="Add friend" size="small" haptics="none" onPress={() => addFriend(c.slug)} style={{ marginTop: 14 }} />}
      <Text style={[Type.caption, styles.introNote]}>{EXPIRY_NOTE[expiry]}</Text>
    </View>
  );
}

/** One message. Theirs is plain text on the page; yours sits in a tinted bubble. Photos and videos are tiles. */
function Bubble({ chatId, item, startsGroup }: { chatId: string; item: Item; startsGroup: boolean }) {
  const toggleSaved = usePeek((s) => s.toggleSaved);
  const retry = usePeek((s) => s.retry);
  const discard = usePeek((s) => s.discard);
  const isSaved = usePeek((s) => item.id !== undefined && !!s.saved[item.id]);
  const { mine, media, out, id } = item;
  return (
    <Tap
      feedback="none"
      haptics="none"
      delayLongPress={260}
      onLongPress={
        id === undefined
          ? undefined
          : () => {
              haptic.grab();
              toggleSaved(id);
            }
      }
      onPress={media ? () => router.push({ pathname: '/media/[id]', params: { id: chatId, m: item.key } }) : undefined}
      accessibilityHint={id === undefined ? undefined : 'Hold to keep this message'}
      style={[
        styles.message,
        mine ? styles.mine : styles.theirs,
        { marginTop: startsGroup ? 22 : mine ? 6 : 12 },
        out?.status === 'sending' && styles.sending,
      ]}>
      {media && <Tile media={media} />}
      {!!item.text &&
        (mine ? (
          <View style={styles.bubble}>
            <Text style={[Type.body, { color: Colors.bubbleText }]}>{item.text}</Text>
          </View>
        ) : (
          <Text style={Type.body}>{item.text}</Text>
        ))}
      {out?.status === 'failed' && (
        <View style={styles.failed}>
          <Tap onPress={() => retry(chatId, out.key)} accessibilityLabel="Retry" hitSlop={6}>
            <Text style={Type.sub}>
              Not sent. <Text style={styles.failedAction}>Tap to retry</Text>
            </Text>
          </Tap>
          <Tap onPress={() => discard(chatId, out.key)} accessibilityLabel="Delete" hitSlop={6}>
            <Text style={[Type.sub, styles.failedAction]}>Delete</Text>
          </Tap>
        </View>
      )}
      {isSaved && (
        <View style={styles.saved}>
          <Icon name="bookmark" size={10} color={Colors.text3} />
          <Text style={[Type.caption, { fontSize: 12, color: Colors.text3 }]}>Kept</Text>
        </View>
      )}
    </Tap>
  );
}

/** Each friend photo's shape once it has loaded, so it keeps it when the list re-renders. */
const aspects = new Map<string, number>();

/** A photo, or a video's still frame with a play mark, at the media's own shape. */
function Tile({ media }: { media: Media }) {
  const { width: screen } = useWindowDimensions();
  const still = media.kind === 'photo' ? media.uri : media.poster;
  // A friend's photo has no known shape until it loads (aspect 0); remember it once it does.
  const [loaded, setLoaded] = useState(() => (still ? aspects.get(still) : undefined));
  const aspect = media.aspect || loaded || 3 / 4;
  const width = Math.min(280, Math.round(screen * 0.66));
  const height = Math.round(width / Math.min(1.6, Math.max(0.66, aspect)));
  return (
    <View style={[styles.tile, { width, height }]} accessibilityLabel={media.kind === 'photo' ? 'Photo' : 'Video'}>
      {/* Shown until the picture arrives; a friend's photo can take a few seconds. */}
      {media.kind === 'photo' && <TypingDots color={Colors.text3} />}
      {still && (
        <Image
          source={{ uri: still }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          onLoad={({ source }) => {
            if (media.aspect || !source.width || !source.height) return;
            aspects.set(still, source.width / source.height);
            setLoaded(source.width / source.height);
          }}
        />
      )}
      {media.kind === 'video' && (
        <>
          <View style={styles.play}>
            <Icon name="play" size={20} />
          </View>
          {!!media.duration && <Text style={[Type.caption, styles.duration, onPhoto]}>{clock(media.duration)}</Text>}
        </>
      )}
    </View>
  );
}

/** What you are about to send, sitting in the composer until you send or remove it. */
function Staged({ media, onRemove }: { media: Media; onRemove: () => void }) {
  const still = media.kind === 'photo' ? media.uri : media.poster;
  return (
    <View style={styles.staged}>
      <View style={styles.stagedTile}>
        {still && <Image source={{ uri: still }} style={StyleSheet.absoluteFill} contentFit="cover" />}
        {media.kind === 'video' && <Icon name="play" size={18} />}
      </View>
      <Tap onPress={onRemove} hitSlop={10} style={styles.unstage} accessibilityRole="button" accessibilityLabel="Remove attachment">
        <Icon name="close" size={10} color="#000000" />
      </Tap>
    </View>
  );
}

function Typing({ name }: { name: string }) {
  return (
    <View style={styles.typing} accessibilityLabel={`${name} is typing`}>
      <TypingDots color={Colors.text2} />
    </View>
  );
}

function clock(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 16 },

  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerRow: { height: NavHeight, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 8 },

  list: { flexGrow: 1, paddingTop: 12, paddingHorizontal: Gutter },
  introSlot: { marginTop: 'auto' },
  intro: { alignItems: 'center', gap: 3, paddingTop: 20, paddingBottom: 28 },
  introNote: { color: Colors.text3, textAlign: 'center', marginTop: 10, maxWidth: 260, lineHeight: 18 },

  message: { gap: 10 },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: '80%' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start', maxWidth: '88%' },
  bubble: { backgroundColor: Colors.bubble, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tile: { borderRadius: PhotoRadius, backgroundColor: Colors.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.scrim, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  duration: { position: 'absolute', right: 12, bottom: 10, color: Colors.text, fontWeight: '600' },
  typing: { alignSelf: 'flex-start', marginTop: 20, height: 24, justifyContent: 'center' },
  status: { alignSelf: 'flex-end', paddingTop: 6, color: Colors.text3 },
  sending: { opacity: 0.55 },
  failed: { flexDirection: 'row', gap: 14, paddingTop: 2 },
  failedAction: { color: Colors.text, fontWeight: '600' },

  startersWrap: { flexGrow: 0 },
  starters: { paddingHorizontal: 12, gap: 8, paddingTop: 8 },
  starter: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.surface, justifyContent: 'center' },

  composerWrap: { paddingHorizontal: 12, paddingTop: 10 },
  composer: { borderRadius: 26, padding: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end' },
  input: {
    flex: 1,
    fontFamily: Font,
    color: Colors.text,
    fontSize: 17,
    letterSpacing: -0.35,
    minHeight: 40,
    maxHeight: 132,
    paddingTop: 9,
    paddingBottom: 9,
    paddingHorizontal: 4,
  },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  staged: { alignSelf: 'flex-start', margin: 6, marginBottom: 4 },
  stagedTile: { width: 72, height: 72, borderRadius: 14, backgroundColor: Colors.surfaceHi, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  unstage: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

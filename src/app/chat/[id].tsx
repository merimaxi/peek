import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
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
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { TypingDots } from '@/components/TypingDots';
import { Colors, Font, Gutter, inputReset, NavHeight, onPhoto, PhotoRadius, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { haptic } from '@/lib/haptics';
import { pickMedia, type Picked } from '@/lib/media';
import { goBack } from '@/lib/nav';
import { usePeek, type Expiry, type Media, type Message } from '@/store/peek';

const EMPTY: Message[] = [];

export const EXPIRY_NOTE: Record<Expiry, string> = {
  view: 'Chats disappear after you’ve seen them.',
  day: 'Chats disappear 24 hours after you’ve seen them.',
  keep: 'Chats are kept until you delete them.',
};

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const persona = getPersona(id);
  const insets = useSafeAreaInsets();
  const thread = usePeek((s) => s.threads[id] ?? EMPTY);
  const typing = usePeek((s) => !!s.typing[id]);
  const failed = usePeek((s) => !!s.failed[id]);
  const expiry = usePeek((s) => s.expiry[id] ?? 'view');
  const send = usePeek((s) => s.send);
  const retry = usePeek((s) => s.retry);
  const markRead = usePeek((s) => s.markRead);
  const leaveChat = usePeek((s) => s.leaveChat);
  const [draft, setDraft] = useState('');
  const [staged, setStaged] = useState<Picked | null>(null);

  useEffect(() => {
    markRead(id);
  }, [id, markRead, thread.length]);

  // Closing the chat is what counts as having seen it: that is when messages start to disappear.
  useEffect(() => () => leaveChat(id), [id, leaveChat]);

  // Inverted list: newest first. Messages that have disappeared stay in the store only as the friend's memory.
  const data = useMemo(() => thread.filter((m) => !m.hidden).reverse(), [thread]);

  if (!persona) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={Type.sub}>This person is not on Peek anymore.</Text>
        <IconButton icon="back" label="Go back" onPress={goBack} />
      </View>
    );
  }

  const canSend = !!draft.trim() || !!staged;
  const submit = (text = draft) => {
    if (!text.trim() && !staged) return;
    send(persona.id, text, staged?.media, staged?.attachment);
    setDraft('');
    setStaged(null);
  };
  const attach = async (source: 'camera' | 'library') => {
    const picked = await pickMedia(source);
    if (picked) setStaged(picked);
  };
  const showStarters = !staged && !draft && !thread.some((m) => m.from === 'me');
  const openProfile = () => router.push({ pathname: '/persona/[id]', params: { id: persona.id } });
  const openOptions = () => router.push({ pathname: '/chat-options/[id]', params: { id: persona.id } });
  const headerHeight = insets.top + NavHeight;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        inverted
        data={data}
        keyExtractor={(m) => m.id}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        // Inverted: paddingBottom is the top of the conversation, under the floating header.
        contentContainerStyle={[styles.list, { paddingBottom: headerHeight + 8 }]}
        // A short conversation keeps the introduction at the top and the messages by the composer.
        ListFooterComponentStyle={styles.introSlot}
        ListHeaderComponent={typing ? <Typing name={persona.name} /> : failed ? <Failed name={persona.name} onRetry={() => retry(persona.id)} /> : undefined}
        ListFooterComponent={<Intro persona={persona} expiry={expiry} />}
        renderItem={({ item, index }) => (
          // In an inverted list, index + 1 is the message visually above.
          <Bubble chatId={persona.id} message={item} startsGroup={data[index + 1]?.from !== item.from} />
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
          <Tap style={styles.who} onPress={openProfile} accessibilityLabel={`${persona.name}'s profile`}>
            <Avatar uri={avatarUri(persona)} size={32} />
            <View>
              <Text style={[Type.name, { fontSize: 16 }]} numberOfLines={1}>
                {persona.name}
              </Text>
              <Text style={[Type.caption, { fontSize: 12.5 }]} numberOfLines={1}>
                {typing ? 'typing…' : persona.role}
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
          {persona.starters.map((s) => (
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
            <IconButton variant="plain" size={40} icon="camera" label="Take a photo or video" onPress={() => attach('camera')} />
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={staged ? 'Add a message' : `Message ${persona.name}`}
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

function Intro({ persona: p, expiry }: { persona: Persona; expiry: Expiry }) {
  return (
    <View style={styles.intro}>
      <Avatar uri={avatarUri(p)} size={96} />
      <Text style={[Type.title, { marginTop: 14 }]}>{p.name}</Text>
      <Text style={Type.sub}>
        {p.role} · {p.city}
      </Text>
      <Text style={[Type.caption, styles.introNote]}>
        {p.name} is an AI. {EXPIRY_NOTE[expiry]}
      </Text>
    </View>
  );
}

/** One message. Theirs is plain text on the page; yours sits in a tinted bubble. Photos and videos are tiles. */
function Bubble({ chatId, message, startsGroup }: { chatId: string; message: Message; startsGroup: boolean }) {
  const toggleSaved = usePeek((s) => s.toggleSaved);
  const mine = message.from === 'me';
  const { media } = message;
  return (
    <Tap
      feedback="none"
      haptics="none"
      delayLongPress={260}
      onLongPress={() => {
        haptic.grab();
        toggleSaved(chatId, message.id);
      }}
      onPress={media ? () => router.push({ pathname: '/media/[id]', params: { id: chatId, m: message.id } }) : undefined}
      accessibilityHint="Hold to keep this message"
      style={[styles.message, mine ? styles.mine : styles.theirs, { marginTop: startsGroup ? 22 : mine ? 6 : 12 }]}>
      {media && <Tile media={media} />}
      {!!message.text &&
        (mine ? (
          <View style={styles.bubble}>
            <Text style={[Type.body, { color: Colors.bubbleText }]}>{message.text}</Text>
          </View>
        ) : (
          <Text style={Type.body}>{message.text}</Text>
        ))}
      {message.saved && (
        <View style={styles.saved}>
          <Icon name="bookmark" size={10} color={Colors.text3} />
          <Text style={[Type.caption, { fontSize: 12, color: Colors.text3 }]}>Kept</Text>
        </View>
      )}
    </Tap>
  );
}

/** A photo, or a video's still frame with a play mark, at the media's own shape. */
function Tile({ media }: { media: Media }) {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(280, Math.round(screen * 0.66));
  const height = Math.round(width / Math.min(1.6, Math.max(0.66, media.aspect)));
  const still = media.kind === 'photo' ? media.uri : media.poster;
  return (
    <View style={[styles.tile, { width, height }]} accessibilityLabel={media.alt ?? (media.kind === 'photo' ? 'Photo' : 'Video')}>
      {/* Shown until the picture arrives; a friend's photo can take a few seconds. */}
      {media.kind === 'photo' && <TypingDots color={Colors.text3} />}
      {still && <Image source={{ uri: still }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />}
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

function Failed({ name, onRetry }: { name: string; onRetry: () => void }) {
  return (
    <Tap style={styles.failed} onPress={onRetry} accessibilityRole="button" accessibilityLabel="Retry">
      <Text style={Type.sub}>
        Couldn’t reach {name}. <Text style={{ color: Colors.text, fontWeight: '600' }}>Try again</Text>
      </Text>
    </Tap>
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
  failed: { alignSelf: 'flex-start', marginTop: 20 },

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

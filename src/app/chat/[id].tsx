import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { CircleButton } from '@/components/CircleButton';
import { Icon } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { TypingDots } from '@/components/TypingDots';
import { Colors, Font, Gutter, inputReset, NavHeight, Type } from '@/constants/theme';
import { avatarUri, getPersona, type Persona } from '@/data/personas';
import { goBack } from '@/lib/nav';
import { usePeek, type Message } from '@/store/peek';

const EMPTY: Message[] = [];

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const persona = getPersona(id);
  const insets = useSafeAreaInsets();
  const thread = usePeek((s) => s.threads[id] ?? EMPTY);
  const typing = usePeek((s) => !!s.typing[id]);
  const failed = usePeek((s) => !!s.failed[id]);
  const streak = usePeek((s) => s.streaks[id] ?? 0);
  const send = usePeek((s) => s.send);
  const retry = usePeek((s) => s.retry);
  const markRead = usePeek((s) => s.markRead);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    markRead(id);
  }, [id, markRead, thread.length]);

  // Inverted list: newest first.
  const data = useMemo(() => [...thread].reverse(), [thread]);

  if (!persona) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={[Type.body, { color: Colors.text2 }]}>This person is not on Peek anymore.</Text>
        <CircleButton icon="back" label="Go back" onPress={goBack} />
      </View>
    );
  }

  const first = persona.name.split(' ')[0];
  const canSend = !!draft.trim();
  const submit = (text = draft) => {
    if (!text.trim()) return;
    setDraft('');
    send(persona.id, text);
  };
  const showStarters = !thread.some((m) => m.from === 'me');
  const openProfile = () => router.push({ pathname: '/persona/[id]', params: { id: persona.id } });

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <CircleButton icon="back" label="Back" onPress={goBack} />
        <Tap style={styles.who} onPress={openProfile} accessibilityLabel={`${persona.name}'s profile`}>
          <Avatar uri={avatarUri(persona)} size={36} />
          <View style={{ flexShrink: 1 }}>
            <Text style={Type.name} numberOfLines={1}>
              {persona.name}
            </Text>
            <Text style={[Type.sub, { fontSize: 12.5 }]} numberOfLines={1}>
              {typing ? 'Typing…' : `${persona.role} · AI`}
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
        keyExtractor={(m) => m.id}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          typing ? <Typing name={first} /> : failed ? <Failed name={first} onRetry={() => retry(persona.id)} /> : undefined
        }
        ListFooterComponent={<Intro persona={persona} />}
        renderItem={({ item, index }) => (
          // In an inverted list, index + 1 is the message visually above.
          <Bubble message={item} startsGroup={data[index + 1]?.from !== item.from} />
        )}
      />

      {showStarters && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.startersWrap}
          contentContainerStyle={styles.starters}>
          {persona.starters.map((s) => (
            <Tap key={s} haptics="none" onPress={() => submit(s)} style={styles.starter}>
              <Text style={[Type.sub, styles.starterText]}>{s}</Text>
            </Tap>
          ))}
        </ScrollView>
      )}

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <View style={styles.inputWrap}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Message…"
            placeholderTextColor={Colors.text3}
            style={[styles.input, inputReset]}
            // Web textareas swallow Return, so the composer is single-line there.
            multiline={Platform.OS !== 'web'}
            onSubmitEditing={() => submit()}
            submitBehavior="submit"
            returnKeyType="send"
            keyboardAppearance="dark"
          />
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

function Intro({ persona: p }: { persona: Persona }) {
  return (
    <View style={styles.intro}>
      <Avatar uri={avatarUri(p)} size={80} />
      <Text style={[Type.h1, { fontSize: 20, marginTop: 10 }]}>{p.name}</Text>
      <Text style={Type.sub}>
        {p.role} · {p.city} · AI
      </Text>
    </View>
  );
}

/** One message in a bubble: yours on the right in the accent, theirs on the left in gray. */
function Bubble({ message, startsGroup }: { message: Message; startsGroup: boolean }) {
  const mine = message.from === 'me';
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs, { marginTop: startsGroup ? 10 : 3 }]}>
      <Text style={[Type.body, mine && { color: Colors.onAccent }]} selectable>
        {message.text}
      </Text>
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

function Failed({ name, onRetry }: { name: string; onRetry: () => void }) {
  return (
    <Tap style={styles.failed} onPress={onRetry} accessibilityLabel="Retry">
      <Text style={Type.sub}>
        Couldn’t reach {name}. <Text style={{ color: Colors.text, fontWeight: '600' }}>Tap to retry</Text>
      </Text>
    </Tap>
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
  typing: { marginTop: 10, paddingVertical: 14 },
  failed: { paddingTop: 12, paddingHorizontal: 4 },
  startersWrap: { flexGrow: 0 },
  starters: { paddingHorizontal: Gutter - 4, gap: 8, paddingVertical: 8 },
  starter: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: Colors.fill, justifyContent: 'center' },
  starterText: { color: Colors.text, fontSize: 14.5 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: Gutter - 4, paddingTop: 8 },
  inputWrap: { flex: 1, minHeight: 40, justifyContent: 'center', backgroundColor: Colors.fill, borderRadius: 20, paddingHorizontal: 16 },
  input: { fontFamily: Font, color: Colors.text, fontSize: 16, letterSpacing: -0.2, maxHeight: 120, paddingVertical: 9 },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: Colors.fill },
});

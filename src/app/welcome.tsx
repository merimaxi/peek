import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Colors, Font, Gutter, inputReset, Type } from '@/constants/theme';
import { usePeek } from '@/store/peek';

/** Asked once, on first launch: the name your friends call you. */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const setName = usePeek((s) => s.setName);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async () => {
    if (!draft.trim() || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await setName(draft);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top + 96, paddingBottom: Math.max(insets.bottom, 16) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.body}>
        <Text style={Type.large}>What’s your name?</Text>
        <Text style={Type.sub}>It’s what your friends on Peek will call you.</Text>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Your name"
          placeholderTextColor={Colors.text3}
          style={[styles.input, inputReset]}
          autoFocus
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          returnKeyType="done"
          keyboardAppearance="dark"
          maxLength={40}
          onSubmitEditing={submit}
        />
        {failed && <Text style={Type.sub}>Couldn’t reach Peek. Try again.</Text>}
      </View>
      <Button title={busy ? 'One sec…' : 'Continue'} onPress={submit} style={!draft.trim() && styles.off} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Gutter, justifyContent: 'space-between' },
  body: { gap: 6 },
  input: {
    height: 50,
    marginTop: 24,
    marginBottom: 6,
    borderRadius: 25,
    backgroundColor: Colors.surface,
    paddingHorizontal: 18,
    fontFamily: Font,
    color: Colors.text,
    fontSize: 17,
    letterSpacing: -0.2,
  },
  off: { opacity: 0.4 },
});

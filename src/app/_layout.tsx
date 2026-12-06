import { Image } from 'expo-image';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors } from '@/constants/theme';
import { usePolling } from '@/lib/hooks';
import { usePeek } from '@/store/peek';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: Colors.bg, card: Colors.bg, text: Colors.text, border: Colors.line },
};

/** How often the chats list checks for new messages. The open chat checks more often. */
const FRIENDS_EVERY_MS = 15_000;

export default function RootLayout() {
  const hydrated = usePeek((s) => s.hydrated);
  const named = usePeek((s) => !!s.name);
  const characters = usePeek((s) => s.characters);
  const loadCharacters = usePeek((s) => s.loadCharacters);
  const syncFriends = usePeek((s) => s.syncFriends);

  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync();
  }, [hydrated]);

  useEffect(() => {
    void loadCharacters();
  }, [loadCharacters]);

  // Warm the image cache so faces are already there when a screen opens.
  useEffect(() => {
    if (characters.length) Image.prefetch(characters.flatMap((c) => [c.avatar, c.photo]).filter(Boolean));
  }, [characters]);

  usePolling(syncFriends, FRIENDS_EVERY_MS, hydrated && named);

  // Hold the splash screen until we know whether you've told us your name.
  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.bg }}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg } }}>
          <Stack.Protected guard={named}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="chat/[id]" options={{ fullScreenGestureEnabled: true }} />
            <Stack.Screen name="persona/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="story/[id]"
              options={{ presentation: 'transparentModal', animation: 'fade', animationDuration: 120, contentStyle: { backgroundColor: 'transparent' } }}
            />
            <Stack.Screen
              name="chat-options/[id]"
              options={{
                presentation: 'formSheet',
                sheetAllowedDetents: [0.42],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Colors.surface },
              }}
            />
            <Stack.Screen name="media/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          </Stack.Protected>
          <Stack.Protected guard={!named}>
            <Stack.Screen name="welcome" />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

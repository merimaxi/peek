import { Image } from 'expo-image';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors } from '@/constants/theme';
import { avatarUri, coverUri, PERSONAS } from '@/data/personas';
import { usePeek } from '@/store/peek';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: Colors.bg, card: Colors.bg, text: Colors.text, border: Colors.line },
};

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
    // Clear out anything that was due to disappear while the app was closed.
    const sweep = () => usePeek.getState().sweep();
    if (usePeek.persist.hasHydrated()) sweep();
    else usePeek.persist.onFinishHydration(sweep);
    // Warm the image cache so faces are already there when a screen opens.
    Image.prefetch([...PERSONAS.map(avatarUri), ...PERSONAS.map(coverUri)]);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.bg }}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="chat/[id]" options={{ fullScreenGestureEnabled: true }} />
          <Stack.Screen name="persona/[id]" options={{ presentation: 'modal' }} />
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
          <Stack.Screen
            name="story/[id]"
            options={{ presentation: 'transparentModal', animation: 'fade', animationDuration: 120, contentStyle: { backgroundColor: 'transparent' } }}
          />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

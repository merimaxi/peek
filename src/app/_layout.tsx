import { Image } from 'expo-image';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors } from '@/constants/theme';
import { avatarUri, coverUri, heroUri, PERSONAS } from '@/data/personas';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: Colors.bg, card: Colors.bg, text: Colors.text, border: Colors.line },
};

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
    // Warm the image cache so faces are already there when a screen opens.
    Image.prefetch([...PERSONAS.map(avatarUri), ...PERSONAS.map(coverUri), ...PERSONAS.map(heroUri)]);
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
            name="story/[id]"
            options={{ presentation: 'transparentModal', animation: 'fade', animationDuration: 120, contentStyle: { backgroundColor: 'transparent' } }}
          />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

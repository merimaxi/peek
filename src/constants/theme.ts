import '@/global.css';

import { Platform, StyleSheet } from 'react-native';

/**
 * Peek design tokens. The model is TikTok's dark UI: as little as possible.
 *
 *  - Black page, white type, gray for everything secondary. No cards, no borders, no separators.
 *  - One accent (mint), used for the primary button, your own chat bubbles and "new" dots. Nothing else.
 *  - Buttons are small-radius rectangles. Icons are plain, with no circle behind them.
 *  - System type. Bold only for names, numbers and titles.
 *  - No emoji in the interface.
 */
export const Colors = {
  bg: '#000000',
  /** Fields and secondary buttons. */
  fill: '#1C1C1C',
  /** Incoming chat bubbles, and controls that need to read on `fill`. */
  fillHi: '#262626',
  /** Row highlight while pressed. */
  pressed: 'rgba(255,255,255,0.06)',
  line: 'rgba(255,255,255,0.12)',
  text: '#FFFFFF',
  text2: 'rgba(255,255,255,0.55)',
  text3: 'rgba(255,255,255,0.34)',
  accent: '#6FF0C2',
  onAccent: '#000000',
  /** Translucent black behind controls and captions that sit on photos. */
  scrim: 'rgba(0,0,0,0.42)',
} as const;

/** The platform face: San Francisco on iOS, Roboto on Android. */
export const Font = Platform.select({
  web: "system-ui, -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif",
  default: undefined,
});

const base = { fontFamily: Font, color: Colors.text } as const;

export const Type = StyleSheet.create({
  /** Centered title in a nav bar. */
  nav: { ...base, fontSize: 17, fontWeight: '600', letterSpacing: -0.3 },
  /** Large left-aligned screen title, and names on profiles. */
  h1: { ...base, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  /** Small gray label above a list. */
  section: { ...base, fontSize: 14, fontWeight: '600', letterSpacing: -0.1, color: Colors.text2 },
  /** Names in rows and headers. */
  name: { ...base, fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
  body: { ...base, fontSize: 16, fontWeight: '400', lineHeight: 21, letterSpacing: -0.2 },
  sub: { ...base, fontSize: 14, fontWeight: '400', letterSpacing: -0.1, color: Colors.text2 },
  button: { ...base, fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  tab: { ...base, fontSize: 10, fontWeight: '500' },
});

export const hairline = StyleSheet.hairlineWidth;
/** Standard horizontal page inset. */
export const Gutter = 16;
/** Nav bar height, excluding the status bar inset. */
export const NavHeight = 48;

/** Removes the browser focus ring from text inputs on web; no-op on native. */
export const inputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

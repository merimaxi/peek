import '@/global.css';

import { Platform, StyleSheet } from 'react-native';

/**
 * Peek design tokens, taken from Snapchat's and TikTok's real dark UI (see README, "Design").
 *
 *  - A near-black page with one step of lift: content groups sit in rounded cards.
 *  - Media screens (feed, stories) are true black; photos are the only decoration.
 *  - One brand color (accent), spent on the primary action and on "new" state.
 *  - One semantic color (chat) for incoming-message state.
 *  - Controls are fully rounded: pill buttons, pill fields, circle icon buttons.
 *  - System type at medium and semibold weights. Section headers are title case, not caps.
 */
export const Colors = {
  /** Page background. */
  bg: '#111111',
  /** Media screens: feed and stories. */
  black: '#000000',
  /** Grouped content: list cards, info cards. */
  card: '#1C1C1C',
  /** Controls on the page: circle buttons, search field, chips. */
  fill: '#1F1F1F',
  /** Controls on a card, and secondary buttons. */
  fillHi: '#2C2C2C',
  /** Row highlight while pressed. */
  pressed: 'rgba(255,255,255,0.05)',
  line: 'rgba(255,255,255,0.09)',
  text: '#FFFFFF',
  text2: 'rgba(255,255,255,0.6)',
  text3: 'rgba(255,255,255,0.38)',
  accent: '#C8FF2D',
  onAccent: '#000000',
  chat: '#2D9CFF',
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
  /** Centered screen title in a nav bar. */
  nav: { ...base, fontSize: 19, fontWeight: '600', letterSpacing: -0.3 },
  h1: { ...base, fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  /** Title-case header above a card. */
  section: { ...base, fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  /** Names in rows and headers. */
  name: { ...base, fontSize: 16.5, fontWeight: '600', letterSpacing: -0.3 },
  body: { ...base, fontSize: 16, fontWeight: '400', lineHeight: 22, letterSpacing: -0.2 },
  sub: { ...base, fontSize: 13.5, fontWeight: '400', letterSpacing: -0.1, color: Colors.text2 },
  /** Small caps: chat sender labels only. */
  label: { ...base, fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: Colors.text3 },
  button: { ...base, fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  tab: { ...base, fontSize: 10, fontWeight: '500' },
});

export const hairline = StyleSheet.hairlineWidth;
/** Standard horizontal page inset. */
export const Gutter = 16;
/** Nav bar height, excluding the status bar inset. */
export const NavHeight = 52;
/** Corner radius of cards. */
export const CardRadius = 14;

/** Removes the browser focus ring from text inputs on web; no-op on native. */
export const inputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

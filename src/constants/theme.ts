import '@/global.css';

import { Platform, StyleSheet } from 'react-native';

/**
 * Peek design tokens. The model is the ChatGPT app: almost nothing on screen, and what is there is calm.
 *
 *  - Black page, white type, one gray for everything secondary. No cards, borders or separators.
 *  - Controls float: round glass buttons, a glass tab bar, a glass composer. Content scrolls under them.
 *  - Everything round is fully round (pills and circles). Photos get a 20pt corner.
 *  - Their messages are plain text on the page. Yours sit in a quiet tinted bubble.
 *  - One accent (mint), kept for things that are new or that send: unread dots, story rings, the send button.
 *  - System type, large and regular. Bold is for names and titles only.
 *  - No emoji in the interface.
 */
export const Colors = {
  bg: '#000000',
  /** Floating controls, fields, sheets. */
  surface: '#1C1C1E',
  /** A selected or secondary thing sitting on `surface`. */
  surfaceHi: '#2C2C2E',
  /** Row highlight while pressed. */
  pressed: 'rgba(255,255,255,0.06)',
  line: 'rgba(255,255,255,0.10)',
  text: '#FFFFFF',
  text2: 'rgba(235,235,245,0.62)',
  text3: 'rgba(235,235,245,0.34)',
  accent: '#6FF0C2',
  onAccent: '#00140D',
  /** Your own chat bubble: the accent, turned almost all the way down. */
  bubble: '#12302A',
  bubbleText: '#E3FCF3',
  /** Translucent black behind text that sits on photos. */
  scrim: 'rgba(0,0,0,0.42)',
} as const;

/** The platform face: San Francisco on iOS, Roboto on Android. */
export const Font = Platform.select({
  web: "system-ui, -apple-system, 'SF Pro Text', 'Helvetica Neue', sans-serif",
  default: undefined,
});

const base = { fontFamily: Font, color: Colors.text } as const;

export const Type = StyleSheet.create({
  /** The title of a tab: Chats, You. */
  large: { ...base, fontSize: 32, fontWeight: '700', letterSpacing: -0.9 },
  /** A person's name on their profile or feed page. */
  title: { ...base, fontSize: 26, fontWeight: '700', letterSpacing: -0.6 },
  /** Centered title in a header. */
  nav: { ...base, fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  /** Names in rows. */
  name: { ...base, fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  /** Messages and anything meant to be read. */
  body: { ...base, fontSize: 17, fontWeight: '400', lineHeight: 24, letterSpacing: -0.35 },
  /** Secondary lines: previews, roles. */
  sub: { ...base, fontSize: 15, fontWeight: '400', letterSpacing: -0.2, color: Colors.text2 },
  /** Small print: times, section labels, notes. */
  caption: { ...base, fontSize: 13, fontWeight: '400', letterSpacing: -0.1, color: Colors.text2 },
  button: { ...base, fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
});

export const hairline = StyleSheet.hairlineWidth;
/** Standard horizontal page inset. */
export const Gutter = 20;
/** Header height, excluding the status bar inset. */
export const NavHeight = 52;
/** Room a scrolling tab screen leaves at the bottom for the floating tab bar (add the safe-area inset). */
export const TabBarSpace = 88;
/** Corner radius for photos and tiles. */
export const PhotoRadius = 20;

/** Soft shadow under text that sits on a photo. */
export const onPhoto = { textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } } as const;

/** Removes the browser focus ring from text inputs on web; no-op on native. */
export const inputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

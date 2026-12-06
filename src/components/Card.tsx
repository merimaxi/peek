import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CardRadius, Colors, Gutter, hairline, Type } from '@/constants/theme';

/** A rounded group of rows or content, one step lighter than the page. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Title-case header above a card, with an optional note on the right. */
export function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.title}>
      <Text style={Type.section}>{title}</Text>
      {note && <Text style={Type.sub}>{note}</Text>}
    </View>
  );
}

/** Hairline between rows inside a card. `inset` is where the row's text starts. */
export function CardRule({ inset = 0 }: { inset?: number }) {
  return <View style={[styles.rule, { marginLeft: inset }]} />;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: Gutter, borderRadius: CardRadius, backgroundColor: Colors.card, overflow: 'hidden' },
  title: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Gutter + 2,
    paddingTop: 26,
    paddingBottom: 10,
  },
  rule: { height: hairline, backgroundColor: Colors.line },
});

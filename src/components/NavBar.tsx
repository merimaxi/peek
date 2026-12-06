import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Gutter, NavHeight, Type } from '@/constants/theme';

/** Flat nav bar: actions left and right, title optically centered regardless of their widths. */
export function NavBar({ title, left, right }: { title?: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.bar}>
      {title && (
        <View style={styles.titleWrap} pointerEvents="none">
          <Text style={Type.nav} numberOfLines={1}>
            {title}
          </Text>
        </View>
      )}
      <View style={styles.side}>{left}</View>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: NavHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Gutter - 4,
  },
  titleWrap: { position: 'absolute', left: 104, right: 104, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

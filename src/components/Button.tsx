import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Colors, Type } from '@/constants/theme';

import { Tap } from './Tap';

type Props = {
  title: string;
  onPress?: () => void;
  /** primary = accent fill, secondary = gray fill. */
  variant?: 'primary' | 'secondary';
  /** small = inline action in a row (Add), block = full-height action. */
  size?: 'small' | 'block';
  /** Set to 'none' when the action fires its own haptic (adding a friend). */
  haptics?: 'tap' | 'none';
  style?: StyleProp<ViewStyle>;
};

/** A small-radius rectangle with a label. No icons, no pills. */
export function Button({ title, onPress, variant = 'primary', size = 'block', haptics = 'tap', style }: Props) {
  return (
    <Tap
      haptics={haptics}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.base, styles[size], styles[variant], style]}>
      <Text style={[Type.button, size === 'small' && { fontSize: 14 }, { color: variant === 'primary' ? Colors.onAccent : Colors.text }]}>
        {title}
      </Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  block: { height: 44, borderRadius: 8, paddingHorizontal: 20 },
  small: { height: 32, minWidth: 84, borderRadius: 6, paddingHorizontal: 14 },
  primary: { backgroundColor: Colors.accent },
  secondary: { backgroundColor: Colors.fillHi },
});

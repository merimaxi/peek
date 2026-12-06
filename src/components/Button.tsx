import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Colors, Type } from '@/constants/theme';

import { Tap } from './Tap';

type Props = {
  title: string;
  onPress?: () => void;
  /** primary = white, for the one thing to do. secondary = dark gray. */
  variant?: 'primary' | 'secondary';
  /** small = inline action in a row (Add), block = full-height action. */
  size?: 'small' | 'block';
  /** Set to 'none' when the action fires its own haptic (adding a friend). */
  haptics?: 'tap' | 'none';
  style?: StyleProp<ViewStyle>;
};

/** A pill with a label. */
export function Button({ title, onPress, variant = 'primary', size = 'block', haptics = 'tap', style }: Props) {
  return (
    <Tap
      haptics={haptics}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.base, styles[size], styles[variant], style]}>
      <Text style={[Type.button, size === 'small' && { fontSize: 15 }, { color: variant === 'primary' ? '#000000' : Colors.text }]}>
        {title}
      </Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  block: { height: 50, borderRadius: 25, paddingHorizontal: 24 },
  small: { height: 34, minWidth: 72, borderRadius: 17, paddingHorizontal: 16 },
  primary: { backgroundColor: Colors.text },
  secondary: { backgroundColor: Colors.surface },
});

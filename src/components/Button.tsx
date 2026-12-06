import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Colors, Type } from '@/constants/theme';

import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

type Props = {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  /** primary = brand fill, secondary = gray fill, light = white fill (for use over photos). */
  variant?: 'primary' | 'secondary' | 'light';
  /** pill = compact inline action (Add), block = full-height action. Both are fully rounded. */
  size?: 'pill' | 'block';
  /** Set to 'none' when the action fires its own haptic (adding a friend). */
  haptics?: 'tap' | 'none';
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, icon, variant = 'primary', size = 'block', haptics = 'tap', style }: Props) {
  const fg = variant === 'secondary' ? Colors.text : Colors.onAccent;
  return (
    <Tap
      haptics={haptics}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.base, styles[size], styles[variant], style]}>
      {icon && <Icon name={icon} size={size === 'pill' ? 15 : 17} color={fg} />}
      <Text style={[Type.button, size === 'pill' && styles.pillText, { color: fg }]}>{title}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  block: { height: 44, borderRadius: 22, paddingHorizontal: 20 },
  pill: { height: 34, borderRadius: 17, paddingHorizontal: 14, gap: 5 },
  pillText: { fontSize: 14.5 },
  primary: { backgroundColor: Colors.accent },
  secondary: { backgroundColor: Colors.fillHi },
  light: { backgroundColor: Colors.text },
});

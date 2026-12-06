import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

/**
 * Round icon button.
 *  fill   = gray circle, the default in nav bars
 *  accent = brand circle, for the one primary action in a nav bar
 *  scrim  = translucent black, for use over photos
 *  bare   = no circle
 */
export function CircleButton({
  icon,
  label,
  onPress,
  size = 40,
  tone = 'fill',
  bare = false,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  size?: number;
  tone?: 'fill' | 'accent' | 'scrim';
  bare?: boolean;
}) {
  return (
    <Tap
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.btn, { width: size, height: size, borderRadius: size / 2 }, !bare && styles[tone]]}>
      <Icon name={icon} size={bare ? 24 : Math.round(size * 0.5)} color={!bare && tone === 'accent' ? Colors.onAccent : Colors.text} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  fill: { backgroundColor: Colors.fill },
  accent: { backgroundColor: Colors.accent },
  scrim: { backgroundColor: Colors.scrim },
});

import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

/** A plain icon you can tap. `scrim` puts a translucent circle behind it, for use over photos. */
export function CircleButton({
  icon,
  label,
  onPress,
  size = 40,
  scrim = false,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  size?: number;
  scrim?: boolean;
}) {
  return (
    <Tap
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.btn, { width: size, height: size, borderRadius: size / 2 }, scrim && styles.scrim]}>
      <Icon name={icon} size={scrim ? Math.round(size * 0.5) : 24} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  scrim: { backgroundColor: Colors.scrim },
});

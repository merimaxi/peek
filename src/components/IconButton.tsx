import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Glass, LIQUID } from './Glass';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

type Props = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** glass = a floating round button. plain = just the icon, for use inside a glass group or a field. */
  variant?: 'glass' | 'plain';
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
};

/** A round icon button. The default is a 44pt glass circle. */
export function IconButton({ icon, label, onPress, variant = 'glass', size = 44, color, style }: Props) {
  const glyph = <Icon name={icon} size={Math.round(size * 0.46)} color={color} />;
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Tap
      onPress={onPress}
      hitSlop={6}
      // Liquid Glass reacts to touch by itself; dimming it would fight the material.
      feedback={variant === 'glass' && LIQUID ? 'none' : 'dim'}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={style}>
      {variant === 'glass' ? (
        <Glass interactive style={[styles.center, shape]}>
          {glyph}
        </Glass>
      ) : (
        <View style={[styles.center, shape]}>{glyph}</View>
      )}
    </Tap>
  );
}

/** Two or more plain icon buttons sharing one glass capsule. */
export function IconGroup({ children }: { children: React.ReactNode }) {
  return <Glass style={styles.group}>{children}</Glass>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  group: { height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3 },
});

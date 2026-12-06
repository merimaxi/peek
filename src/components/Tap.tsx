import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Colors } from '@/constants/theme';
import { haptic } from '@/lib/haptics';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 'dim' fades the content (buttons, icons); 'row' tints the background (list rows). */
  feedback?: 'dim' | 'row' | 'none';
  /** Which haptic fires on press. Defaults to a tap for buttons and a selection tick for rows. */
  haptics?: 'tap' | 'select' | 'none';
};

/**
 * Every tappable thing in Peek. Visual feedback lands on touch-down with no delay,
 * and every press is confirmed with a haptic.
 */
export function Tap({ children, style, feedback = 'dim', haptics, onPress, ...rest }: Props) {
  const kind = haptics ?? (feedback === 'dim' ? 'tap' : 'select');
  return (
    <Pressable
      // Buttons react the instant they are touched; rows keep the default so scrolling does not flash them.
      unstable_pressDelay={feedback === 'row' ? undefined : 0}
      {...rest}
      onPress={(e) => {
        if (kind !== 'none') haptic[kind]();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        style,
        pressed && feedback === 'dim' && { opacity: 0.45 },
        pressed && feedback === 'row' && { backgroundColor: Colors.pressed },
      ]}>
      {children}
    </Pressable>
  );
}

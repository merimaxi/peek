import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (fn: () => Promise<void>) => {
  if (Platform.OS !== 'web') void fn();
};

/** Peek's haptic vocabulary. One place, so the app feels consistent in the hand. */
export const haptic = {
  /** Any button or icon press. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Moving between things: tabs, rows, chips, story steps. */
  select: () => run(() => Haptics.selectionAsync()),
  /** Sending a message. */
  send: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A reply landing. */
  receive: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  /** Something good happened: friend added. */
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Grabbing or releasing a draggable surface. */
  grab: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
};

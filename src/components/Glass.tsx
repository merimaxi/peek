import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { Colors, hairline } from '@/constants/theme';

/** Real Liquid Glass where the system has it (iOS 26 and later). */
export const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();

/**
 * The material every floating control is made of. Liquid Glass on current iOS;
 * a flat dark surface with a hairline edge everywhere else.
 */
export function Glass({ style, children, interactive = false, ...rest }: ViewProps & { interactive?: boolean }) {
  if (LIQUID) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" isInteractive={interactive} style={style} {...rest}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.solid, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  solid: { backgroundColor: Colors.surface, borderWidth: hairline, borderColor: Colors.line },
});

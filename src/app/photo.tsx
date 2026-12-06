import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleButton } from '@/components/CircleButton';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, Type } from '@/constants/theme';
import { goBack } from '@/lib/nav';

/** A snap from a chat, full screen. Tap anywhere to close. */
export default function PhotoScreen() {
  const { uri, caption, from } = useLocalSearchParams<{ uri: string; caption?: string; from?: string }>();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <Tap feedback="none" haptics="none" style={StyleSheet.absoluteFill} onPress={goBack} accessibilityLabel="Close photo">
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" transition={120} />
      </Tap>
      <LinearGradient colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']} style={styles.scrimTop} pointerEvents="none" />

      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        {!!from && <Text style={[Type.name, styles.shadow]}>{from}</Text>}
        <View style={{ flex: 1 }} pointerEvents="none" />
        <CircleButton icon="close" label="Close" onPress={goBack} />
      </View>

      {!!caption && (
        <View style={[styles.captionWrap, { bottom: insets.bottom + 72 }]} pointerEvents="none">
          <Text style={[Type.body, styles.captionText]}>{caption}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  scrimTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: Gutter, paddingRight: 8 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  captionWrap: { position: 'absolute', left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.58)', paddingVertical: 10, paddingHorizontal: Gutter + 4 },
  captionText: { textAlign: 'center', fontSize: 17, lineHeight: 23 },
});

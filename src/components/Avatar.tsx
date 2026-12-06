import { Image } from 'expo-image';
import { View } from 'react-native';

import { Colors } from '@/constants/theme';

/** Circular photo (a character's face crop). `ring` draws a story ring: mint when unseen, gray once seen. */
export function Avatar({ uri, size = 56, ring = 'none' }: { uri: string; size?: number; ring?: 'none' | 'new' | 'seen' }) {
  const photo = (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: Colors.surface }}
      contentFit="cover"
      transition={120}
    />
  );
  if (ring === 'none') return photo;

  const stroke = 2;
  const gap = 3;
  const outer = size + (stroke + gap) * 2;
  return (
    <View
      style={{
        width: outer,
        height: outer,
        borderRadius: outer / 2,
        borderWidth: stroke,
        borderColor: ring === 'new' ? Colors.accent : Colors.line,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {photo}
    </View>
  );
}

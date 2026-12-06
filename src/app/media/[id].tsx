import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { Gutter, onPhoto, Type } from '@/constants/theme';
import { goBack } from '@/lib/nav';
import { usePeek, type Media } from '@/store/peek';

/** A photo or video from a chat, full screen. `m` is the message's id, or its outbox key while it's still sending. */
export default function MediaScreen() {
  const { id, m } = useLocalSearchParams<{ id: string; m: string }>();
  const insets = useSafeAreaInsets();
  const message = usePeek((s) => {
    const sent = s.threads[id]?.find((x) => String(x.id) === m);
    if (sent) {
      const media: Media | undefined = s.sentMedia[sent.id] ?? (sent.image ? { kind: 'photo', uri: sent.image, aspect: 0 } : undefined);
      return { text: sent.text, media };
    }
    const out = s.outbox[id]?.find((o) => o.key === m);
    return out && { text: out.text ?? null, media: out.media };
  });
  const media = message?.media;

  return (
    <View style={styles.screen}>
      {media?.kind === 'photo' && <Image source={{ uri: media.uri }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />}
      {media?.kind === 'video' && <Player uri={media.uri} />}
      {!!message?.text && (
        <Text style={[Type.body, onPhoto, styles.caption, { bottom: insets.bottom + 28 }]} pointerEvents="none">
          {message.text}
        </Text>
      )}
      <IconButton icon="close" label="Close" onPress={goBack} style={[styles.close, { top: insets.top + 4 }]} />
    </View>
  );
}

function Player({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  close: { position: 'absolute', left: 16 },
  caption: { position: 'absolute', left: Gutter, right: Gutter, textAlign: 'center' },
});

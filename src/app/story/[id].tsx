import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Tap } from '@/components/Tap';
import { Colors, Font, Gutter, inputReset, onPhoto, Type } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import { atOf, isSnapSeen, storyOf, timeAgo, useCharacter, usePeek } from '@/store/peek';

const DURATION = 5000;
/** Drag distance or fling speed past which letting go dismisses the story. */
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 900;

/** A friend's story: the snaps they sent you in the last day, starting at the first you haven't seen. */
export default function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const character = useCharacter(id);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const markSnapSeen = usePeek((s) => s.markSnapSeen);
  const send = usePeek((s) => s.send);
  const thread = usePeek((s) => s.threads[id]);

  // Fixed for this viewing, so snaps arriving meanwhile don't shift what's on screen.
  const [stories] = useState(() => storyOf(thread));
  const [index, setIndex] = useState(() => {
    const { seenSnaps, lastSeen } = usePeek.getState();
    return Math.max(0, stories.findIndex((m) => !isSnapSeen(m, seenSnaps, lastSeen[id])));
  });
  const [reply, setReply] = useState('');
  const [paused, setPaused] = useState(false);
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);

  const close = goBack;
  const next = useCallback(() => {
    if (index < stories.length - 1) setIndex(index + 1);
    else close();
  }, [index, stories.length, close]);
  const onTap = useCallback(
    (x: number) => {
      haptic.select();
      if (x < width / 3) setIndex((i) => Math.max(0, i - 1));
      else next();
    },
    [width, next],
  );

  const story = stories[index];

  // Restart the bar whenever the story changes.
  useEffect(() => {
    progress.set(0);
  }, [index, progress]);

  useEffect(() => {
    if (!story) return;
    markSnapSeen(story.id);
    if (paused) {
      cancelAnimation(progress);
      return;
    }
    progress.set(
      withTiming(1, { duration: DURATION * (1 - progress.get()), easing: Easing.linear }, (done) => {
        if (done) runOnJS(next)();
      }),
    );
    return () => cancelAnimation(progress);
  }, [story, paused, next, progress, markSnapSeen]);

  // Drag down to dismiss: the story follows the finger, shrinks, and the app shows through behind it.
  const pan = Gesture.Pan()
    .activeOffsetY(12)
    .failOffsetX([-28, 28])
    .onStart(() => {
      runOnJS(setPaused)(true);
      runOnJS(haptic.grab)();
    })
    .onUpdate((e) => {
      drag.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        runOnJS(haptic.tap)();
        drag.value = withTiming(height, { duration: 160, easing: Easing.in(Easing.quad) }, (done) => {
          if (done) runOnJS(close)();
        });
      } else {
        drag.value = withTiming(0, { duration: 140 });
        runOnJS(setPaused)(false);
      }
    });
  // Hold to pause.
  const hold = Gesture.LongPress()
    .minDuration(180)
    .maxDistance(24)
    .onStart(() => {
      runOnJS(setPaused)(true);
    })
    .onEnd(() => {
      runOnJS(setPaused)(false);
    });
  // Tap the left third to go back, anywhere else to advance.
  const tap = Gesture.Tap()
    .maxDuration(240)
    .onEnd((e, success) => {
      if (success) runOnJS(onTap)(e.x);
    });
  const gestures = Gesture.Race(pan, Gesture.Exclusive(hold, tap));

  const cardStyle = useAnimatedStyle(() => {
    const p = Math.min(drag.value / height, 1);
    return {
      transform: [{ translateY: drag.value }, { scale: 1 - p * 0.3 }],
      borderRadius: drag.value > 0 ? 28 : 0,
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min((drag.value / height) * 2.2, 1) }));

  if (!character || !story) {
    return (
      <View style={[styles.card, styles.missing]}>
        <IconButton icon="close" label="Close" onPress={close} />
      </View>
    );
  }

  const sendReply = () => {
    const text = reply.trim();
    if (!text) return;
    send(character.slug, { text });
    router.replace({ pathname: '/chat/[id]', params: { id: character.slug } });
  };

  return (
    <View style={styles.root}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      <Animated.View style={[styles.card, cardStyle]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Image source={{ uri: story.image }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']} style={styles.scrimTop} />
          <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']} style={styles.scrimBottom} />

          <GestureDetector gesture={gestures}>
            <View style={styles.touch} />
          </GestureDetector>

          <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
            <View style={styles.bars} pointerEvents="none">
              {stories.map((s, i) => (
                <View key={s.id} style={styles.bar}>
                  {i < index && <View style={[styles.barFill, { width: '100%' }]} />}
                  {i === index && <ProgressFill progress={progress} />}
                </View>
              ))}
            </View>
            <View style={styles.who} pointerEvents="box-none">
              <Avatar uri={character.avatar} size={34} />
              <Text style={[Type.name, { fontSize: 16 }, onPhoto]}>{character.first}</Text>
              <Text style={[Type.sub, onPhoto, { color: 'rgba(255,255,255,0.78)' }]}>{timeAgo(atOf(story))}</Text>
              <View style={{ flex: 1 }} pointerEvents="none" />
              <IconButton icon="close" label="Close story" size={36} onPress={close} />
            </View>
          </View>

          {/* The caption sits low and large, straight on the photo. */}
          <View style={styles.captionWrap} pointerEvents="none">
            {!!story.text && <Text style={[Type.title, onPhoto, styles.captionText]}>{story.text}</Text>}
          </View>

          <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <Glass style={styles.reply}>
              <TextInput
                value={reply}
                onChangeText={setReply}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                placeholder={`Reply to ${character.first}`}
                placeholderTextColor="rgba(255,255,255,0.6)"
                style={[styles.replyInput, inputReset]}
                returnKeyType="send"
                keyboardAppearance="dark"
                onSubmitEditing={sendReply}
              />
              {!!reply.trim() && (
                <Tap haptics="none" onPress={sendReply} style={styles.send} accessibilityRole="button" accessibilityLabel="Send reply">
                  <Icon name="send" size={18} color={Colors.onAccent} />
                </Tap>
              )}
            </Glass>
          </View>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

function ProgressFill({ progress }: { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  return <Animated.View style={[styles.barFill, style]} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { backgroundColor: Colors.bg },
  card: { flex: 1, backgroundColor: Colors.bg, overflow: 'hidden' },
  missing: { alignItems: 'center', justifyContent: 'center' },
  scrimTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 170 },
  scrimBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 190 },
  touch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  top: { paddingHorizontal: 12, gap: 12 },
  bars: { flexDirection: 'row', gap: 3 },
  bar: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: Colors.text },
  who: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 2 },
  captionWrap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: Gutter, paddingBottom: 20 },
  captionText: { fontSize: 24, lineHeight: 30 },
  bottom: { paddingHorizontal: 12 },
  reply: { height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 6 },
  replyInput: { flex: 1, height: '100%', fontFamily: Font, color: Colors.text, fontSize: 17, letterSpacing: -0.35 },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
});

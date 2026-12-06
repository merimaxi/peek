import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { unreadCount, usePeek } from '@/store/peek';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

const TABS: Record<string, { icon: IconName; off: IconName; label: string }> = {
  index: { icon: 'chats', off: 'chatsLine', label: 'Chats' },
  discover: { icon: 'discover', off: 'discoverLine', label: 'Discover' },
  me: { icon: 'me', off: 'meLine', label: 'You' },
};

/** A small glass capsule floating over the content: three icons, no labels. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = usePeek((s) => s.friends.some((slug) => unreadCount(s.threads[slug], s.lastSeen[slug]) > 0));

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 14) }]} pointerEvents="box-none">
      {/* Content fades out behind the bar instead of being cut off by it. */}
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.92)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Glass style={styles.bar}>
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === i;
          return (
            <Tap
              key={route.key}
              feedback="none"
              haptics="select"
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              style={[styles.item, focused && styles.itemOn]}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}>
              <View>
                <Icon name={focused ? tab.icon : tab.off} size={24} color={focused ? Colors.text : Colors.text2} />
                {route.name === 'index' && unread && <View style={styles.dot} />}
              </View>
            </Tap>
          );
        })}
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 28 },
  bar: { flexDirection: 'row', height: 58, borderRadius: 29, padding: 5, gap: 2 },
  item: { width: 72, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  itemOn: { backgroundColor: 'rgba(255,255,255,0.10)' },
  dot: { position: 'absolute', top: -2, right: -6, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.accent },
});

import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, hairline, Type } from '@/constants/theme';
import { unreadCount, usePeek } from '@/store/peek';

import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

const TABS: Record<string, { icon: IconName; off: IconName; label: string }> = {
  index: { icon: 'chats', off: 'chatsLine', label: 'Chats' },
  discover: { icon: 'discover', off: 'discoverLine', label: 'Discover' },
  me: { icon: 'me', off: 'meLine', label: 'Me' },
};

/** Flat, full-width tab bar: outline icon and tiny label, filled and white when active. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = usePeek((s) => s.friends.reduce((n, slug) => n + unreadCount(s.threads[slug], s.lastSeen[slug]), 0));

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const color = focused ? Colors.text : Colors.text2;
        return (
          <Tap
            key={route.key}
            feedback="none"
            haptics="select"
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            style={styles.item}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}>
            <View>
              <Icon name={focused ? tab.icon : tab.off} size={25} color={color} />
              {route.name === 'index' && unread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread}</Text>
                </View>
              )}
            </View>
            <Text style={[Type.tab, { color }]}>{tab.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: Colors.bg, borderTopWidth: hairline, borderTopColor: Colors.line },
  item: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -11,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { ...Type.tab, fontSize: 10, fontWeight: '700', color: Colors.onAccent, lineHeight: 12 },
});

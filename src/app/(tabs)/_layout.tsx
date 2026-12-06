import { Tabs } from 'expo-router/tabs';

import { TabBar } from '@/components/TabBar';
import { Colors } from '@/constants/theme';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, lazy: false, sceneStyle: { backgroundColor: Colors.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

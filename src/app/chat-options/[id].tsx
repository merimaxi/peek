import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Tap } from '@/components/Tap';
import { Colors, Gutter, Type } from '@/constants/theme';
import { getPersona } from '@/data/personas';
import { goBack } from '@/lib/nav';
import { usePeek, type Expiry } from '@/store/peek';

const OPTIONS: { value: Expiry; label: string }[] = [
  { value: 'view', label: 'After viewing' },
  { value: 'day', label: '24 hours after viewing' },
  { value: 'keep', label: 'Never' },
];

/** A sheet over the chat: when this conversation's messages disappear. */
export default function ChatOptions() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const expiry = usePeek((s) => s.expiry[id] ?? 'view');
  const setExpiry = usePeek((s) => s.setExpiry);
  const name = getPersona(id)?.name ?? 'this friend';

  return (
    <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <Text style={[Type.nav, { paddingHorizontal: Gutter }]}>Delete chats</Text>
      <Text style={[Type.sub, styles.note]}>When chats with {name} disappear. Hold any message to keep it.</Text>
      {OPTIONS.map((o) => (
        <Tap
          key={o.value}
          feedback="row"
          style={styles.row}
          accessibilityRole="radio"
          accessibilityState={{ selected: o.value === expiry }}
          onPress={() => {
            setExpiry(id, o.value);
            goBack();
          }}>
          <Text style={[Type.body, { flex: 1 }]}>{o.label}</Text>
          {o.value === expiry && <Icon name="check" size={17} color={Colors.accent} />}
        </Tap>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: Colors.surface, paddingTop: 30 },
  note: { paddingHorizontal: Gutter, paddingTop: 6, paddingBottom: 12 },
  row: { height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: Gutter },
});

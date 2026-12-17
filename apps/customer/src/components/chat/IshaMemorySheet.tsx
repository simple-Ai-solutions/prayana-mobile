// "What Isha remembers": the starting city and group size she preselects,
// each with Forget. Kept on this phone only.
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsha } from './ishaTheme';
import { useIshaMemory, type IshaPrefs } from './ishaMemory';

export default function IshaMemorySheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const t = useIsha();
  const insets = useSafeAreaInsets();
  const prefs = useIshaMemory((s) => s.prefs);
  const forget = useIshaMemory((s) => s.forget);

  const rows: {
    key: keyof IshaPrefs;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    value: string;
  }[] = [];
  if (prefs.homeCity)
    rows.push({
      key: 'homeCity',
      icon: 'home-outline',
      label: 'Usually starting from',
      value: prefs.homeCity,
    });
  if (prefs.travellers)
    rows.push({
      key: 'travellers',
      icon: 'people-outline',
      label: 'Usually travelling',
      value: prefs.travellers === 1 ? '1 person' : `${prefs.travellers} people`,
    });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]}
        onPress={onClose}
        accessibilityLabel="Close"
      />
      <View
        style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: 20 + insets.bottom }]}
      >
        <View style={[styles.grip, { backgroundColor: t.borderStrong }]} />
        <Text style={[styles.title, { color: t.text }]}>What Isha remembers</Text>
        <Text style={[styles.sub, { color: t.muted }]}>
          {rows.length
            ? 'Isha picks these for you when she asks, so you don’t have to say them again. Kept on this phone only.'
            : 'Nothing yet. When you pick your starting city or how many of you are going, Isha remembers it here for next time.'}
        </Text>

        {rows.map((r) => (
          <View key={r.key} style={[styles.row, { borderColor: t.border }]}>
            <Ionicons name={r.icon} size={20} color={t.body} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: t.muted }]}>{r.label}</Text>
              <Text style={[styles.value, { color: t.text }]}>{r.value}</Text>
            </View>
            <Pressable
              onPress={() => forget(r.key)}
              accessibilityRole="button"
              accessibilityLabel={`Forget ${r.label.toLowerCase()}`}
              style={({ pressed }) => [
                styles.forget,
                { borderColor: t.borderStrong },
                pressed && { backgroundColor: t.sunken },
              ]}
            >
              <Text style={[styles.forgetText, { color: t.body }]}>Forget</Text>
            </Pressable>
          </View>
        ))}

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.done,
            { backgroundColor: t.ink },
            pressed && { opacity: 0.86 },
          ]}
        >
          <Text style={[styles.doneText, { color: t.onInk }]}>Done</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 12,
  },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  title: { fontSize: 18, fontWeight: '700' },
  sub: { fontSize: 13.5, lineHeight: 19 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  label: { fontSize: 12 },
  value: { fontSize: 15, fontWeight: '600', marginTop: 1 },
  forget: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgetText: { fontSize: 13, fontWeight: '600' },
  done: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  doneText: { fontSize: 15, fontWeight: '600' },
});

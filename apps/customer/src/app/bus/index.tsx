// Bus tickets are not on sale yet: the home grid's Bus tile lands here. The
// page says so plainly and points to what people can book today (outstation
// cabs, vehicle rental, Isha). No waitlist or feature list we can't back up.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { goBack } from '../../lib/goBack';

const TEAL_INK = '#163A35';

const OPTIONS: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; go: () => void }[] = [
  { icon: 'car-outline', title: 'Book an outstation cab', sub: 'One-way or round trip, driver included', go: () => router.push('/outstation-cabs' as any) },
  { icon: 'key-outline', title: 'Rent a car or bike', sub: 'Self-drive and taxis', go: () => router.push('/transport' as any) },
  { icon: 'chatbubble-ellipses-outline', title: 'Ask Isha', sub: 'Plan the route and the stops', go: () => router.push({ pathname: '/chat', params: { initialMessage: '', context: 'home' } } as any) },
];

export default function BusScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const card = isDarkMode ? '#15191C' : '#FFFFFF';
  const line = isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(17,24,39,0.08)';

  return (
    <SafeAreaView style={[s.page, { backgroundColor: themeColors.background }]} edges={['top']}>
      <View style={[s.header, { borderBottomColor: line }]}>
        <Pressable onPress={() => goBack()} hitSlop={8} style={s.back} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={22} color={themeColors.text} />
        </Pressable>
        <Text style={[s.headerTitle, { color: themeColors.text }]}>Bus</Text>
        <View style={s.back} />
      </View>

      <ScrollView contentContainerStyle={s.body}>
        <View style={[s.iconWrap, { backgroundColor: isDarkMode ? '#0F2E2C' : '#E2F6F5' }]}>
          <Ionicons name="bus" size={44} color={isDarkMode ? '#7FD8CB' : TEAL_INK} />
        </View>
        <View style={[s.soon, { backgroundColor: isDarkMode ? '#E5F3EF' : TEAL_INK }]}>
          <Text style={[s.soonText, { color: isDarkMode ? TEAL_INK : '#FFFFFF' }]}>COMING SOON</Text>
        </View>
        <Text style={[s.title, { color: themeColors.text }]} accessibilityRole="header">Bus tickets are coming soon</Text>
        <Text style={[s.sub, { color: themeColors.textSecondary }]}>
          You can't book a bus on Prayana yet. Until then, these will get you there:
        </Text>

        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
          {OPTIONS.map((o) => (
            <Pressable
              key={o.title}
              onPress={o.go}
              accessibilityRole="button"
              accessibilityLabel={o.title}
              style={({ pressed }) => [s.option, { backgroundColor: card, borderColor: line }, pressed && { opacity: 0.85 }]}
            >
              <View style={[s.optIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#EEF4F1' }]}>
                <Ionicons name={o.icon} size={20} color={isDarkMode ? '#7FD8CB' : TEAL_INK} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.optTitle, { color: themeColors.text }]}>{o.title}</Text>
                <Text style={[s.optSub, { color: themeColors.textSecondary }]}>{o.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={themeColors.textSecondary} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: 52, borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: fonts.bold },
  body: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 36, paddingBottom: 40 },
  iconWrap: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  soon: { marginTop: 14, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  soonText: { fontSize: 11, fontFamily: fonts.extrabold, letterSpacing: 0.8 },
  title: { marginTop: 14, fontSize: 22, lineHeight: 28, fontFamily: fonts.extrabold, textAlign: 'center' },
  sub: { marginTop: 8, fontSize: 14, lineHeight: 20, fontFamily: fonts.medium, textAlign: 'center', marginBottom: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1 },
  optIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  optTitle: { fontSize: 15, fontFamily: fonts.bold },
  optSub: { fontSize: 12.5, fontFamily: fonts.medium, marginTop: 2 },
});

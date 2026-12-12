// "More to explore": the collections that used to sit on home as full photo
// carousels (pilgrimages, regions, interests, abroad, things to do). Since the
// 2026-12-12 redesign they are five calm rows in one white card — a soft
// coloured icon circle, a name, one line and a chevron — instead of five loud
// gradient tiles. No photos to download, so home stays light.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { SectionHeader, SECTION_PAD } from './SectionHeader';

type Row = {
  label: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: [string, string]; // circle, icon (light)
  dark: [string, string]; // circle, icon (dark)
  route: string;
};

const ROWS: Row[] = [
  { label: 'Pilgrimage sites', sub: 'Char Dham, Tirumala, Vaishno Devi & more', icon: 'flame-outline',
    tint: ['#FDEBDD', '#B4531A'], dark: ['#3A2416', '#F0A671'], route: '/divya-darshana' },
  { label: 'India by region', sub: 'North to South', icon: 'map-outline',
    tint: ['#E3ECFB', '#2F5BB7'], dark: ['#17243A', '#8DB0F0'], route: '/india-experiences' },
  { label: 'Trips by interest', sub: 'Hills, beaches, wildlife…', icon: 'compass-outline',
    tint: ['#DFF2EE', '#1F7A6C'], dark: ['#132C28', '#7FD1C1'], route: '/theme-itineraries' },
  { label: 'Go abroad', sub: 'Visa-free countries & more', icon: 'airplane-outline',
    tint: ['#EDE6FB', '#6B46C1'], dark: ['#241A38', '#B9A2F0'], route: '/global-experiences' },
  { label: 'Things to do', sub: 'Tours, food, wildlife', icon: 'ticket-outline',
    tint: ['#FBE4EA', '#BE2F55'], dark: ['#38161F', '#F28BA6'], route: '/activities' },
];

export function MoreToExplore() {
  const { themeColors, isDarkMode } = useTheme();
  const line = isDarkMode ? 'rgba(255,255,255,0.07)' : 'rgba(17,24,39,0.06)';
  return (
    <View style={s.section}>
      <SectionHeader title="More to explore" />
      <View style={[s.card, { backgroundColor: isDarkMode ? '#15191C' : '#FFFFFF', borderColor: line }]}>
        {ROWS.map((r, i) => {
          const [bg, fg] = isDarkMode ? r.dark : r.tint;
          return (
            <Pressable
              key={r.label}
              onPress={() => router.push(r.route as any)}
              style={({ pressed }) => [s.row, i > 0 && { borderTopWidth: 1, borderTopColor: line }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={`${r.label}: ${r.sub}`}
            >
              <View style={[s.circle, { backgroundColor: bg }]}>
                <Ionicons name={r.icon} size={20} color={fg} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.label, { color: themeColors.text }]} numberOfLines={1}>{r.label}</Text>
                <Text style={[s.sub, { color: themeColors.textSecondary }]} numberOfLines={1}>{r.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={themeColors.textTertiary ?? themeColors.textSecondary} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  section: { paddingTop: 32 },
  card: {
    marginHorizontal: SECTION_PAD, borderRadius: 24, borderWidth: 1, paddingHorizontal: 14,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15.5, fontFamily: fonts.bold },
  sub: { fontSize: 12.5, fontFamily: fonts.medium, marginTop: 2 },
});

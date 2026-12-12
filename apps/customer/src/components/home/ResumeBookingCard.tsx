// "Continue booking" — an unfinished holiday checkout, one tap to pick it up.
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme, lightColors } from '@prayana/shared-ui';
import { useResumeBooking, clearResumeBooking, resumePath } from '../../lib/resumeBooking';

/** `light`: always the light look, for pages that stay light in dark mode (Divya Darshana). */
export function ResumeBookingCard({ light }: { light?: boolean } = {}) {
  const v = useResumeBooking();
  const router = useRouter();
  const theme = useTheme();
  const themeColors = light ? lightColors : theme.themeColors;
  if (!v) return null;
  const when = v.date
    ? new Date(`${v.date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : null;
  const meta = [v.variantLabel, when, v.adults ? `${v.adults} traveller${v.adults === 1 ? '' : 's'}` : null]
    .filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => router.push(resumePath(v) as any)}
      style={({ pressed }) => [s.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`Continue booking ${v.title}`}
    >
      {v.image ? (
        <Image source={{ uri: v.image }} style={s.img} contentFit="cover" transition={150} />
      ) : (
        <View style={[s.img, { backgroundColor: themeColors.background, alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="airplane-outline" size={20} color={themeColors.textSecondary} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={[s.kicker, { color: '#ea580c' }]}>CONTINUE BOOKING</Text>
        <Text style={[s.title, { color: themeColors.text }]} numberOfLines={1}>{v.title}</Text>
        {meta ? <Text style={[s.meta, { color: themeColors.textSecondary }]} numberOfLines={1}>{meta}</Text> : null}
      </View>
      <View style={[s.go, { backgroundColor: themeColors.text }]}>
        <Ionicons name="arrow-forward" size={17} color={themeColors.surface} />
      </View>
      <Pressable onPress={clearResumeBooking} hitSlop={10} style={s.close} accessibilityRole="button" accessibilityLabel="Dismiss">
        <Ionicons name="close" size={14} color={themeColors.textTertiary} />
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 10, paddingRight: 30 },
  img: { width: 56, height: 56, borderRadius: 14 },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  title: { fontSize: 14.5, fontWeight: '800', marginTop: 2 },
  meta: { fontSize: 12, marginTop: 2 },
  go: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 6, right: 8 },
});

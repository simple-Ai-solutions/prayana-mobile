// "Continue booking" — an unfinished holiday checkout, one tap to pick it up.
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@prayana/shared-ui';
import { useResumeBooking, clearResumeBooking, resumePath } from '../../lib/resumeBooking';

export function ResumeBookingCard({ banner = false }: { banner?: boolean } = {}) {
  const v = useResumeBooking();
  const router = useRouter();
  const { themeColors } = useTheme();
  if (!v) return null;
  const when = v.date
    ? new Date(`${v.date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : null;
  const meta = [v.variantLabel, when, v.adults ? `${v.adults} traveller${v.adults === 1 ? '' : 's'}` : null]
    .filter(Boolean).join(' · ');
  if (banner) {
    // Home: a dark teal pill, the photo in a ring, a white "Continue" button.
    return (
      <Pressable
        onPress={() => router.push(resumePath(v) as any)}
        style={({ pressed }) => [s.banner, pressed && { opacity: 0.9 }]}
        accessibilityRole="button"
        accessibilityLabel={`Continue booking ${v.title}`}
      >
        {v.image ? <Image source={{ uri: v.image }} style={s.bImg} contentFit="cover" transition={150} /> : (
          <View style={[s.bImg, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }]}>
            <Ionicons name="airplane-outline" size={18} color="#FFFFFF" />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.bTitle} numberOfLines={1}>{v.title}</Text>
          <Text style={s.bMeta} numberOfLines={1}>{meta ? `Continue booking · ${meta}` : 'Continue booking'}</Text>
        </View>
        <View style={s.bGo}>
          <Text style={s.bGoText}>Continue</Text>
          <Ionicons name="chevron-forward" size={15} color="#163A35" />
        </View>
        <Pressable onPress={clearResumeBooking} hitSlop={10} style={s.bClose} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Ionicons name="close" size={12} color="rgba(255,255,255,0.7)" />
        </Pressable>
      </Pressable>
    );
  }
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
  banner: {
    marginHorizontal: 16, marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#163A35', borderRadius: 32, padding: 8, paddingRight: 8,
    shadowColor: '#0F172A', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  bImg: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  bTitle: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  bMeta: { color: 'rgba(255,255,255,0.72)', fontSize: 12, marginTop: 2 },
  bGo: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#FFFFFF', borderRadius: 24, height: 44, paddingLeft: 16, paddingRight: 12 },
  bGoText: { color: '#163A35', fontSize: 14, fontWeight: '800' },
  bClose: { position: 'absolute', top: -6, right: 14, width: 20, height: 20, borderRadius: 10, backgroundColor: '#163A35', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  card: { marginHorizontal: 16, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 10, paddingRight: 30 },
  img: { width: 56, height: 56, borderRadius: 14 },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  title: { fontSize: 14.5, fontWeight: '800', marginTop: 2 },
  meta: { fontSize: 12, marginTop: 2 },
  go: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 6, right: 8 },
});

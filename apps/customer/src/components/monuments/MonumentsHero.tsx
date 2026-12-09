// Top of /monuments, after the web's MonumentHero: a dark band washed with a
// blurred monument and a warm glow, three poster cards fanned out (each opens
// its tickets), and a one-line promise. Fades into the page below.
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';
import type { Monument, Nationality } from '../../lib/popularMonuments';
import { MonumentPosterCard } from './MonumentPosterCard';

// Where the three cards sit: left, centre (on top), right.
const FAN = [
  { x: -1, rotate: -8, y: 22, z: 1 },
  { x: 0, rotate: 3, y: 0, z: 3 },
  { x: 1, rotate: 9, y: 26, z: 2 },
];

export function MonumentsHero({ trio, photoOf, nat, pageBg, topInset, onBack, onMyTickets, onOpen }: {
  trio: Monument[];
  photoOf: (m: Monument) => string | undefined;
  nat: Nationality;
  pageBg: string;
  topInset: number;
  onBack: () => void;
  onMyTickets: () => void;
  onOpen: (m: Monument) => void;
}) {
  const { width } = useWindowDimensions();
  const { isDarkMode } = useTheme();
  const cardW = Math.min(164, Math.round(width * 0.38));
  const spread = Math.round(cardW * 0.8);
  const wash = trio[1] ? photoOf(trio[1]) : undefined;

  // The cards fan out once when the page opens (skipped with Reduce Motion).
  const fan = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!alive) return;
      if (still) { fan.setValue(1); return; }
      Animated.timing(fan, { toValue: 1, duration: 750, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
    return () => { alive = false; };
  }, [fan]);

  const ink = isDarkMode ? '#fff' : '#111827';
  const glass = isDarkMode
    ? { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.18)' }
    : { backgroundColor: 'rgba(255,255,255,0.72)', borderColor: 'rgba(17,24,39,0.08)' };
  const stageH = Math.round(cardW * 4 / 3) + 30;

  return (
    // Dark mode: a dark band, blurred monument and warm glow, melting into the
    // dark page. Light mode: the same idea in daylight, a soft peach band with
    // the monument washed in, melting into the cream page. The posters keep
    // their own dark shade, so their yellow names read on either.
    <View style={s.outer}>
    <View style={[s.band, { backgroundColor: isDarkMode ? '#0B0A10' : '#FCEADB', paddingTop: topInset + 8 }]}>
      {wash ? <Image source={{ uri: wash }} style={[StyleSheet.absoluteFill, { opacity: isDarkMode ? 0.45 : 0.3 }]} blurRadius={40} contentFit="cover" /> : null}
      {isDarkMode ? (
        <>
          <LinearGradient colors={['rgba(249,115,22,0.38)', 'rgba(249,115,22,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.6 }} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(230,20,23,0)', 'rgba(230,20,23,0.22)']} start={{ x: 0.3, y: 0.3 }} end={{ x: 1, y: 0.85 }} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(11,10,16,0)', 'rgba(11,10,16,0.75)']} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
        </>
      ) : (
        <>
          <LinearGradient colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']} locations={[0, 0.5]} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(251,146,60,0.32)', 'rgba(251,146,60,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.75, y: 0.6 }} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(244,63,94,0)', 'rgba(244,63,94,0.14)']} start={{ x: 0.3, y: 0.3 }} end={{ x: 1, y: 0.85 }} style={StyleSheet.absoluteFill} />
        </>
      )}
      <LinearGradient colors={[isDarkMode ? 'rgba(11,10,16,0)' : 'rgba(245,245,240,0)', pageBg]} style={s.melt} />

      <View style={s.topRow}>
        <Pressable onPress={onBack} style={[s.glass, glass]} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
          <Ionicons name="chevron-back" size={22} color={ink} />
        </Pressable>
        <View style={[s.live, glass]}>
          <View style={s.liveDot} />
          <Text style={[s.liveText, { color: ink }]}>Official ASI tickets</Text>
        </View>
        <Pressable onPress={onMyTickets} style={[s.glass, s.glassPill, glass]} accessibilityRole="button">
          <Ionicons name="ticket-outline" size={16} color={ink} />
          <Text style={[s.glassText, { color: ink }]}>My tickets</Text>
        </Pressable>
      </View>

      <View style={[s.stage, { height: stageH }]}>
        {trio.slice(0, 3).map((m, k) => {
          const f = FAN[k];
          const w = k === 1 ? cardW : Math.round(cardW * 0.86);
          const translateX = fan.interpolate({ inputRange: [0, 1], outputRange: [0, f.x * spread] });
          const translateY = fan.interpolate({ inputRange: [0, 1], outputRange: [30, f.y] });
          const rotate = fan.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${f.rotate}deg`] });
          return (
            <Animated.View
              key={m.name}
              style={[
                s.slot,
                { zIndex: f.z, elevation: f.z * 4, marginLeft: -w / 2, opacity: fan, transform: [{ translateX }, { translateY }, { rotate }] },
              ]}
            >
              <MonumentPosterCard m={m} photo={photoOf(m)} nat={nat} width={w} onPress={() => onOpen(m)} />
            </Animated.View>
          );
        })}
      </View>

      <Text style={[s.promise, { color: isDarkMode ? 'rgba(255,255,255,0.82)' : '#7C2D12' }]}>India’s icons from ₹20 · QR at the gate</Text>
    </View>
    </View>
  );
}

const s = StyleSheet.create({
  outer: { marginHorizontal: -20 },
  band: { overflow: 'hidden', paddingHorizontal: 20, paddingBottom: 64 },
  melt: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 48 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  glass: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  glassPill: { width: undefined, flexDirection: 'row', gap: 7, paddingHorizontal: 14 },
  glassText: { color: '#fff', fontSize: 14, fontFamily: fonts.bold },
  live: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, height: 30, borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#34D399' },
  liveText: { color: '#fff', fontSize: 11.5, fontFamily: fonts.semibold },
  stage: { marginTop: 22, alignItems: 'center' },
  slot: { position: 'absolute', top: 0, left: '50%' },
  promise: { color: 'rgba(255,255,255,0.82)', fontSize: 14.5, textAlign: 'center', marginTop: 6, fontFamily: fonts.semibold },
});

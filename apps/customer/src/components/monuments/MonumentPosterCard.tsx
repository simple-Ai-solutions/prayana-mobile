// A monument as a tall poster card, as on the web (MonumentPoster.jsx): photo
// edge to edge, the usual entry fee as a pill, the name in the Anton poster
// font in yellow, the place and our photo tip.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { fromPrice, placeLabel, type Monument, type Nationality } from '../../lib/popularMonuments';

export function MonumentPosterCard({ m, photo, nat, width, onPress }: {
  m: Monument; photo?: string; nat: Nationality; width: number; onPress?: () => void;
}) {
  const price = fromPrice(m, nat);
  const scale = width / 160;
  // Anton is narrow but not that narrow: size the name so its longest word
  // fits the card on one line (about 0.6 em per capital).
  const longest = Math.max(...m.name.split(/\s+/).map((w) => w.length));
  const nameSize = Math.min(26 * scale, (width - 24 * scale) / (longest * 0.6));
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.card, { width, height: Math.round(width * 4 / 3), opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`See tickets for ${m.name}${price != null ? `, from ₹${price}` : ''}`}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />
      ) : (
        <LinearGradient colors={['#FB923C', '#E61417']} style={StyleSheet.absoluteFill} />
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.88)']}
        locations={[0, 0.28, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      {price != null ? (
        <View style={s.pill}>
          <Text style={[s.pillText, { fontSize: 11 * scale }]}>{price === 0 ? 'Free' : `from ₹${price.toLocaleString('en-IN')}`}</Text>
        </View>
      ) : null}
      <View style={[s.foot, { padding: 11 * scale }]}>
        <Text
          style={[s.name, { fontSize: nameSize, lineHeight: Math.round(nameSize * 1.06) }]}
          numberOfLines={2}
        >
          {m.name.toUpperCase()}
        </Text>
        <View style={s.placeRow}>
          <Ionicons name="location-outline" size={11 * scale} color="rgba(255,255,255,0.85)" />
          <Text style={[s.place, { fontSize: 11 * scale }]} numberOfLines={1}>{placeLabel(m)}</Text>
        </View>
        {m.tip ? (
          <View style={s.tipRow}>
            <Ionicons name="camera-outline" size={12 * scale} color="#FDBA74" style={{ marginTop: 1 }} />
            <Text style={[s.tip, { fontSize: 10.5 * scale, lineHeight: 14 * scale }]} numberOfLines={2}>{m.tip}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 24, overflow: 'hidden', backgroundColor: '#111827',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
  },
  pill: { position: 'absolute', top: 10, left: 10, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { color: '#111827', fontFamily: fonts.extrabold },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  name: {
    color: '#FFE135', fontFamily: fonts.display, letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 },
  },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 5 },
  place: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.semibold, flexShrink: 1 },
  tipRow: { flexDirection: 'row', gap: 5, marginTop: 6 },
  tip: { color: 'rgba(255,255,255,0.92)', flex: 1 },
});

// Top of /monuments, built for a phone rather than copied from the web hero:
// a compact header (back, title with the "official ASI" promise, My tickets)
// and one swipeable row of landscape "Top picks" cards. It stays short so the
// search and the filters are on the first screen. The row moves to the next
// card on its own every few seconds and pauses after a swipe.
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
// RN's own horizontal ScrollView can lose its swipe inside the list on Android.
import { ScrollView } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';
import { fromPrice, placeLabel, type Monument, type Nationality } from '../../lib/popularMonuments';
import { monumentPhoto } from '../../lib/monumentImages';

const GAP = 12;
const EVERY_MS = 3500;
const HOLD_AFTER_SWIPE_MS = 8000;

export function MonumentsHero({ picks, photoOf, nat, cardBg, topInset, onBack, onMyTickets, onOpen, paused }: {
  picks: Monument[];
  /** Hold still (e.g. while the customer is typing a search). */
  paused?: boolean;
  photoOf: (m: Monument) => string | undefined;
  nat: Nationality;
  cardBg: string;
  topInset: number;
  onBack: () => void;
  onMyTickets: () => void;
  onOpen: (m: Monument) => void;
}) {
  const { width } = useWindowDimensions();
  const { themeColors, isDarkMode } = useTheme();
  // Wide enough to feel like a photo, narrow enough that the next card peeks in.
  const cardW = Math.min(320, Math.round(width * 0.72));
  const cardH = Math.round(cardW * 0.62);
  const btn = { backgroundColor: cardBg, borderColor: themeColors.border };

  // Auto-advance, wrapping back to the first card after the last.
  const railRef = useRef<any>(null);
  const idx = useRef(0);
  const heldUntil = useRef(0);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const step = cardW + GAP;
  useEffect(() => {
    if (picks.length < 2) return undefined;
    const t = setInterval(() => {
      if (pausedRef.current || Date.now() < heldUntil.current) return;
      idx.current = (idx.current + 1) % picks.length;
      railRef.current?.scrollTo({ x: idx.current * step, animated: true });
    }, EVERY_MS);
    return () => clearInterval(t);
  }, [picks.length, step]);

  return (
    <View style={{ paddingTop: topInset + 6 }}>
      <View style={s.header}>
        <Pressable onPress={onBack} style={[s.round, btn]} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
          <Ionicons name="chevron-back" size={21} color={themeColors.text} />
        </Pressable>
        <View style={s.titleCol}>
          <Text style={[s.title, { color: themeColors.text }]} numberOfLines={1}>Monument tickets</Text>
          <View style={s.subRow}>
            <View style={s.dot} />
            <Text style={[s.sub, { color: themeColors.textSecondary }]} numberOfLines={1}>Official ASI · QR entry</Text>
          </View>
        </View>
        <Pressable onPress={onMyTickets} style={[s.pill, btn]} accessibilityRole="button" accessibilityLabel="My tickets" hitSlop={4}>
          <Ionicons name="ticket-outline" size={16} color={themeColors.text} />
          <Text style={[s.pillText, { color: themeColors.text }]}>My tickets</Text>
        </Pressable>
      </View>

      <Text style={[s.section, { color: themeColors.text }]}>Top picks</Text>
      <ScrollView
        ref={railRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => { heldUntil.current = Date.now() + HOLD_AFTER_SWIPE_MS; }}
        onMomentumScrollEnd={(e) => { idx.current = Math.round(e.nativeEvent.contentOffset.x / step); }}
        snapToInterval={cardW + GAP}
        snapToAlignment="start"
        decelerationRate="fast"
        style={s.rail}
        contentContainerStyle={s.railContent}
      >
        {picks.map((m) => {
          const photo = photoOf(m);
          const price = fromPrice(m, nat);
          return (
            <Pressable
              key={m.name}
              onPress={() => onOpen(m)}
              style={({ pressed }) => [s.card, { width: cardW, height: cardH, backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB', opacity: pressed ? 0.9 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={`${m.name}, ${placeLabel(m)}${price != null ? `, from ₹${price}` : ''}`}
            >
              {photo ? (
                <Image source={{ uri: monumentPhoto(photo, cardW) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
              ) : null}
              <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
              {price != null ? (
                <View style={s.price}>
                  <Text style={s.priceText}>{price === 0 ? 'Free entry' : `from ₹${price.toLocaleString('en-IN')}`}</Text>
                </View>
              ) : null}
              <View style={s.foot}>
                {/* "Group of Monuments, Hampi" → "Hampi": the short name people search by. */}
                <Text style={s.name} numberOfLines={1}>{m.name.replace(/^Group of Monuments,\s*/i, '')}</Text>
                <View style={s.placeRow}>
                  <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.88)" />
                  <Text style={s.place} numberOfLines={1}>{placeLabel(m)}</Text>
                  {m.facts?.unesco ? <Text style={s.place}> · UNESCO</Text> : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  titleCol: { flex: 1, minWidth: 0 },
  title: { fontSize: 20, fontFamily: fonts.extrabold },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  sub: { fontSize: 12, fontFamily: fonts.semibold, flexShrink: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth },
  pillText: { fontSize: 13, fontFamily: fonts.bold },
  section: { fontSize: 16, fontFamily: fonts.bold, marginTop: 18, marginBottom: 10 },
  rail: { marginHorizontal: -20 },
  railContent: { paddingHorizontal: 20, gap: GAP },
  card: { borderRadius: 20, overflow: 'hidden' },
  price: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  priceText: { color: '#111827', fontSize: 12, fontFamily: fonts.extrabold },
  foot: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  name: { color: '#fff', fontSize: 19, fontFamily: fonts.extrabold },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  place: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, fontFamily: fonts.semibold, flexShrink: 1 },
});

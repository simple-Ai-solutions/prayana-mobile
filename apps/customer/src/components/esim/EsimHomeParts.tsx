// Pieces of the eSIM home (Phase 2): round destination photos, the customer's
// own eSIM card, region chips, a short grid of destinations, one perk line and
// grey placeholders while the catalogue loads.
//
// Red is kept for the main action only; everything else is neutral so the
// destination photos do the talking.
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Animated, Easing, Image as RNImage, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { bookColors } from '../../lib/bookButton';
import { useTheme } from '@prayana/shared-ui';
import { CountryFlag } from './CountryFlag';
import { ESIM_RED, inr } from './EsimPass';
import { countryImage } from '../../lib/countryAssets';
import { EsimOrder } from '../../lib/esimOrder';
import { EsimUsageRing, useLiveUsage, usageWithLive } from './EsimLive';
import { formatData, flagUrl } from '../../lib/esim';
import { useAutoScroll } from '../../lib/useAutoScroll';

export type HomeDeal = {
  fromINR?: number;
  /** Cheapest plan for this country alone (regional and global plans left out). */
  localFromINR?: number;
  /** The plan most trips need (about a week, a few GB), as a card shows it. */
  typicalLabel?: string;
  typicalINR?: number;
};

/** "Top picks": big swipeable country photos, like the monuments page. */
export function EsimTopPicks({ countries, deals, onPick }: {
  countries: { iso: string; name: string }[];
  deals: Record<string, HomeDeal | undefined>;
  onPick: (iso: string) => void;
}) {
  const { width } = useWindowDimensions();
  const { themeColors, isDarkMode } = useTheme();
  const cardW = Math.min(320, Math.round(width * 0.72));
  const cardH = Math.round(cardW * 0.62);
  const list = countries.filter((c) => countryImage(c.iso));
  // Moves on its own like the monuments page; waits after a swipe.
  const auto = useAutoScroll({ count: list.length, step: cardW + 12 });
  if (!list.length) return null;
  return (
    <View>
      <Text style={[s.picksTitle, { color: themeColors.text }]}>Top picks</Text>
      <ScrollView
        ref={auto.ref}
        {...auto.props}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + 12}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={s.picksRow}
      >
        {list.map((c) => {
          // The country's own cheapest plan: the sheet opens on "<country> only".
          const from = deals[c.iso]?.localFromINR ?? deals[c.iso]?.fromINR;
          return (
            <Pressable
              key={c.iso}
              onPress={() => onPick(c.iso)}
              style={({ pressed }) => [s.pick, { width: cardW, height: cardH, backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB', opacity: pressed ? 0.9 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={`${c.name} eSIM${from ? `, from ${inr(from)}` : ''}`}
            >
              <Image source={{ uri: countryImage(c.iso, 640)! }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
              <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
              {from ? (
                <View style={s.pickPrice}><Text style={s.pickPriceText}>from {inr(from)}</Text></View>
              ) : null}
              <View style={s.pickFoot}>
                <View style={s.pickFlag}><CountryFlag countryCode={c.iso} size={22} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.pickName} numberOfLines={1}>{shortName(c.name)}</Text>
                  <Text style={s.pickSub} numberOfLines={1}>Data eSIM · instant QR</Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Round photo + name, scrolled sideways. */
export function EsimCountryCircles({ countries, onPick }: {
  countries: { iso: string; name: string }[];
  onPick: (iso: string) => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  if (!countries.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.circles}>
      {countries.map((c) => {
        const img = countryImage(c.iso, 200);
        return (
          <Pressable key={c.iso} onPress={() => onPick(c.iso)} style={({ pressed }) => [s.circleItem, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={c.name}>
            <View style={[s.circle, { borderColor: isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)' }]}>
              {img ? (
                <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} />
              ) : (
                <View style={s.circleFlag}><CountryFlag countryCode={c.iso} size={34} /></View>
              )}
            </View>
            <View style={s.circleBadge}><CountryFlag countryCode={c.iso} size={16} /></View>
            <Text style={[s.circleName, { color: themeColors.text }]} numberOfLines={1}>{shortName(c.name)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const SHORT: Record<string, string> = {
  'United Arab Emirates': 'Dubai',
  'United Kingdom': 'UK',
  'United States': 'USA',
  'South Korea': 'Korea',
  'Korea, Republic of': 'Korea',
};
const shortName = (n: string) => SHORT[n] ?? n;

/** The customer's current eSIM: data left and a way back to it. */
export function EsimActiveCard({ order, onOpen }: { order: EsimOrder; onOpen: () => void }) {
  const { themeColors, isDarkMode } = useTheme();
  const b = order.bundle ?? {};
  const name = b.countryName || b.country || 'Your eSIM';
  const live = useLiveUsage(order._id, order.status === 'active' && !b.isUnlimited);
  const usage = usageWithLive(order, live);
  const left = usage ? Math.max(0, 100 - usage.percent) : null;
  const low = left !== null && left <= 20;
  const needsPassport = order.status === 'pending_kyc';
  const creating = order.status === 'processing' || order.status === 'pending_validation';

  const line = usage
    ? `${formatData(usage.remainingMB)} left of ${b.isUnlimited ? 'Unlimited' : formatData(usage.totalMB)}`
    : needsPassport ? 'Add your passport to start it'
    : creating ? 'Creating your eSIM…'
    : 'Ready · install before you fly';
  const cta = needsPassport ? 'Add' : low ? 'Top up' : 'Open';

  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [s.active, { backgroundColor: themeColors.surface, borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)' }, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel={`Your eSIM, ${name}. ${line}`}>
      <View style={s.activeRing}>
        {usage ? <EsimUsageRing leftPct={left ?? 0} size={56} stroke={5} low={low} /> : null}
        <View style={[s.activeFlag, !usage && { width: 50, height: 50, borderRadius: 25 }]}><CountryFlag countryCode={b.country} size={26} /></View>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={s.activeTop}>
          <Text style={[s.activeKicker, { color: themeColors.textSecondary }]}>YOUR ESIM</Text>
          <Text style={[s.activeName, { color: themeColors.text }]} numberOfLines={1}>{name}</Text>
        </View>
        {usage ? <Text style={[s.activeBig, { color: themeColors.text }]}>{left}% left{live ? <Text style={[s.activeLive]}>  ● live</Text> : null}</Text> : null}
        <Text style={[s.activeLine, { color: needsPassport ? '#B45309' : low ? '#C2410C' : themeColors.textSecondary }]} numberOfLines={1}>{line}</Text>
      </View>
      <View style={[s.activeCta, (low || needsPassport) ? { backgroundColor: bookColors(isDarkMode).bg } : { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#f1f2f4' }]}>
        <Text style={[s.activeCtaText, { color: (low || needsPassport) ? bookColors(isDarkMode).fg : themeColors.text }]}>{cta}</Text>
      </View>
    </Pressable>
  );
}

export type ChipKey = string;

/** Single-line filter chips. The selected one is dark, not red. */
export function EsimChips({ chips, value, onChange }: {
  chips: { key: ChipKey; label: string }[];
  value: ChipKey;
  onChange: (k: ChipKey) => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const onBg = isDarkMode ? '#fff' : '#0f172a';
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      {chips.map((c) => {
        const on = c.key === value;
        return (
          <Pressable key={c.key} onPress={() => onChange(c.key)} style={[s.chip, on ? { backgroundColor: onBg, borderColor: onBg } : { backgroundColor: themeColors.surface, borderColor: isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)' }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.chipText, { color: on ? (isDarkMode ? '#0f172a' : '#fff') : themeColors.text }]}>{c.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Light, rich tints for destination cards — one per card, picked from the ISO
 * code so a country keeps its colour. `ink` is the deep shade of the same hue
 * for the price and badge.
 */
const TINTS = [
  { bg: '#FFF0E5', ink: '#C2410C' }, // peach
  { bg: '#E6F7EF', ink: '#047857' }, // mint
  { bg: '#E5F1FF', ink: '#1D4ED8' }, // sky
  { bg: '#FFE8EE', ink: '#BE185D' }, // rose
  { bg: '#FFF6D6', ink: '#A16207' }, // lemon
  { bg: '#E2F7F9', ink: '#0E7490' }, // aqua
];
const withAlpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

/** Destination rows: flag, name, typical plan and price, photo fading in from the right. */
export function EsimDestGrid({ countries, deals, onPick, badge }: {
  countries: { iso: string; name: string }[];
  deals: Record<string, HomeDeal | undefined>;
  onPick: (iso: string) => void;
  /** Label on the first card, e.g. "Most booked". */
  badge?: string;
}) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <View style={s.rows}>
      {countries.map((c, i) => {
        const d = deals[c.iso];
        const img = countryImage(c.iso, 480);
        const tint = TINTS[i % TINTS.length];
        const bg = isDarkMode ? '#1b2230' : tint.bg;
        const ink = isDarkMode ? '#fff' : tint.ink;
        return (
          <Pressable key={c.iso} onPress={() => onPick(c.iso)} style={({ pressed }) => [s.row, { backgroundColor: bg, borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : withAlpha(tint.ink, 0.14) }, pressed && { transform: [{ scale: 0.985 }] }]} accessibilityRole="button" accessibilityLabel={d?.typicalINR ? `${c.name}, ${d.typicalLabel}, ${inr(d.typicalINR)}` : c.name}>
            {img ? (
              <View style={s.rowPhoto}>
                <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} />
                <LinearGradient colors={[bg, withAlpha(bg.length === 7 ? bg : '#1b2230', 0.55), withAlpha(bg.length === 7 ? bg : '#1b2230', 0)]} locations={[0, 0.35, 0.8]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
              </View>
            ) : null}
            <View style={s.rowFlag}><CountryFlag countryCode={c.iso} size={30} /></View>
            <View style={s.rowText}>
              <Text style={[s.rowName, { color: themeColors.text }]} numberOfLines={1}>{shortName(c.name)}</Text>
              {d?.typicalINR ? (
                <>
                  <Text style={[s.rowPlan, { color: themeColors.textSecondary }]} numberOfLines={1}>{d.typicalLabel}</Text>
                  <Text style={[s.rowPrice, { color: ink }]}>{inr(d.typicalINR)}</Text>
                </>
              ) : d?.fromINR ? (
                <Text style={[s.rowPrice, { color: ink }]}><Text style={[s.rowPlan, { color: themeColors.textSecondary }]}>from </Text>{inr(d.fromINR)}</Text>
              ) : (
                <>
                  <View style={[s.skLine, { width: 90, backgroundColor: withAlpha(tint.ink, 0.12) }]} />
                  <View style={[s.skLine, { width: 54, height: 15, backgroundColor: withAlpha(tint.ink, 0.12) }]} />
                </>
              )}
            </View>
            {badge && i === 0 ? (
              <View style={[s.badge, { backgroundColor: isDarkMode ? ESIM_RED : tint.ink }]}><Text style={s.badgeText}>{badge}</Text></View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The one perk every eSIM ≥ ₹500 carries — static, not a ticker. */
export function EsimPerkLine({ minPrice }: { minPrice: number }) {
  const { isDarkMode } = useTheme();
  return (
    <View style={[s.perk, { backgroundColor: isDarkMode ? 'rgba(16,185,129,0.12)' : '#ecfdf5' }]}>
      <Ionicons name="gift-outline" size={17} color="#047857" />
      <Text style={[s.perkText, { color: isDarkMode ? '#a7f3d0' : '#065f46' }]}>
        Every eSIM of {inr(minPrice)}+ includes <Text style={{ fontWeight: '800' }}>1 month VIP free</Text> (₹999 value)
      </Text>
    </View>
  );
}

/** Grey placeholders in the shape of the page, pulsing softly. */
export function EsimHomeSkeleton() {
  const { isDarkMode } = useTheme();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const bg = isDarkMode ? 'rgba(255,255,255,0.08)' : '#eceef1';
  return (
    <Animated.View style={{ opacity: pulse }} accessibilityLabel="Loading destinations">
      <View style={[s.circles, { flexDirection: 'row' }]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={s.circleItem}>
            <View style={[s.circle, { backgroundColor: bg, borderWidth: 0 }]} />
            <View style={[s.skLine, { width: 44, backgroundColor: bg }]} />
          </View>
        ))}
      </View>
      <View style={s.chips}>
        {[70, 56, 64, 92].map((w, i) => <View key={i} style={[s.chip, { width: w, height: 34, backgroundColor: bg, borderWidth: 0 }]} />)}
      </View>
      <View style={s.rows}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[s.row, { backgroundColor: bg, borderWidth: 0 }]} />
        ))}
      </View>
    </Animated.View>
  );
}

const CARD_GAP = 12;

const s = StyleSheet.create({
  picksTitle: { fontSize: 16, fontWeight: '800', marginTop: 18, marginBottom: 10, paddingHorizontal: 16 },
  picksRow: { paddingHorizontal: 16, gap: 12, paddingBottom: 6 },
  pick: { borderRadius: 20, overflow: 'hidden' },
  pickPrice: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pickPriceText: { color: '#111827', fontSize: 12, fontWeight: '800' },
  pickFoot: { position: 'absolute', left: 14, right: 14, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pickFlag: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pickName: { color: '#fff', fontSize: 19, fontWeight: '800' },
  pickSub: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, fontWeight: '600', marginTop: 1 },
  circles: { paddingHorizontal: 16, gap: 14, paddingTop: 14, paddingBottom: 4 },
  circleItem: { alignItems: 'center', width: 64, gap: 6 },
  circle: { width: 62, height: 62, borderRadius: 31, overflow: 'hidden', borderWidth: 1 },
  circleFlag: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  circleBadge: { position: 'absolute', right: 0, top: 46, borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: '#fff' },
  circleName: { fontSize: 12, fontWeight: '700' },

  active: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14, marginHorizontal: 16, marginTop: 16 },
  activeRing: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  activeFlag: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  activeBig: { fontSize: 18, fontWeight: '900', letterSpacing: -0.4 },
  activeLive: { fontSize: 11, fontWeight: '800', color: '#10B981' },
  activeTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  activeKicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  activeName: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  activeLine: { fontSize: 12.5, fontWeight: '600' },
  activeCta: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  activeCtaText: { fontSize: 13, fontWeight: '800' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },

  chips: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, paddingTop: 18, paddingBottom: 2 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 15, paddingVertical: 8 },
  chipText: { fontSize: 13.5, fontWeight: '700' },

  rows: { paddingHorizontal: 16, gap: 10, marginTop: 14 },
  row: { height: 88, borderRadius: 20, borderWidth: 1, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 12 },
  rowPhoto: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '58%' },
  rowFlag: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    shadowColor: '#0f172a', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  rowText: { flex: 1, gap: 2 },
  rowName: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  rowPlan: { fontSize: 12.5, fontWeight: '600' },
  rowPrice: { fontSize: 16, fontWeight: '900', letterSpacing: -0.2 },
  badge: { position: 'absolute', top: 0, right: 0, borderBottomLeftRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 0.2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 16, rowGap: CARD_GAP, marginTop: 14 },
  card: { width: '48%', borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  cardPhoto: { height: 96, overflow: 'hidden', justifyContent: 'flex-end' },
  cardName: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingBottom: 9 },
  cardNameText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
  cardBody: { paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  cardPlan: { fontSize: 12, fontWeight: '600' },
  cardPrice: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  skLine: { height: 11, borderRadius: 6 },

  perk: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginHorizontal: 16, marginTop: 18 },
  perkText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },

  regionChev: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  gHero: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 22, padding: 16 },
  gKicker: { fontSize: 10.5, fontWeight: '900', letterSpacing: 1 },
  gTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  gSub: { fontSize: 12.5, lineHeight: 17 },
  gGlobe: { width: 92, height: 92, borderRadius: 46, overflow: 'hidden', backgroundColor: '#0b1530',
    shadowColor: '#1e3a8a', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
});

// Hero: a real photo of Earth (NASA, Apollo 17 — public domain) with one
// ring of round flags slowly turning around it. Flags pop in one by one
// on first open; tapping a flag opens that country's plans.
// ---------------------------------------------------------------------------
type OrbitFlag = { iso: string; size: number };
const RING: OrbitFlag[] = [
  { iso: 'GB', size: 50 }, { iso: 'AE', size: 54 }, { iso: 'JP', size: 46 },
  { iso: 'FR', size: 52 }, { iso: 'TR', size: 44 }, { iso: 'TH', size: 54 },
  { iso: 'SG', size: 44 }, { iso: 'US', size: 52 }, { iso: 'IT', size: 46 },
];
const STAGE_H = 280;
const R_RING = 106;
const GLOBE = 108;
// Bundled Earth photo (NASA, Apollo 17, public domain).
const EARTH = require('../../../assets/esim/earth.png');

function useSpin(ms: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v, ms]);
  return v;
}

function OrbitRing({ flags, radius, spin, dir, startDelay, onPick, offset = 0, names }: {
  flags: OrbitFlag[]; radius: number; spin: Animated.Value; dir: 1 | -1; startDelay: number;
  onPick: (iso: string) => void; offset?: number; names?: Record<string, string>;
}) {
  const pop = useRef(flags.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(70, pop.map((p) => Animated.spring(p, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true, delay: startDelay }))).start();
  }, [pop, startDelay]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 * dir}deg`] });
  const unrotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${-360 * dir}deg`] });
  const box = (radius + 30) * 2;

  return (
    <Animated.View pointerEvents="box-none" style={[o.abs, { width: box, height: box, transform: [{ rotate }] }]}>
      {flags.map((f, i) => {
        const a = (i / flags.length) * Math.PI * 2 + offset;
        const left = box / 2 + radius * Math.cos(a) - f.size / 2;
        const top = box / 2 + radius * Math.sin(a) - f.size / 2;
        const uri = flagUrl(f.iso, 160);
        return (
          <Animated.View key={f.iso} style={{ position: 'absolute', left, top, opacity: pop[i], transform: [{ rotate: unrotate }, { scale: pop[i] }] }}>
            <Pressable
              onPress={() => onPick(f.iso)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`${names?.[f.iso] ?? f.iso} eSIM plans`}
              style={({ pressed }) => [o.flag, { width: f.size, height: f.size, borderRadius: f.size / 2, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
            >
              {uri ? <Image source={{ uri }} style={{ width: f.size * 1.4, height: f.size }} contentFit="cover" /> : null}
            </Pressable>
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

export function EsimFlagOrbit({ onPick, count, names, compact, scrollY }: {
  onPick: (iso: string) => void;
  count?: number;
  /** ISO → country name, so screen readers say "Japan" not "JP". */
  names?: Record<string, string>;
  /** Smaller on return visits, so the page stays short. */
  compact?: boolean;
  /** The page's scroll position: the globe drifts and fades as you scroll. */
  scrollY?: Animated.Value;
}) {
  const k = compact ? 0.74 : 1;
  const drift = scrollY ? {
    opacity: scrollY.interpolate({ inputRange: [0, 240], outputRange: [1, 0.15], extrapolate: 'clamp' }),
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-100, 0, 300], outputRange: [0, 0, 110], extrapolate: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-120, 0, 300], outputRange: [1.08 * k, k, 0.82 * k], extrapolate: 'clamp' }) },
    ],
  } : { transform: [{ scale: k }] };
  const { isDarkMode, themeColors } = useTheme();
  const spin = useSpin(60000);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.95] });
  const dash = isDarkMode ? 'rgba(148,163,184,0.28)' : 'rgba(59,130,246,0.22)';
  const glow = isDarkMode ? 'rgba(59,130,246,0.22)' : 'rgba(147,197,253,0.45)';

  return (
    <View style={[o.wrap, compact && { paddingBottom: 8 }]}>
      <LinearGradient
        colors={isDarkMode
          ? [themeColors.background, 'rgba(59,130,246,0.14)', themeColors.background]
          : [themeColors.background, '#E8F1FF', '#EEF5FF', themeColors.background]}
        locations={isDarkMode ? [0, 0.5, 1] : [0, 0.3, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ height: STAGE_H * k, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[o.stage, { position: 'absolute' }, drift]}>
        {/* dashed orbit paths */}
        <View style={[o.abs, o.path, { width: R_RING * 2, height: R_RING * 2, borderRadius: R_RING, borderColor: dash }]} />

        {/* breathing glow + white halo behind the globe */}
        <Animated.View style={[o.abs, { width: GLOBE + 70, height: GLOBE + 70, borderRadius: (GLOBE + 70) / 2, backgroundColor: glow, opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
        <View style={[o.abs, { width: GLOBE + 22, height: GLOBE + 22, borderRadius: (GLOBE + 22) / 2, backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }]} />

        <View style={[o.globe, { width: GLOBE, height: GLOBE, borderRadius: GLOBE / 2 }]}>
          {/* the photo has a black frame around the disc; scale it so only Earth shows */}
          <RNImage source={EARTH} style={{ width: GLOBE * 1.13, height: GLOBE * 1.13, marginLeft: -GLOBE * 0.065, marginTop: -GLOBE * 0.065 }} resizeMode="cover" />
          <LinearGradient colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']} start={{ x: 0.2, y: 0 }} end={{ x: 0.7, y: 0.7 }} style={StyleSheet.absoluteFill} />
        </View>

        <OrbitRing flags={RING} radius={R_RING} spin={spin} dir={1} startDelay={0} onPick={onPick} offset={-Math.PI / 2} names={names} />
      </Animated.View>
      </View>

      {count ? (
        <View style={[o.pill, { backgroundColor: isDarkMode ? 'rgba(17,24,39,0.9)' : '#FFFFFF' }]}>
          <View style={o.dot} />
          <Text style={[o.pillText, { color: themeColors.text }]}>{count} countries · tap a flag</Text>
        </View>
      ) : null}
    </View>
  );
}

const o = StyleSheet.create({
  wrap: { alignItems: 'center', overflow: 'hidden', paddingBottom: 14 },
  stage: { width: '100%', height: STAGE_H, alignItems: 'center', justifyContent: 'center' },
  abs: { position: 'absolute' },
  path: { borderWidth: 1.2, borderStyle: 'dashed' },
  globe: {
    overflow: 'hidden', backgroundColor: '#0b1530',
    shadowColor: '#1e3a8a', shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  flag: {
    overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff',
    borderWidth: 2.5, borderColor: '#fff',
    shadowColor: '#0f172a', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 5,
  },
  pill: {
    marginTop: -6, flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999,
    shadowColor: '#0f172a', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  pillText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.2 },
});


/** Regions as tinted photo rows, matching the destination rows. */
export function EsimRegionRows({ regions, info, selected, onPick, renderAfter }: {
  regions: { name: string; image: string; totalCountries: number; highlights: string[] }[];
  info: Record<string, { fromINR?: number } | undefined>;
  selected: string | null;
  onPick: (name: string) => void;
  /** Shown right under a region's row (its countries, when open). */
  renderAfter?: (name: string) => React.ReactNode;
}) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <View style={[s.rows, { marginTop: 0 }]}>
      {regions.map((r, i) => {
        const tint = TINTS[(i + 2) % TINTS.length];
        const bg = isDarkMode ? '#1b2230' : tint.bg;
        const ink = isDarkMode ? '#fff' : tint.ink;
        const on = selected === r.name;
        const from = info[r.name]?.fromINR;
        return (
          <React.Fragment key={r.name}>
          <Pressable
            onPress={() => onPick(r.name)}
            style={({ pressed }) => [s.row, { height: 96, backgroundColor: bg, borderColor: on ? (isDarkMode ? '#fff' : '#111827') : isDarkMode ? 'rgba(255,255,255,0.08)' : withAlpha(tint.ink, 0.14) }, on && { borderWidth: 1.5 }, pressed && { transform: [{ scale: 0.985 }] }]}
            accessibilityRole="button"
            accessibilityState={{ expanded: on }}
            accessibilityLabel={`${r.name}, ${r.totalCountries} countries${from ? `, from ${inr(from)}` : ''}`}
          >
            <View style={s.rowPhoto}>
              <Image source={{ uri: r.image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} />
              <LinearGradient colors={[bg, withAlpha(bg.length === 7 ? bg : '#1b2230', 0.55), withAlpha(bg.length === 7 ? bg : '#1b2230', 0)]} locations={[0, 0.35, 0.8]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
            </View>
            <View style={[s.rowText, { paddingLeft: 4 }]}>
              <Text style={[s.rowName, { color: themeColors.text }]} numberOfLines={1}>{r.name}</Text>
              <Text style={[s.rowPlan, { color: themeColors.textSecondary }]} numberOfLines={1}>{r.highlights.slice(0, 3).join(' · ')} +{Math.max(0, r.totalCountries - 3)}</Text>
              {from ? (
                <Text style={[s.rowPrice, { color: ink }]}><Text style={[s.rowPlan, { color: themeColors.textSecondary }]}>from </Text>{inr(from)}</Text>
              ) : (
                <View style={[s.skLine, { width: 70, height: 15, backgroundColor: withAlpha(tint.ink, 0.12) }]} />
              )}
            </View>
            <View style={[s.regionChev, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.92)' }]}>
              <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={16} color={themeColors.text} />
            </View>
          </Pressable>
          {renderAfter ? <View style={{ marginHorizontal: -16 }}>{renderAfter(r.name)}</View> : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

/** Light header for the Global tab: the Earth photo and one line. */
export function EsimGlobalHero({ countries }: { countries?: number }) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <View style={[s.gHero, { backgroundColor: isDarkMode ? 'rgba(59,130,246,0.12)' : '#EAF3FF', borderColor: isDarkMode ? 'rgba(96,165,250,0.25)' : '#D6E7FF' }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[s.gKicker, { color: isDarkMode ? '#93C5FD' : '#1D4ED8' }]}>GLOBAL ESIM</Text>
        <Text style={[s.gTitle, { color: themeColors.text }]}>{countries ? `One eSIM, up to ${countries} countries` : 'One eSIM, many countries'}</Text>
        <Text style={[s.gSub, { color: themeColors.textSecondary }]}>For multi-country trips and frequent flyers. Data works the moment you land.</Text>
      </View>
      <View style={s.gGlobe}>
        <RNImage source={EARTH} style={{ width: 92 * 1.13, height: 92 * 1.13, marginLeft: -92 * 0.065, marginTop: -92 * 0.065 }} resizeMode="cover" />
      </View>
    </View>
  );
}

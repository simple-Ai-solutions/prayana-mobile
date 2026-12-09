// "More treks like this" at the foot of a trek's page: small cards, two and a
// bit on screen, each with one reason to look at it, measured against the
// trek being viewed: easier, leaves the same day, rated higher, in
// the same region, shorter. People at the end of a page are deciding, so the
// cards help them compare instead of just showing more photos.
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { HeartButton } from '../ui/HeartButton';
import { fallbackPhoto } from '../../lib/fallbackPhoto';
import { difficultyOf, DIFFICULTY_COLOR, type Difficulty } from '../../lib/trekDifficulty';
import { regionOf } from '../../lib/trekPoster';
import { listingPriceNow } from '../../lib/exchangeRates';
import { bookColors } from '../../lib/bookButton';
import {
  imgOf, ratingOf, reviewsOf, durationOf, nextDate, useTrekDates, shortPlace,
} from '../experiences/ThemedCategoryView';
import { sellOf, nameOf } from '../experiences/TrekListView';

const CARD_W = 168;
const PHOTO_H = 196;
const LEVELS: Difficulty[] = ['Easy', 'Easy–Moderate', 'Moderate', 'Hard'];
const LEVEL_INK: Record<string, string> = { Easy: '#15803D', 'Easy–Moderate': '#0F766E', Moderate: '#B45309', Hard: '#B91C1C' };
const DAY3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type ReasonKey = 'easier' | 'sameDate' | 'rated' | 'region' | 'shorter' | 'tougher' | 'popular';
type Reason = { key: ReasonKey; text: string };

const REASON_LOOK: Record<ReasonKey, { icon: keyof typeof Ionicons.glyphMap; light: string; dark: string }> = {
  easier: { icon: 'trending-down', light: '#15803D', dark: '#4ADE80' },
  sameDate: { icon: 'calendar', light: '#B45309', dark: '#FBBF24' },
  rated: { icon: 'star', light: '#B45309', dark: '#FBBF24' },
  region: { icon: 'location', light: '#6D28D9', dark: '#C4B5FD' },
  shorter: { icon: 'time', light: '#1D4ED8', dark: '#93C5FD' },
  tougher: { icon: 'trending-up', light: '#B91C1C', dark: '#F87171' },
  popular: { icon: 'flame', light: '#C2410C', dark: '#FB923C' },
};

/** "2 days" -> 2, "6 hours" -> 0.5, nothing -> null. */
function daysOf(a: any): number | null {
  const d = String(durationOf(a) || '');
  const m = /(\d+(?:\.\d+)?)\s*day/i.exec(d);
  if (m) return Number(m[1]);
  return /hour|hr/i.test(d) ? 0.5 : null;
}
const ymd = (d: Date | null) => (d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : '');
const dayLabel = (d: Date) => `${DAY3[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
const regionKey = (a: any) => String(regionOf(a, true) || '').split(',')[0].trim().toLowerCase();

/** Every reason this trek is worth a look next to `cur`, best first. */
function reasonsFor(a: any, cur: any): Reason[] {
  const out: Reason[] = [];
  const lv = difficultyOf(a), clv = difficultyOf(cur);
  const li = lv ? LEVELS.indexOf(lv) : -1, cli = clv ? LEVELS.indexOf(clv) : -1;
  if (li >= 0 && cli >= 0 && li < cli) out.push({ key: 'easier', text: 'Easier' });
  const d = nextDate(a), cd = nextDate(cur);
  if (d && cd && ymd(d) === ymd(cd)) out.push({ key: 'sameDate', text: 'Same date' });
  const r = ratingOf(a), cr = ratingOf(cur);
  if (r >= 4.3 && reviewsOf(a) >= 5 && r >= cr + 0.2) out.push({ key: 'rated', text: `Rated ${r.toFixed(1)}` });
  const days = daysOf(a), cdays = daysOf(cur);
  if (days != null && cdays != null && days < cdays) out.push({ key: 'shorter', text: days < 1 ? 'Day trek' : `Just ${days} day${days === 1 ? '' : 's'}` });
  const rk = regionKey(a);
  if (rk && rk === regionKey(cur)) {
    const place = String(regionOf(a, true)).split(',')[0];
    out.push({ key: 'region', text: place.length <= 10 ? `Also in ${place}` : 'Same region' });
  }
  if (li >= 0 && cli >= 0 && li > cli) out.push({ key: 'tougher', text: 'Bigger climb' });
  if (reviewsOf(a) >= 20) out.push({ key: 'popular', text: 'Popular' });
  return out;
}

export function SimilarTrekRail({ items, current }: { items: any[]; current: any }) {
  const { themeColors, isDarkMode } = useTheme();
  const dates = useTrekDates(true);

  // Lend each trek (and the one being viewed) its schedule, then give each
  // card one reason, preferring ones no earlier card used, so the row reads
  // as a set of different choices. Cards with a reason come first.
  const cards = useMemo(() => {
    const withDates = (a: any) => ({ ...a, ...(dates[String(a?._id)] || {}), ...(a?.upcomingDates ? { upcomingDates: a.upcomingDates } : {}), ...(a?.weeklySchedule ? { weeklySchedule: a.weeklySchedule } : {}) });
    const cur = withDates(current);
    const used = new Set<ReasonKey>();
    const list = items
      .filter((a) => a?._id && String(a._id) !== String(current?._id))
      .map((a) => ({ a: withDates(a), all: reasonsFor(withDates(a), cur) }))
      .sort((x, y) => (y.all.length ? 1 : 0) - (x.all.length ? 1 : 0));
    return list.map(({ a, all }) => {
      const reason = all.find((r) => !used.has(r.key)) || all[0] || null;
      if (reason) used.add(reason.key);
      return { a, reason };
    });
  }, [items, current, dates]);

  if (!cards.length) return null;
  return (
    <FlatList
      data={cards}
      horizontal
      keyExtractor={(c) => String(c.a._id)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
      snapToInterval={CARD_W + 12}
      decelerationRate="fast"
      renderItem={({ item }) => <Card a={item.a} reason={item.reason} dark={isDarkMode} theme={themeColors} />}
    />
  );
}

function Card({ a, reason, dark, theme }: { a: any; reason: Reason | null; dark: boolean; theme: any }) {
  const img = imgOf(a) || fallbackPhoto(a);
  const lv = difficultyOf(a);
  const days = durationOf(a);
  const d = nextDate(a);
  const price = sellOf(a) > 0 ? listingPriceNow(sellOf(a), a) : null;
  const look = reason ? REASON_LOOK[reason.key] : null;
  const name = nameOf(a);
  return (
    <Pressable
      onPress={() => router.push(`/activity/${a._id}` as any)}
      style={({ pressed }) => [{ width: CARD_W, opacity: pressed ? 0.85 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${name}${reason ? `, ${reason.text}` : ''}${price ? `, ${price}` : ''}`}
    >
      <View style={[s.photo, { backgroundColor: dark ? '#1F2937' : '#E5E7EB' }]}>
        <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        {reason && look ? (
          <View style={[s.tag, { backgroundColor: dark ? 'rgba(10,14,18,0.82)' : 'rgba(255,255,255,0.95)' }]}>
            <Ionicons name={look.icon} size={12} color={dark ? look.dark : look.light} />
            <Text style={[s.tagText, { color: dark ? look.dark : look.light }]} numberOfLines={1}>{reason.text}</Text>
          </View>
        ) : null}
        <HeartButton id={String(a._id)} size={16} style={s.heart} />
      </View>

      <Text style={[s.name, { color: theme.text }]} numberOfLines={2}>{name}</Text>
      <View style={s.meta}>
        {lv ? <View style={[s.dot, { backgroundColor: DIFFICULTY_COLOR[lv] }]} /> : null}
        <Text style={[s.metaText, { color: theme.textSecondary }]} numberOfLines={1}>
          {[days, lv ? <Text key="lv" style={{ color: dark ? DIFFICULTY_COLOR[lv] : LEVEL_INK[lv], fontFamily: fonts.semibold }}>{lv}</Text> : null]
            .filter(Boolean)
            .reduce((acc: any[], x, i) => (i ? [...acc, ' · ', x] : [x]), [])}
        </Text>
      </View>
      <Text style={[s.place, { color: theme.textTertiary }]} numberOfLines={1}>
        {[shortPlace(a), d ? dayLabel(d) : null].filter(Boolean).join(' · ')}
      </Text>
      <View style={s.priceRow}>
        <Text style={[s.price, { color: theme.text }]}>{price || 'See dates'}</Text>
        <View style={[s.go, { backgroundColor: bookColors(dark).bg }]}>
          <Ionicons name="arrow-forward" size={15} color={bookColors(dark).fg} />
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  photo: { width: CARD_W, height: PHOTO_H, borderRadius: 18, overflow: 'hidden' },
  tag: {
    position: 'absolute', left: 8, top: 8, maxWidth: CARD_W - 50, flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999,
  },
  tagText: { fontSize: 11.5, fontFamily: fonts.bold, flexShrink: 1 },
  heart: { position: 'absolute', right: 8, top: 8, width: 32, height: 32, borderRadius: 16 },
  name: { marginTop: 10, fontSize: 15, lineHeight: 19, minHeight: 38, fontFamily: fonts.bold },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  metaText: { fontSize: 12.5, flexShrink: 1 },
  place: { fontSize: 12, marginTop: 3 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  price: { fontSize: 16, fontFamily: fonts.bold },
  go: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
  },
});

// The Holiday packages browse screen's parts: a compact header, round
// destination photos, chips, and wide photo cards whose one dark button is
// Book. Warm cream page by day, as on Monuments.
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';
import { fallbackPhoto } from '../../lib/fallbackPhoto';
import { sizedImageUrl, normalizeImageUrl } from '../../lib/imageUrl';
import { isBlockedPhoto } from '../../data/photoBlocklist';
import { pkgImage, pkgPrice, pkgPlaces, pkgPerks, shortTitle, CoverImage, dateLine } from './HolidayCards';
import { gstNote } from '../../lib/packageTrip';
import { useIsPackageSaved, togglePackageSaved } from '../../lib/savedPackages';

export const TEAL = '#1da599';
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Page and card grounds: warm cream by day, the theme's dark at night. */
export function browseColors(dark: boolean, theme: { background: string; surface: string }) {
  return {
    page: dark ? theme.background : '#F5F5F0',
    card: dark ? theme.surface : '#FFFFFF',
    track: dark ? 'rgba(255,255,255,0.08)' : '#EAEAE3',
    line: dark ? 'rgba(255,255,255,0.12)' : '#E7E5DF',
  };
}

/** "4N · 5D" */
export function lengthLabel(pkg: any) {
  const d = pkg?.duration?.days || 0;
  const n = pkg?.duration?.nights ?? Math.max(0, d - 1);
  return d ? `${n}N · ${d}D` : '';
}

/** The poster name: the country abroad, else the first stop, else the title's lead. */
function posterName(pkg: any) {
  const d = pkg?.destinations?.[0];
  if (d?.country && d.country !== 'India') return d.country;
  return d?.city || d?.name || shortTitle(pkg?.title).split(/[·,]/)[0];
}

function photoOf(pkg: any, width: number) {
  const own = pkgImage(pkg);
  return own ? sizedImageUrl(own, width) : fallbackPhoto(pkg);
}

/* ─── Header ─── */

export function BrowseHeader({ subtitle, topInset, onBack, onGroupTours, onExpert }: {
  subtitle: string; topInset: number; onBack: () => void; onGroupTours: () => void; onExpert: () => void;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const c = browseColors(isDarkMode, themeColors);
  return (
    <View style={[s.head, { paddingTop: topInset + 10 }]}>
      <Pressable onPress={onBack} style={[s.round, { backgroundColor: c.card, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
        <Ionicons name="chevron-back" size={22} color={themeColors.text} />
      </Pressable>
      <View style={s.headText}>
        <Text style={[s.headTitle, { color: themeColors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>Holiday packages</Text>
        <Text style={[s.headSub, { color: themeColors.textSecondary }]} numberOfLines={1}>{subtitle}</Text>
      </View>
      <Pressable onPress={onExpert} style={[s.round, { backgroundColor: '#16A34A', borderColor: '#16A34A' }]} accessibilityRole="button" accessibilityLabel="Talk to an expert on WhatsApp" hitSlop={4}>
        <Ionicons name="logo-whatsapp" size={21} color="#fff" />
      </Pressable>
      <Pressable onPress={onGroupTours} style={[s.round, { backgroundColor: c.card, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Group tours" hitSlop={6}>
        <Ionicons name="people-outline" size={20} color={themeColors.text} />
      </Pressable>
    </View>
  );
}

/* ─── Destinations ─── */

export type Destination = { name: string; photo: string; wide: string; from: number; pkg: any };

// The place card's photo: one of the trip's own photos that isn't its cover,
// so the big card never repeats the cover on the trip card below it.
function placePhoto(pkg: any, width: number) {
  const cover = pkgImage(pkg);
  const other = (pkg?.images || [])
    .map((i: any) => i?.url)
    .find((u: string) => u && !isBlockedPhoto(u, pkg?._id) && normalizeImageUrl(u) !== cover);
  return other ? sizedImageUrl(normalizeImageUrl(other), width) : photoOf(pkg, width);
}

/** Up to `max` places, each with a photo and its lowest price in the pool. */
export function pickDestinations(pool: any[], max = 10): Destination[] {
  const byName = new Map<string, Destination>();
  for (const p of pool) {
    const name = posterName(p);
    if (!name) continue;
    const key = name.toLowerCase();
    const price = pkgPrice(p).price || 0;
    const cur = byName.get(key);
    if (!cur) {
      if (!pkgImage(p)) continue;
      if (byName.size >= max) continue;
      byName.set(key, { name, photo: photoOf(p, CIRCLE), wide: placePhoto(p, 360), from: price, pkg: p });
    } else if (price && (!cur.from || price < cur.from)) {
      cur.from = price;
    }
  }
  return [...byName.values()];
}

const CIRCLE = 72;

/** Round photos of places, like stories: tap one to see its holidays. */
export function DestinationCircles({ items, selected, onPick }: {
  items: Destination[]; selected?: string; onPick: (d: Destination) => void;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const bk = bookColors(isDarkMode);
  const c = browseColors(isDarkMode, themeColors);
  const sel = selected?.trim().toLowerCase();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.circleRow}>
      {items.length
        ? items.map((d) => {
            const on = sel === d.name.toLowerCase();
            return (
              <Pressable
                key={d.name}
                onPress={() => onPick(d)}
                style={({ pressed }) => [s.circleItem, { opacity: pressed ? 0.85 : 1 }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${d.name}${d.from ? `, from ${inr(d.from)}` : ''}`}
              >
                {/* Every place gets a teal ring, like stories; the picked one a thicker dark ring. */}
                <View style={[s.circleRing, { borderColor: on ? bk.bg : TEAL, borderWidth: on ? 3 : 2 }]}>
                  <CoverImage uri={d.photo} style={s.circlePhoto} transition={120} cachePolicy="memory-disk" recyclingKey={d.name} />
                </View>
                <Text style={[s.circleName, { color: themeColors.text, fontFamily: on ? fonts.extrabold : fonts.bold }]} numberOfLines={1}>{d.name}</Text>
                {d.from ? <Text style={[s.circleFrom, { color: themeColors.textSecondary }]} numberOfLines={1}>from {inr(d.from)}</Text> : null}
              </Pressable>
            );
          })
        : [0, 1, 2, 3, 4].map((k) => (
            <View key={k} style={s.circleItem}>
              <View style={[s.circleRing, { borderWidth: 0 }]}><View style={[s.circlePhoto, { backgroundColor: c.track }]} /></View>
              <View style={[s.bone, { width: 52, marginTop: 8, backgroundColor: c.track }]} />
            </View>
          ))}
    </ScrollView>
  );
}

/** Big swipeable photo cards of places, like the monuments "Top picks". */
export function DestinationRail({ items, selected, onPick }: {
  items: Destination[]; selected?: string; onPick: (d: Destination) => void;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const c = browseColors(isDarkMode, themeColors);
  const { width } = useWindowDimensions();
  const cardW = Math.min(300, Math.round(width * 0.66));
  const cardH = Math.round(cardW * 0.66);
  const sel = selected?.trim().toLowerCase();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={cardW + 12}
      snapToAlignment="start"
      decelerationRate="fast"
      contentContainerStyle={s.railRow}
    >
      {items.length
        ? items.map((d) => {
            const on = sel === d.name.toLowerCase();
            return (
              <Pressable
                key={d.name}
                onPress={() => onPick(d)}
                style={({ pressed }) => [s.railCard, { width: cardW, height: cardH, backgroundColor: c.track, opacity: pressed ? 0.9 : 1 }, on && { borderWidth: 3, borderColor: TEAL }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${d.name}${d.from ? `, from ${inr(d.from)}` : ''}`}
              >
                <CoverImage uri={d.wide} style={StyleSheet.absoluteFill} transition={150} cachePolicy="memory-disk" recyclingKey={`rail-${d.name}`} />
                <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
                {d.from ? (
                  <View style={s.railPrice}>
                    <Text style={s.railPriceText}>from {inr(d.from)}</Text>
                  </View>
                ) : null}
                {on ? (
                  <View style={s.railTick}><Ionicons name="checkmark" size={15} color="#fff" /></View>
                ) : null}
                <View style={s.railFoot}>
                  <Text style={s.railName} numberOfLines={1}>{d.name}</Text>
                </View>
              </Pressable>
            );
          })
        : [0, 1].map((k) => <View key={k} style={[s.railCard, { width: cardW, height: cardH, backgroundColor: c.track }]} />)}
    </ScrollView>
  );
}

/* ─── Deal cards ─── */

export type Offer = {
  key: string; label: string; query: string; kind: 'India' | 'International';
  count: number; from: number; save: number; nights: [number, number]; photo: string;
};

const SHORT: Record<string, string> = { 'Andaman & Nicobar Islands': 'Andaman', Indonesia: 'Bali' };

/** One card per country abroad (per state in India), built from real
 *  packages: the lowest price, the biggest saving, how many trips. */
export function buildOffers(pool: any[], kind: 'India' | 'International', max = 5): Offer[] {
  const groups = new Map<string, Offer>();
  for (const p of pool) {
    const d = p?.destinations?.[0];
    const name = kind === 'International' ? d?.country : d?.state || d?.city;
    if (!name || (kind === 'International' && name === 'India')) continue;
    const { price, mrp } = pkgPrice(p);
    const save = mrp && price ? mrp - price : 0;
    const n = p?.duration?.nights ?? Math.max(0, (p?.duration?.days || 1) - 1);
    let g = groups.get(name);
    if (!g) {
      g = { key: `${kind}-${name}`, label: SHORT[name] || name, query: name, kind, count: 0, from: 0, save: 0, nights: [n, n], photo: '' };
      groups.set(name, g);
    }
    g.count += 1;
    if (price && (!g.from || price < g.from)) g.from = price;
    if (save > g.save) g.save = save;
    g.nights = [Math.min(g.nights[0], n), Math.max(g.nights[1], n)];
    if (!g.photo && pkgImage(p)) g.photo = photoOf(p, 340);
  }
  return [...groups.values()]
    .filter((g) => g.photo && g.from)
    .sort((a, b) => b.count - a.count || b.save - a.save)
    .slice(0, max);
}

/** Grey stand-in for a list card while the first page loads. */
export function RowSkeleton() {
  const { isDarkMode, themeColors } = useTheme();
  const c = browseColors(isDarkMode, themeColors);
  return (
    <View style={[s.card, { backgroundColor: c.card }]}>
      <View style={[s.cardPhoto, { backgroundColor: c.track }]} />
      <View style={[s.cardBody, { gap: 10 }]}>
        <View style={[s.bone, { width: '80%', height: 16, backgroundColor: c.track }]} />
        <View style={[s.bone, { width: '55%', backgroundColor: c.track }]} />
        <View style={[s.bone, { width: '35%', height: 20, backgroundColor: c.track }]} />
      </View>
    </View>
  );
}

/* ─── Chip ─── */

export function Chip({ label, icon, on, onPress, caret, a11yLabel, grow }: {
  label: string; icon?: keyof typeof Ionicons.glyphMap; on?: boolean; onPress: () => void; caret?: boolean;
  /** Share the row's width with the other growing chips. */
  grow?: boolean;
  /** Spoken label when the visible one is short (e.g. a heart and "2"). */
  a11yLabel?: string;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const bk = bookColors(isDarkMode);
  const c = browseColors(isDarkMode, themeColors);
  const fg = on ? bk.fg : themeColors.text;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.chip, grow && s.chipGrow, { backgroundColor: on ? bk.bg : c.card, borderColor: on ? bk.bg : c.line, opacity: pressed ? 0.85 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ selected: !!on }}
    >
      {icon ? <Ionicons name={icon} size={15} color={fg} /> : null}
      <Text style={[s.chipText, { color: fg }]} numberOfLines={1}>{label}</Text>
      {/* A picked chip is already dark and plainly tappable; its arrow would only cost label room. */}
      {caret && !(grow && on) ? <Ionicons name="chevron-down" size={14} color={fg} /> : null}
    </Pressable>
  );
}

/* ─── List card: a wide photo, then the facts and Book ─── */

export function PackageRow({ pkg, onPress, compareOn, onCompare, cover }: {
  pkg: any; onPress: () => void; compareOn?: boolean; onCompare?: () => void;
  /** This card's photo from uniqueCovers, so the list never repeats one. */
  cover?: string;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const bk = bookColors(isDarkMode);
  const c = browseColors(isDarkMode, themeColors);
  const own = cover || pkgImage(pkg);
  const [failed, setFailed] = useState<string | null>(null);
  const img = own && own !== failed ? sizedImageUrl(own, 360) : fallbackPhoto(pkg);
  const { price, mrp } = pkgPrice(pkg);
  const save = mrp && price ? mrp - price : 0;
  const rating = pkg?.rating?.average || 0;
  const count = pkg?.rating?.count || 0;
  const perks = pkgPerks(pkg).map((p) => p.label).join(' · ');
  const len = lengthLabel(pkg);
  const title = shortTitle(pkg.title);
  const when = dateLine(pkg);
  const saved = useIsPackageSaved(pkg?._id);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.card, { backgroundColor: c.card, opacity: pressed ? 0.95 : 1, transform: [{ scale: pressed ? 0.995 : 1 }] }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}${len ? `, ${len}` : ''}${price ? `, ${inr(price)} per person` : ''}. See details`}
    >
      <View style={[s.cardPhoto, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
        <CoverImage uri={img} style={StyleSheet.absoluteFill} transition={150} cachePolicy="memory-disk" recyclingKey={pkg._id} onError={() => own && setFailed(own)} />
        <LinearGradient colors={['rgba(0,0,0,0.28)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.45)']} locations={[0, 0.3, 0.65, 1]} style={StyleSheet.absoluteFill} />
        {len ? <View style={s.photoPill}><Ionicons name="moon" size={11} color="#111827" /><Text style={s.photoPillText}>{len}</Text></View> : null}
        {save > 0 ? <View style={s.offTag}><Text style={s.offText}>{inr(save)} OFF</Text></View> : null}
        <Pressable
          onPress={() => togglePackageSaved(pkg._id)}
          hitSlop={8}
          style={s.heart}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? 'Remove from saved' : 'Save trip'}
        >
          <Ionicons name={saved ? 'heart' : 'heart-outline'} size={19} color={saved ? '#E11D48' : '#111827'} />
        </Pressable>
        {onCompare ? (
          <Pressable
            onPress={onCompare}
            hitSlop={8}
            style={[s.compare, compareOn && { backgroundColor: TEAL }]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!compareOn }}
            accessibilityLabel="Compare"
          >
            <Ionicons name={compareOn ? 'checkmark' : 'git-compare-outline'} size={17} color={compareOn ? '#fff' : '#111827'} />
          </Pressable>
        ) : null}
      </View>

      <View style={s.cardBody}>
        <View style={s.titleRow}>
          <Text style={[s.cardTitle, { color: themeColors.text }]} numberOfLines={2}>{title}</Text>
          {count > 0 && rating > 0 ? (
            <View style={s.rating}>
              <Ionicons name="star" size={13} color="#F59E0B" />
              <Text style={[s.ratingText, { color: themeColors.text }]}>{rating.toFixed(1)}</Text>
              <Text style={[s.ratingCount, { color: themeColors.textSecondary }]}>({count})</Text>
            </View>
          ) : null}
        </View>
        <Text style={[s.cardPlaces, { color: themeColors.textSecondary }]} numberOfLines={1}>{pkgPlaces(pkg)}</Text>
        {perks ? <Text style={[s.cardPerks, { color: isDarkMode ? '#5EEAD4' : '#0F766E' }]} numberOfLines={1}>{perks}</Text> : null}
        {when ? (
          <View style={s.when}>
            <Ionicons name="calendar-outline" size={14} color={themeColors.textSecondary} />
            <Text style={[s.whenText, { color: themeColors.text }]} numberOfLines={1}>{when}</Text>
          </View>
        ) : null}
        <View style={[s.cardFoot, { borderTopColor: c.line }]}>
          <View style={{ flex: 1 }}>
            {price ? (
              <>
                {mrp ? <Text style={[s.mrp, { color: themeColors.textTertiary }]}>{inr(mrp)}</Text> : null}
                <Text style={[s.price, { color: themeColors.text }]}>
                  {inr(price)}<Text style={[s.per, { color: themeColors.textSecondary }]}> / person</Text>
                </Text>
                <Text style={[s.per, { color: themeColors.textSecondary }]}>{gstNote(pkgPrice(pkg).gst)}</Text>
              </>
            ) : (
              <Text style={[s.per, { color: themeColors.textSecondary }]}>Price on request</Text>
            )}
          </View>
          <View style={[s.book, { backgroundColor: bk.bg }]}>
            <Text style={[s.bookText, { color: bk.fg }]}>Book</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headText: { flex: 1, minWidth: 0 },
  headTitle: { fontSize: 22, lineHeight: 27, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  headSub: { fontSize: 13, fontFamily: fonts.medium, marginTop: 1 },

  circleRow: { paddingHorizontal: 12, gap: 4 },
  railRow: { paddingHorizontal: 16, gap: 12 },
  railCard: { borderRadius: 20, overflow: 'hidden' },
  railPrice: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  railPriceText: { color: '#111827', fontSize: 12, fontFamily: fonts.extrabold },
  railTick: { position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: 13, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center' },
  railFoot: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  railName: { color: '#fff', fontSize: 20, fontFamily: fonts.extrabold },
  circleItem: { width: CIRCLE + 22, alignItems: 'center' },
  circleRing: { width: CIRCLE + 8, height: CIRCLE + 8, borderRadius: (CIRCLE + 8) / 2, alignItems: 'center', justifyContent: 'center' },
  circlePhoto: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2 },
  circleName: { fontSize: 12.5, marginTop: 6, maxWidth: CIRCLE + 22 },
  circleFrom: { fontSize: 11.5, fontFamily: fonts.medium, marginTop: 1 },
  bone: { height: 12, borderRadius: 6 },

  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  // Stretch into spare room, never squeeze below the label's own width.
  chipGrow: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 12, gap: 5 },
  chipText: { fontSize: 14, fontFamily: fonts.semibold },

  card: {
    borderRadius: 22, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  cardPhoto: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
  photoPill: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  photoPillText: { color: '#111827', fontSize: 12, fontFamily: fonts.extrabold },
  offTag: { position: 'absolute', left: 12, bottom: 12, backgroundColor: '#16A34A', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  offText: { color: '#fff', fontSize: 12, fontFamily: fonts.extrabold, letterSpacing: 0.3 },
  heart: { position: 'absolute', top: 10, right: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  whenText: { fontSize: 13.5, fontFamily: fonts.semibold, flexShrink: 1 },
  compare: { position: 'absolute', top: 10, right: 54, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  cardBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { flex: 1, fontSize: 17, lineHeight: 22, fontFamily: fonts.extrabold, letterSpacing: -0.2 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingTop: 2 },
  ratingText: { fontSize: 13, fontFamily: fonts.bold },
  ratingCount: { fontSize: 12, fontFamily: fonts.medium },
  cardPlaces: { fontSize: 13, fontFamily: fonts.medium, marginTop: 4 },
  cardPerks: { fontSize: 13, fontFamily: fonts.semibold, marginTop: 4 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  mrp: { fontSize: 11.5, fontFamily: fonts.medium, textDecorationLine: 'line-through' },
  price: { fontSize: 20, fontFamily: fonts.extrabold },
  per: { fontSize: 12, fontFamily: fonts.medium },
  book: { height: 44, paddingHorizontal: 22, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  bookText: { fontSize: 14, fontFamily: fonts.extrabold },
});

// Themed Things-to-Do pages for every category that has no layout of its own
// (Nightlife, Food, Photo Tours, Markets and Tours do). Each family of
// categories gets its own world — palette, type, hero copy, quick filters and
// a card built for it:
//   heritage  — museum ivory & oxblood, arch-topped photos, an entry stub
//   spiritual — saffron & sandalwood, the same arch, calmer
//   wildlife  — field-guide olive & khaki, journal cards with a tag strip
//   parks     — candy pop, "admit one" ticket cards
//   action    — dark with neon lime, big uppercase posters
//   water     — ocean navy & turquoise, wave-edged cards
//   wellness  — sage & sand, soft airy cards
//   transit   — a departure board: navy & yellow rows
//   fresh     — the five group pages, clean modern cards with sub-chips
// Every figure on a card is the partner's own: rating, reviews, city, duration
// and price. Quick filters match words in the listing's own title.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { activityMarketplaceAPI } from '@prayana/shared-services';
import { listingPriceNow } from '../../lib/exchangeRates';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Platform, Dimensions } from 'react-native';
import { SkeletonCardGrid } from '../ui/Skeleton';
import { ScrollView } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { FULL_W, RAIL_GAP, RAIL_PAD, usePairSnap } from '../../lib/railLayout';
import { fallbackPhoto } from '../../lib/fallbackPhoto';
import { coverPhotoFor } from '../../lib/coverPhotos';
import { TicketTear } from '../ui/TicketTear';
import { trekArtFor, trekLocalArt } from '../../lib/trekArt';
import { posterName, isTrekking, regionOf, scheduleLine, inclusions, type Inclusion } from '../../lib/trekPoster';
import { useSeats } from '../../lib/seats';
import { HeartButton } from '../ui/HeartButton';
import { CardVideo } from '../home/HomeRails';
import { useHeroVideoAllowed } from '../../lib/videoPolicy';
import { difficultyOf, DIFFICULTY_COLOR, isEasyish, isModerateish, isHard } from '../../lib/trekDifficulty';
import { fonts } from '@prayana/shared-ui';

type Icon = keyof typeof Ionicons.glyphMap;
const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });

/* ─── data helpers (shared with the other category views) ─── */

const SYMBOLS: Record<string, string> = {
  INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$', THB: '฿',
  AUD: 'A$', JPY: '¥', MYR: 'RM ', IDR: 'Rp ', CHF: 'CHF ', CAD: 'C$', HUF: 'HUF ',
};
const cleanTitle = (t = '') => t.replace(/^[^\p{L}\p{N}]+/u, '').trim();
export const titleOf = (a: any) => cleanTitle(a.name || a.title || '');
export const imgOf = (a: any): string | null => coverPhotoFor(a) || a.images?.[0]?.url || a.images?.[0] || a.heroImage || null;
const cityOf = (a: any): string => {
  const c = a.location?.city || a.externalData?.city?.name || '';
  return /^[A-Z0-9]{4}\+[A-Z0-9]{2,}/.test(c) ? '' : c;
};
export const ratingOf = (a: any) => Number(a.rating?.average ?? a.rating ?? 0) || 0;
export const reviewsOf = (a: any) => Number(a.rating?.count ?? a.reviewCount ?? 0) || 0;
export const durationOf = (a: any): string | null => {
  const d = a.duration?.label || a.duration?.display || (a.duration?.value ? `${a.duration.value} ${a.duration.unit || 'hours'}` : null);
  return d ? String(d).replace(/^1 (hour|day|minute)s\b/i, '1 $1') : null;
};
const instantOf = (a: any) => (typeof a.instantBooking === 'boolean' ? a.instantBooking : !!a.instantBooking?.enabled);
export const priceOf = (a: any): string | null => {
  const p = a.platformSellingPrice ?? a.pricing?.basePrice ?? a.price ?? null;
  if (p == null || !(Number(p) > 0)) return null;
  const code = String(a.pricing?.currency || a.currency || 'INR').toUpperCase();
  return listingPriceNow(Number(p), a);
};
const kOf = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`);
const open = (a: any) => a?._id && router.push(`/activity/${a._id}` as any);
/** Ranked by rating, weighted by how many people rated it. */
export const score = (a: any) => ratingOf(a) * Math.log10(reviewsOf(a) + 10);

/* ─── themes ─── */

export type ThemeKey = 'heritage' | 'spiritual' | 'wildlife' | 'parks' | 'action' | 'water' | 'wellness' | 'transit' | 'fresh';
type Card = 'arch' | 'pass' | 'journal' | 'ticket' | 'poster' | 'wave' | 'soft' | 'board' | 'fresh';

type Theme = {
  card: Card;
  bg: string; surface: string; ink: string; muted: string; accent: string; accent2: string; line: string;
  heroGrad: [string, string, string];
  eyebrow: string; icon: Icon;
  headline: [string, string];          // "Walk through", "centuries"
  spotlight: string; listTitle: string;
  serif?: boolean; upper?: boolean; dark?: boolean;
  /** `match` tests the title; `pred`, when given, tests the whole listing instead. */
  filters: { label: string; icon: Icon; match: RegExp; pred?: (a: any) => boolean }[];
};

export const THEMES: Record<ThemeKey, Theme> = {
  heritage: {
    card: 'pass', bg: '#F8F3EA', surface: '#FFFDF8', ink: '#2B1A12', muted: '#8A7360', accent: '#7A2E1D', accent2: '#C89B3C', line: 'rgba(122,46,29,0.14)',
    heroGrad: ['rgba(43,26,18,0.35)', 'rgba(43,26,18,0.2)', 'rgba(43,26,18,0.9)'],
    eyebrow: 'HERITAGE & HISTORY', icon: 'business', headline: ['Walk through', 'centuries'], serif: true,
    spotlight: 'Landmarks not to miss', listTitle: 'All entries & walks',
    filters: [
      { label: 'Forts & palaces', icon: 'business', match: /fort|palace|castle|quinta|citadel/i },
      { label: 'Museums', icon: 'easel', match: /museum|gallery|louvre|vatican/i },
      { label: 'Old towns', icon: 'map', match: /old town|old city|walk|quarter|heritage/i },
      { label: 'Towers & views', icon: 'eye', match: /tower|observatory|view|top/i },
      { label: 'Culture & shows', icon: 'musical-notes', match: /dance|show|culture|festival|pottery|craft/i },
    ],
  },
  spiritual: {
    card: 'arch', bg: '#FFF7EC', surface: '#FFFFFF', ink: '#3A1C05', muted: '#93765A', accent: '#C2410C', accent2: '#E9A23B', line: 'rgba(194,65,12,0.14)',
    heroGrad: ['rgba(58,28,5,0.3)', 'rgba(58,28,5,0.15)', 'rgba(58,28,5,0.88)'],
    eyebrow: 'TEMPLES & RETREATS', icon: 'flower', headline: ['Find a little', 'stillness'], serif: true,
    spotlight: 'Sacred places loved by travellers', listTitle: 'All visits & retreats',
    filters: [
      { label: 'Temples', icon: 'flower', match: /temple|mandir|shrine|pagoda/i },
      { label: 'Monasteries', icon: 'home', match: /monastery|abbey|church|cathedral|basilica|mosque/i },
      { label: 'Retreats', icon: 'leaf', match: /retreat|ashram|meditation|yoga/i },
      { label: 'City passes', icon: 'card', match: /card|pass/i },
    ],
  },
  wildlife: {
    card: 'journal', bg: '#F1EEE2', surface: '#FBF9F1', ink: '#1F2614', muted: '#76765E', accent: '#3F5A1E', accent2: '#E0A100', line: 'rgba(63,90,30,0.15)',
    heroGrad: ['rgba(20,28,10,0.35)', 'rgba(20,28,10,0.15)', 'rgba(20,28,10,0.9)'],
    eyebrow: 'WILDLIFE & SAFARI', icon: 'paw', headline: ['Into the', 'wild'],
    spotlight: 'Top sightings', listTitle: 'All safaris & nature trips',
    filters: [
      { label: 'Safaris', icon: 'car-sport', match: /safari|jeep|game drive|national park|reserve/i },
      { label: 'Forests & treks', icon: 'leaf', match: /trek|forest|hill|peak|ghat|waterfall/i },
      { label: 'Birds', icon: 'logo-twitter', match: /bird/i },
      { label: 'Marine life', icon: 'fish', match: /dolphin|whale|marine|snorkel|reef|aquarium/i },
      { label: 'Zoos & parks', icon: 'paw', match: /zoo|park|sanctuary/i },
    ],
  },
  parks: {
    card: 'ticket', bg: '#FFF4FA', surface: '#FFFFFF', ink: '#2A0A3A', muted: '#8B6E99', accent: '#E8287B', accent2: '#7C3AED', line: 'rgba(124,58,237,0.14)',
    heroGrad: ['rgba(124,58,237,0.35)', 'rgba(232,40,123,0.15)', 'rgba(42,10,58,0.88)'],
    eyebrow: 'THEME PARKS', icon: 'happy', headline: ['Screams, rides &', 'pure fun'],
    spotlight: 'Fan favourites', listTitle: 'All park tickets',
    filters: [
      { label: 'Disney & Universal', icon: 'sparkles', match: /disney|universal|warner|legoland/i },
      { label: 'Water parks', icon: 'water', match: /water ?park|aquaventure|wild wadi|splash/i },
      { label: 'Indoor & VR', icon: 'game-controller', match: /indoor|img|vr|virtual|museum of/i },
      { label: 'Combo tickets', icon: 'pricetags', match: /combo|\+|pass/i },
    ],
  },
  action: {
    card: 'poster', bg: '#0E1116', surface: '#171B22', ink: '#F4F6F8', muted: '#8A93A3', accent: '#F97316', accent2: '#FF6B2C', line: 'rgba(255,255,255,0.08)',
    heroGrad: ['rgba(0,0,0,0.4)', 'rgba(0,0,0,0.2)', '#0E1116'],
    eyebrow: 'ADVENTURE', icon: 'flash', headline: ['Go big.', 'Go wild.'], upper: true, dark: true,
    spotlight: 'Biggest thrills', listTitle: 'All adventures',
    filters: [
      { label: 'Treks', icon: 'trail-sign', match: /trek|hike|peak|summit|climb/i },
      // Difficulty (lib/trekDifficulty): "Easy" also shows Easy–Moderate, as does "Moderate".
      { label: 'Easy', icon: 'leaf', match: /$^/, pred: (a: any) => isEasyish(difficultyOf(a)) },
      { label: 'Moderate', icon: 'trending-up', match: /$^/, pred: (a: any) => isModerateish(difficultyOf(a)) },
      { label: 'Hard', icon: 'flame', match: /$^/, pred: (a: any) => isHard(difficultyOf(a)) },
      { label: 'Rafting', icon: 'boat', match: /raft/i },
      { label: 'Paragliding', icon: 'airplane', match: /paraglid|skydiv|zipline|bungee|flying fox/i },
      { label: 'Camping', icon: 'bonfire', match: /camp|tent|night/i },
      { label: 'Waterfalls', icon: 'water', match: /waterfall|falls/i },
    ],
  },
  water: {
    card: 'wave', bg: '#F0F9FC', surface: '#FFFFFF', ink: '#082F49', muted: '#5C7C8F', accent: '#0891B2', accent2: '#0E3A5F', line: 'rgba(8,145,178,0.15)',
    heroGrad: ['rgba(8,47,73,0.35)', 'rgba(8,47,73,0.15)', 'rgba(8,47,73,0.9)'],
    eyebrow: 'WATER & CRUISES', icon: 'water', headline: ['Dive in,', 'set sail'],
    spotlight: 'Making waves', listTitle: 'All water experiences',
    filters: [
      { label: 'Scuba & snorkel', icon: 'fish', match: /scuba|snorkel|dive|diving/i },
      { label: 'Cruises', icon: 'boat', match: /cruise|yacht|dhow|boat|sail/i },
      { label: 'Rafting & kayak', icon: 'water', match: /raft|kayak|canoe|paddle/i },
      { label: 'Beaches', icon: 'sunny', match: /beach|island|coast|goa|andaman/i },
    ],
  },
  wellness: {
    card: 'soft', bg: '#F2F5EF', surface: '#FFFFFF', ink: '#1E2F25', muted: '#7A8A7E', accent: '#2F6B4F', accent2: '#C9A97A', line: 'rgba(47,107,79,0.12)',
    heroGrad: ['rgba(30,47,37,0.25)', 'rgba(30,47,37,0.1)', 'rgba(30,47,37,0.85)'],
    eyebrow: 'WELLNESS & SPA', icon: 'leaf', headline: ['Slow down,', 'feel better'], serif: true,
    spotlight: 'Most relaxing picks', listTitle: 'All wellness experiences',
    filters: [
      { label: 'Spa & baths', icon: 'water', match: /spa|bath|thermal|hammam|onsen|massage/i },
      { label: 'Yoga', icon: 'body', match: /yoga/i },
      { label: 'Ayurveda', icon: 'leaf', match: /ayurved/i },
      { label: 'Meditation', icon: 'flower', match: /meditat|retreat|mindful/i },
    ],
  },
  transit: {
    card: 'board', bg: '#F4F6FA', surface: '#FFFFFF', ink: '#0B2545', muted: '#6B7A90', accent: '#0B2545', accent2: '#FFC72C', line: 'rgba(11,37,69,0.1)',
    heroGrad: ['rgba(11,37,69,0.45)', 'rgba(11,37,69,0.25)', 'rgba(11,37,69,0.92)'],
    eyebrow: 'TRANSPORT & TRANSFERS', icon: 'car', headline: ['Get there', 'without the hassle'],
    spotlight: 'Most booked rides', listTitle: 'All transfers & passes',
    filters: [
      { label: 'Airport', icon: 'airplane', match: /airport|terminal/i },
      { label: 'Private', icon: 'car', match: /private/i },
      { label: 'Shared', icon: 'people', match: /shared|shuttle|bus/i },
      { label: 'Rail', icon: 'train', match: /rail|train|metro|tram/i },
    ],
  },
  fresh: {
    card: 'fresh', bg: '#FAFAFB', surface: '#FFFFFF', ink: '#111827', muted: '#6B7280', accent: '#FF5A3C', accent2: '#111827', line: 'rgba(17,24,39,0.08)',
    heroGrad: ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.85)'],
    eyebrow: 'THINGS TO DO', icon: 'compass', headline: ['', ''],
    spotlight: 'Top picks', listTitle: 'All experiences',
    filters: [],
  },
};

/** Which theme a category or group page uses. */
export function themeFor(categoryFilter: string, kind: 'group' | 'category'): ThemeKey {
  if (kind === 'group') return 'fresh';
  switch (categoryFilter) {
    case 'Cultural': case 'Historical': return 'heritage';
    case 'Spiritual': return 'spiritual';
    case 'Wildlife': return 'wildlife';
    case 'Theme Parks': return 'parks';
    case 'Adventure': case 'Trekking': case 'Sports & Recreation': return 'action';
    case 'Water Sports': return 'water';
    case 'Wellness': return 'wellness';
    case 'Transport': return 'transit';
    default: return 'fresh';
  }
}

/* ─── small pieces ─── */

function Rating({ a, t, onPhoto }: { a: any; t: Theme; onPhoto?: boolean }) {
  const r = ratingOf(a);
  if (!r) return null;
  const n = reviewsOf(a);
  return (
    <View style={[s.rating, onPhoto ? s.ratingPhoto : { backgroundColor: t.dark ? 'rgba(255,255,255,0.06)' : `${t.accent2}22` }]}>
      <Ionicons name="star" size={11} color={t.dark ? t.accent : '#F59E0B'} />
      <Text style={[s.ratingText, { color: onPhoto ? '#fff' : t.ink }]}>{r.toFixed(1)}</Text>
      {n ? <Text style={[s.ratingCount, { color: onPhoto ? 'rgba(255,255,255,0.8)' : t.muted }]}>({kOf(n)})</Text> : null}
    </View>
  );
}

function Meta({ a, t, light }: { a: any; t: Theme; light?: boolean }) {
  const city = cityOf(a);
  const dur = durationOf(a);
  const c = light ? 'rgba(255,255,255,0.9)' : t.muted;
  const ic = light ? '#fff' : t.accent;
  return (
    <View style={s.metaRow}>
      {city ? <View style={s.meta}><Ionicons name="location" size={12} color={ic} /><Text style={[s.metaText, { color: c }]} numberOfLines={1}>{city}</Text></View> : null}
      {dur ? <View style={s.meta}><Ionicons name="time-outline" size={12} color={ic} /><Text style={[s.metaText, { color: c }]}>{dur}</Text></View> : null}
    </View>
  );
}

function Price({ a, t, big }: { a: any; t: Theme; big?: boolean }) {
  const p = priceOf(a);
  if (!p) return null;
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Text style={[s.from, { color: t.muted }]}>From</Text>
      <Text style={[s.price, big && { fontSize: 21 }, { color: t.ink }]}>{p}</Text>
    </View>
  );
}

function Photo({ a, style, children, art }: { a: any; style: any; children?: React.ReactNode; art?: string | number | null }) {
  // A bundled still (a require() number) needs no URL handling.
  const local = typeof art === 'number' ? art : null;
  const own = (typeof art === 'string' ? art : null) || imgOf(a);
  const [failed, setFailed] = useState<string | null>(null);
  const src = own && own !== failed ? own : fallbackPhoto(a);
  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: '#d6d3d1' }]}>
      {local || src ? <Image source={local ?? { uri: src! }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" onError={() => !local && own && setFailed(own)} /> : null}
      {children}
    </View>
  );
}

/* ─── cards ─── */

function ArchCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.archCard, { backgroundColor: t.surface, borderColor: t.line }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={s.archImg}>
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} style={StyleSheet.absoluteFill} />
        {/* Low on the photo: the arch's curve would clip a top corner badge. */}
        {instantOf(a) ? <View style={[s.pill, s.pillLow, { backgroundColor: t.accent }]}><Ionicons name="flash" size={10} color="#fff" /><Text style={s.pillText}>Instant entry</Text></View> : null}
      </Photo>
      <View style={s.archBody}>
        <Meta a={a} t={t} />
        <Text style={[s.archTitle, { color: t.ink, fontFamily: t.serif ? SERIF : undefined }]} numberOfLines={2}>{titleOf(a)}</Text>
        {/* The entry stub: a dashed tear above rating and price. */}
        <View style={[s.stubLine, { borderColor: t.line }]} />
        <View style={s.footRow}>
          <Rating a={a} t={t} />
          <View style={{ flex: 1 }} />
          <Price a={a} t={t} />
        </View>
      </View>
    </Pressable>
  );
}

/**
 * An entry pass: photo on the left, the place's name and the ticket details on
 * the right, a perforated edge between them. Heritage and forts used the big
 * arch card, one per screen; this shows three or four.
 */
function PassCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable
      onPress={() => open(a)}
      style={({ pressed }) => [s.passCard, { backgroundColor: t.surface, borderColor: t.line }, pressed && s.pressed]}
      accessibilityRole="button"
      accessibilityLabel={titleOf(a)}
    >
      <Photo a={a} style={s.passImg}>
        {instantOf(a) ? (
          <View style={[s.pill, s.passPill, { backgroundColor: t.accent }]}>
            <Ionicons name="flash" size={9} color="#fff" />
            <Text style={[s.pillText, { fontSize: 9.5 }]}>Instant</Text>
          </View>
        ) : null}
      </Photo>
      {/* The tear between photo and stub. */}
      <View style={[s.passTear, { borderColor: t.line }]}>
        <View style={[s.passNotch, { top: -7, backgroundColor: t.bg, borderColor: t.line }]} />
        <View style={[s.passNotch, { bottom: -7, backgroundColor: t.bg, borderColor: t.line }]} />
      </View>
      <View style={s.passBody}>
        <Text style={[s.passTitle, { color: t.ink, fontFamily: t.serif ? SERIF : undefined }]} numberOfLines={2}>{titleOf(a)}</Text>
        <Meta a={a} t={t} />
        <View style={s.passFoot}>
          <Rating a={a} t={t} />
          <View style={{ flex: 1 }} />
          {priceOf(a) ? (
            <Text style={[s.passPrice, { color: t.accent }]}>
              <Text style={[s.from, { color: t.muted }]}>from </Text>{priceOf(a)}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function JournalCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.journal, { backgroundColor: t.surface, borderColor: t.line }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={s.journalImg}>
        <View style={[s.tape, { backgroundColor: `${t.accent2}cc` }]} />
      </Photo>
      <View style={s.journalBody}>
        <View style={[s.fieldTag, { borderColor: t.accent }]}>
          <Ionicons name="compass-outline" size={11} color={t.accent} />
          <Text style={[s.fieldTagText, { color: t.accent }]} numberOfLines={1}>{(cityOf(a) || 'Field trip').toUpperCase()}</Text>
        </View>
        <Text style={[s.journalTitle, { color: t.ink }]} numberOfLines={3}>{titleOf(a)}</Text>
        <View style={{ flex: 1 }} />
        {durationOf(a) ? <Text style={[s.metaText, { color: t.muted }]}>⏱ {durationOf(a)}</Text> : null}
        <View style={s.footRow}><Rating a={a} t={t} /><View style={{ flex: 1 }} /><Price a={a} t={t} /></View>
      </View>
    </Pressable>
  );
}

function TicketCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.ticket, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={s.ticketImg}>
        <LinearGradient colors={['rgba(124,58,237,0)', 'rgba(42,10,58,0.85)']} style={StyleSheet.absoluteFill} />
        <View style={[s.admit, { backgroundColor: t.accent2 }]}><Text style={s.admitText}>ADMIT ONE</Text></View>
        <View style={s.ticketCaption}>
          <Text style={s.ticketTitle} numberOfLines={2}>{titleOf(a)}</Text>
          <Meta a={a} t={t} light />
        </View>
      </Photo>
      <View style={[s.ticketStub, { backgroundColor: t.surface }]}>
        <View style={[s.notch, s.notchL, { backgroundColor: t.bg }]} />
        <View style={[s.notch, s.notchR, { backgroundColor: t.bg }]} />
        <Rating a={a} t={t} />
        <View style={{ flex: 1 }} />
        {priceOf(a) ? (
          <LinearGradient colors={[t.accent, t.accent2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ticketPrice}>
            <Text style={s.ticketPriceText}>{priceOf(a)}</Text>
          </LinearGradient>
        ) : null}
      </View>
    </Pressable>
  );
}

function WaveCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.wave, { backgroundColor: t.surface, borderColor: t.line }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={s.waveImg}>
        {instantOf(a) ? <View style={[s.pill, { backgroundColor: t.accent }]}><Ionicons name="flash" size={10} color="#fff" /><Text style={s.pillText}>Instant</Text></View> : null}
        {/* A wave edge where the photo meets the card. */}
        <Svg width="100%" height={22} viewBox="0 0 400 22" preserveAspectRatio="none" style={s.waveSvg}>
          <Path d="M0 12 C 50 0, 100 24, 150 12 S 250 0, 300 12 S 380 22, 400 10 L400 22 L0 22 Z" fill={t.surface} />
        </Svg>
      </Photo>
      <View style={s.waveBody}>
        <Meta a={a} t={t} />
        <Text style={[s.waveTitle, { color: t.ink }]} numberOfLines={2}>{titleOf(a)}</Text>
        <View style={s.footRow}><Rating a={a} t={t} /><View style={{ flex: 1 }} /><Price a={a} t={t} big /></View>
      </View>
    </Pressable>
  );
}

function SoftCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.soft, { backgroundColor: t.surface }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={s.softImg} />
      <View style={s.softBody}>
        <Text style={[s.softTitle, { color: t.ink, fontFamily: SERIF }]} numberOfLines={2}>{titleOf(a)}</Text>
        <Meta a={a} t={t} />
        <View style={s.footRow}>
          <Rating a={a} t={t} />
          <View style={{ flex: 1 }} />
          {priceOf(a) ? <View style={[s.softPrice, { backgroundColor: `${t.accent}12` }]}><Text style={[s.softPriceText, { color: t.accent }]}>from {priceOf(a)}</Text></View> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** "Beauvais Airport to/from Paris" → ["Beauvais Airport", "Paris"]. */
function routeOf(title: string): [string, string] | null {
  // Only a real "A to B" / "A to/from B" whose two ends are place-sized; a long
  // product name ("Paris Private Departure Transfer: Hotel to CDG…") stays a title.
  const head = title.split(/\s*[:(|]\s*/)[0];
  const m = head.match(/^(.+?)\s+(?:to\/from|to)\s+(.+)$/i);
  if (!m) return null;
  const [from, to] = [m[1].trim(), m[2].trim()];
  const placeSized = (x: string) => x.length >= 3 && x.length <= 26 && !/\b(private|transfer|pass|tour|ticket|day)\b/i.test(x);
  return placeSized(from) && placeSized(to) ? [from, to] : null;
}

function BoardRow({ a, t }: { a: any; t: Theme }) {
  const title = titleOf(a);
  const route = routeOf(title);
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.board, { backgroundColor: t.surface, borderColor: t.line }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={title}>
      <Photo a={a} style={s.boardImg} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        {route ? (
          <View style={s.routeRow}>
            <Text style={[s.routeTxt, { color: t.ink }]} numberOfLines={1}>{route[0]}</Text>
            <Ionicons name="arrow-forward" size={13} color={t.accent2} />
            <Text style={[s.routeTxt, { color: t.ink }]} numberOfLines={1}>{route[1]}</Text>
          </View>
        ) : (
          <Text style={[s.boardTitle, { color: t.ink }]} numberOfLines={2}>{title}</Text>
        )}
        {route ? <Text style={[s.boardSub, { color: t.muted }]} numberOfLines={1}>{title}</Text> : null}
        <View style={s.boardMeta}>
          {cityOf(a) ? <View style={[s.gate, { backgroundColor: t.accent }]}><Text style={s.gateText}>{cityOf(a).toUpperCase()}</Text></View> : null}
          {durationOf(a) ? <Text style={[s.boardDur, { color: t.muted }]}>{durationOf(a)}</Text> : null}
          <View style={{ flex: 1 }} />
          {priceOf(a) ? <Text style={[s.boardPrice, { color: t.ink }]}>{priceOf(a)}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

function FreshCard({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.fresh, { backgroundColor: t.surface, borderColor: t.line }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={s.freshImg}>
        <View style={s.freshTop}>
          {instantOf(a) ? <View style={[s.pill, { backgroundColor: '#16a34a' }]}><Ionicons name="flash" size={10} color="#fff" /><Text style={s.pillText}>Instant</Text></View> : <View />}
          <Rating a={a} t={t} onPhoto />
        </View>
      </Photo>
      <View style={s.freshBody}>
        <Meta a={a} t={t} />
        <Text style={[s.freshTitle, { color: t.ink }]} numberOfLines={2}>{titleOf(a)}</Text>
        <View style={s.footRow}><View style={{ flex: 1 }} /><Price a={a} t={t} big /></View>
      </View>
    </Pressable>
  );
}

const CARDS: Record<Card, React.FC<{ a: any; t: Theme }>> = {
  arch: ArchCard, pass: PassCard, journal: JournalCard, ticket: TicketCard, poster: GridTicket,
  wave: WaveCard, soft: SoftCard, board: BoardRow, fresh: FreshCard,
};
/** Cards that sit two across; the rest take the full width. */
const TWO_UP: Card[] = ['journal', 'poster'];

/** A wide spotlight poster, styled by the theme. */
function Spotlight({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.spot, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.9)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      <View style={s.spotTop}>
        <View style={[s.pill, { backgroundColor: t.dark ? t.accent : t.accent }]}>
          <Ionicons name="trophy" size={10} color={t.dark ? '#0E1116' : '#fff'} />
          <Text style={[s.pillText, t.dark && { color: '#0E1116' }]}>TOP PICK</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Rating a={a} t={t} onPhoto />
      </View>
      <View style={s.spotFoot}>
        <Meta a={a} t={t} light />
        <Text style={[s.spotTitle, { fontFamily: t.serif ? SERIF : undefined }]} numberOfLines={2}>{t.upper ? titleOf(a).toUpperCase() : titleOf(a)}</Text>
        {priceOf(a) ? <Text style={s.spotPrice}><Text style={s.spotFrom}>from </Text>{priceOf(a)}</Text> : null}
      </View>
    </Pressable>
  );
}

/* ─── adventure page: a mixed layout ───
   One big featured card, a swipeable rail of small tickets for what leaves this
   weekend, a two-column grid, and a rail of wide cards for waterfall treks.
   Built from whatever the page has loaded; nothing here is hard-coded. */

const DAY3 = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WATERFALL = /waterfall|dudhsagar|bandaje/i;
// A real trek, not a getaway or tour an operator also tagged Trekking.
const REAL_TREK = /\b(trek|treks|trekking|hike|hiking|peak|summit|climb)\b/i;
const isRealTrek = (a: any) => REAL_TREK.test(titleOf(a)) || !!difficultyOf(a);

/** Weekdays it runs (0 = Sunday), from the weekly schedule or the open slots. */
function daysOf(a: any): number[] {
  const w = a?.weeklySchedule?.days;
  if (Array.isArray(w) && w.length) return [...new Set<number>(w.map(Number))].sort();
  const rows = Array.isArray(a?.availabilitySchedule) ? a.availabilitySchedule : [];
  return [...new Set<number>(rows.filter((r: any) => !r?.isBlocked && !r?.specificDate && typeof r?.dayOfWeek === 'number').map((r: any) => r.dayOfWeek))].sort();
}
/** "FRI", "FRI–SUN" or "SAT/SUN". */
function daysLabel(days: number[]): string | null {
  if (!days.length || days.length === 7) return days.length === 7 ? 'DAILY' : null;
  const order = [...days].sort((x, y) => ((x + 2) % 7) - ((y + 2) % 7)); // Fri, Sat, Sun first
  if (order.length === 3 && order.join() === '5,6,0') return 'FRI–SUN';
  return order.map((d) => DAY3[d]).join('/');
}
/** The next departure: its first upcoming date, else the next of its weekdays. */
export function nextDate(a: any): Date | null {
  const up = Array.isArray(a?.upcomingDates) ? a.upcomingDates : [];
  for (const iso of up) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) continue;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (d.getTime() >= new Date().setHours(0, 0, 0, 0)) return d;
  }
  const days = daysOf(a);
  if (!days.length) return null;
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1);
  for (let i = 0; i < 14; i++) {
    if (days.includes(d.getDay())) return d;
    d.setDate(d.getDate() + 1);
  }
  return null;
}
/** "FRI 11 DEC" */
const dateChip = (d: Date) => `${DAY3[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].toUpperCase()}`;
/** "leaves Fri 11 Dec" */
function nextLeave(a: any): string | null {
  const d = nextDate(a);
  return d ? `leaves ${DAY3[d.getDay()][0]}${DAY3[d.getDay()].slice(1).toLowerCase()} ${d.getDate()} ${MONTHS[d.getMonth()]}` : null;
}

/**
 * The page's list comes from /activities/global, which carries no schedule.
 * The trek search does (weeklySchedule, upcomingDates), so fetch it once and
 * lend those fields to the listings by id. Without it no card can say when
 * a trek leaves.
 */
export function useTrekDates(enabled: boolean): Record<string, { weeklySchedule?: any; upcomingDates?: string[]; includesWhat?: string[] }> {
  const [map, setMap] = useState<Record<string, any>>({});
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    activityMarketplaceAPI
      .searchActivities({ category: 'Trekking', limit: 60, page: 1 } as any)
      .then((r: any) => {
        const list: any[] = r?.data || r?.activities || [];
        const m: Record<string, any> = {};
        // Also what the price includes, for the cards' include chips.
        list.forEach((a) => { if (a?._id) m[String(a._id)] = { weeklySchedule: a.weeklySchedule, upcomingDates: a.upcomingDates, includesWhat: a.pricing?.includesWhat }; });
        if (alive) setMap(m);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [enabled]);
  return map;
}
const artOf = (a: any) => (isTrekking(a) ? trekArtFor(a)?.poster || trekLocalArt(a) : null);
const nameOf = (a: any) => (posterName(titleOf(a), isTrekking(a)).name || titleOf(a)).toUpperCase();
const placeOf = (a: any) => regionOf(a, isTrekking(a)) || cityOf(a);
/**
 * The place, short ("Kodaikanal, Tamil Nadu" -> "Kodaikanal"). Vendors' city
 * fields sometimes hold an address fragment instead ("First Floor", a map plus
 * code like "WMCJ+548", a boarding point): skip those for the state, else nothing.
 */
const NOT_A_PLACE = /\+[A-Z0-9]|\bfloor\b|\broad\b|\brd\b|\bstation\b|\bstand\b|\bmajestic\b|\bshop\b|\d/i;
export const shortPlace = (a: any) => {
  const first = String(placeOf(a) || '').split(',')[0].trim();
  if (first && !NOT_A_PLACE.test(first)) return first;
  const state = String(a?.location?.state || '').trim();
  return state && !NOT_A_PLACE.test(state) ? state : '';
};
const whenOf = (a: any) => [daysLabel(daysOf(a)), durationOf(a)?.toUpperCase()].filter(Boolean).join(' · ');

/** Listings with a real photo first, then by score. */
function rankStriking(items: any[]) {
  return [...items].sort((x, y) => (imgOf(y) ? 1 : 0) - (imgOf(x) ? 1 : 0) || score(y) - score(x));
}

/* The page's opening: three trek cards fanned like a hand of cards, the
   middle one upright and in front, the sides tilted out behind it. Each opens
   its trek. Uses the three most striking treks after the featured one, so the
   top of the page never shows the same trek twice. */
// Width of a card in the two-column trek grid.
const GRID_W = Math.floor((Dimensions.get('window').width - 32 - 12) / 2);
const DECK_W = 148;
const DECK_H = 204;
const DECK = [
  { rotate: '-10deg', x: -96, y: 22, scale: 0.9, z: 1 },
  { rotate: '0deg', x: 0, y: 0, scale: 1, z: 3 },
  { rotate: '10deg', x: 96, y: 22, scale: 0.9, z: 2 },
] as const;

function HeroDeck({ cards, t, eyebrow, h1, h2, sub, count, onBack }: {
  cards: any[]; t: Theme; eyebrow: string; h1: string; h2: string; sub: string; count: string | null; onBack: () => void;
}) {
  return (
    <View style={[s.deckHero, { backgroundColor: t.bg }]}>
      {/* A warm glow behind the deck, so it lifts off the dark page. */}
      <LinearGradient
        colors={['rgba(249,115,22,0)', 'rgba(249,115,22,0.2)', 'rgba(249,115,22,0)']}
        locations={[0, 0.55, 1]}
        style={s.deckGlow}
        pointerEvents="none"
      />
      <Pressable onPress={onBack} hitSlop={12} style={s.back} accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={22} color="#fff" />
      </Pressable>
      <View style={s.deckText}>
        <View style={[s.eyebrow, { borderColor: `${t.accent}88`, alignSelf: 'center' }]}>
          <Ionicons name={t.icon} size={11} color={t.accent} />
          <Text style={[s.eyebrowText, { color: t.accent }]}>{eyebrow}</Text>
        </View>
        <Text style={[s.heroH, s.heroUpper, { textAlign: 'center' }]}>
          {h1.toUpperCase()} <Text style={{ color: t.accent }}>{h2.toUpperCase()}</Text>
        </Text>
        <Text style={[s.heroSub, { textAlign: 'center' }]}>{sub}</Text>
      </View>
      <View style={s.deck}>
        {cards.length === 0 && DECK.map((f, i) => (
          <View
            key={`ph-${i}`}
            style={[s.deckCard, s.deckPh, { zIndex: f.z, transform: [{ translateX: f.x }, { translateY: f.y }, { rotate: f.rotate }, { scale: f.scale }] }]}
          />
        ))}
        {cards.slice(0, 3).map((a, i) => {
          const f = DECK[i];
          return (
            <Pressable
              key={a._id || i}
              onPress={() => open(a)}
              accessibilityRole="button"
              accessibilityLabel={titleOf(a)}
              style={[s.deckCard, { zIndex: f.z, elevation: 6 + f.z, transform: [{ translateX: f.x }, { translateY: f.y }, { rotate: f.rotate }, { scale: f.scale }] }]}
            >
              <Photo a={a} art={artOf(a)} style={StyleSheet.absoluteFill} />
              <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
              {priceOf(a) ? <View style={s.deckPrice}><Text style={s.deckPriceText}>{priceOf(a)}</Text></View> : null}
              <Text style={s.deckName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>{nameOf(a)}</Text>
            </Pressable>
          );
        })}
      </View>
      {count ? (
        <View style={[s.glass, { alignSelf: 'center', marginTop: 34 }]}><Ionicons name="sparkles" size={12} color="#fff" /><Text style={s.glassText}>{count}</Text></View>
      ) : null}
    </View>
  );
}

/** "● Easy": a coloured dot and the level, for ticket stubs. */
function DiffTag({ a }: { a: any }) {
  const d = difficultyOf(a);
  if (!d) return null;
  return (
    <View style={s.mxDiff}>
      <View style={[s.mxDiffDot, { backgroundColor: DIFFICULTY_COLOR[d] }]} />
      <Text style={[s.mxDiffText, { color: DIFFICULTY_COLOR[d] }]} numberOfLines={1}>{d}</Text>
    </View>
  );
}

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Seats left on the next departure, only when it is getting full. */
function SeatsPill({ a, floating }: { a: any; floating?: boolean }) {
  const next = nextDate(a);
  const seats = useSeats(a?._id ? String(a._id) : null, next ? isoOf(next) : null);
  if (!seats || seats.available > 10) return null;
  const full = seats.available <= 0;
  return (
    <View style={[s.mxSeats, full && { backgroundColor: 'rgba(17,24,39,0.85)' }, floating && s.mxSeatsFloat]}>
      <Ionicons name={full ? 'close-circle' : 'flame'} size={11} color="#fff" />
      <Text style={s.mxSeatsText}>{full ? 'Full' : `${seats.available} left`}</Text>
    </View>
  );
}

const INCLUDE_ICON: Record<Inclusion, keyof typeof Ionicons.glyphMap> = {
  Travel: 'bus-outline', Guide: 'person-outline', Permits: 'document-text-outline', Food: 'restaurant-outline',
  Stay: 'bed-outline', 'First aid': 'medkit-outline', Photos: 'camera-outline', Tea: 'cafe-outline',
};

/** "⏱ 2 days · ● Easy" and what the price includes, as small icons. */
function Stats({ a, t, max = 3 }: { a: any; t: Theme; max?: number }) {
  const dur = durationOf(a);
  const d = difficultyOf(a);
  const inc = inclusions(a).slice(0, max);
  if (!dur && !d && !inc.length) return null;
  return (
    <View style={s.mxStats}>
      {(dur || d) ? (
        <View style={s.mxStatsRow}>
          {dur ? (<View style={s.mxStat}><Ionicons name="time-outline" size={12} color={t.muted} /><Text style={[s.mxStatText, { color: t.muted }]}>{dur}</Text></View>) : null}
          {d ? (<View style={s.mxStat}><View style={[s.mxDiffDot, { backgroundColor: DIFFICULTY_COLOR[d] }]} /><Text style={[s.mxStatText, { color: DIFFICULTY_COLOR[d], fontWeight: '800' }]}>{d}</Text></View>) : null}
        </View>
      ) : null}
      {inc.length ? (
        <View style={s.mxStatsRow} accessibilityLabel={`Includes ${inc.join(', ')}`}>
          {inc.map((k) => (
            <View key={k} style={s.mxInc}>
              <Ionicons name={INCLUDE_ICON[k]} size={11} color="#FDBA74" />
              <Text style={s.mxIncText}>{k}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** "₹4,299 + GST" with a small /person. */
function PriceLine({ a, t, per = true }: { a: any; t: Theme; per?: boolean }) {
  const p = priceOf(a);
  if (!p) return <View />;
  return (
    <Text style={[s.mxPrice, { color: t.ink }]} numberOfLines={1}>
      {p}<Text style={[s.mxPer, { color: t.muted }]}> + GST{per ? ' /person' : ''}</Text>
    </Text>
  );
}

/** Up to three of the listing's own photos, swiped inside the card, with dots. */
function PhotoSwipe({ a, width, height, children }: { a: any; width: number; height: number; children?: React.ReactNode }) {
  const photos = useMemo(() => {
    const own = (a?.images || []).map((i: any) => (typeof i === 'string' ? i : i?.url)).filter(Boolean);
    return [...new Set<string>([coverPhotoFor(a), ...own].filter(Boolean) as string[])].slice(0, 3);
  }, [a]);
  const [idx, setIdx] = useState(0);
  if (photos.length <= 1) return <Photo a={a} style={{ width, height }}>{children}</Photo>;
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: '#1f2937' }}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e: any) => setIdx(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {photos.map((u) => (
          <Pressable key={u} onPress={() => open(a)} accessibilityLabel={titleOf(a)}>
            <Image source={{ uri: u }} style={{ width, height }} contentFit="cover" transition={200} cachePolicy="memory-disk" />
          </Pressable>
        ))}
      </ScrollView>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">{children}</View>
      <View style={s.mxDots} pointerEvents="none">
        {photos.map((u, i) => <View key={u} style={[s.mxDot, i === idx && s.mxDotOn]} />)}
      </View>
    </View>
  );
}

function GoDot() {
  return <View style={s.mxGo}><Ionicons name="arrow-forward" size={15} color="#fff" /></View>;
}

function Featured({ a, t, play }: { a: any; t: Theme; play?: boolean }) {
  // The one clip on this page: only the featured trek, only while it is on
  // screen and the phone allows it (see videoPolicy). The photo stays under it.
  const clip = play && isTrekking(a) ? trekArtFor(a)?.video : null;
  const line = [placeOf(a), durationOf(a), difficultyOf(a), nextLeave(a)].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.mxFeat, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} art={artOf(a)} style={StyleSheet.absoluteFill} />
      {clip ? <CardVideo uri={clip} /> : null}
      <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.9)']} locations={[0, 0.26, 0.46, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={s.mxFeatChip}><Text style={s.mxFeatChipText}>FEATURED{daysOf(a).some((d) => d === 5 || d === 6 || d === 0) ? ' · THIS WEEKEND' : ''}</Text></View>
      {a?._id ? <HeartButton id={String(a._id)} size={18} style={s.mxHeartBig} /> : null}
      <View style={s.mxFeatBody}>
        <Text style={s.mxFeatName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>{nameOf(a)}</Text>
        {line ? <Text style={s.mxFeatLine} numberOfLines={2}>{line}</Text> : null}
        <View style={s.mxFeatIncRow}>
          {inclusions(a).slice(0, 4).map((k) => (
            <View key={k} style={s.mxIncGlass}><Ionicons name={INCLUDE_ICON[k]} size={12} color="#fff" /><Text style={s.mxIncGlassText}>{k}</Text></View>
          ))}
          <SeatsPill a={a} />
        </View>
        <View style={s.mxFeatRow}>
          {priceOf(a) ? <Text style={s.mxFeatPrice}><Text style={s.mxFeatFrom}>FROM </Text>{priceOf(a)}<Text style={s.mxFeatFrom}>  + GST</Text></Text> : <View />}
          <View style={s.mxBook}><Text style={s.mxBookText}>Book</Text><Ionicons name="arrow-forward" size={16} color="#fff" /></View>
        </View>
      </View>
    </Pressable>
  );
}

function MiniTicket({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.mxMini, { backgroundColor: t.surface }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} art={artOf(a)} style={s.mxMiniPhoto}>
        <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
        <SeatsPill a={a} floating />
        {a?._id ? <HeartButton id={String(a._id)} size={15} style={s.mxHeart} /> : null}
        <Text style={[s.mxName, { fontSize: 21, lineHeight: 23 }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>{nameOf(a)}</Text>
      </Photo>
      <TicketTear pageColor={t.bg} lineColor="rgba(255,255,255,0.16)" inset={10} />
      <View style={s.mxStub}>
        {nextDate(a) ? <Text style={s.mxWhen} numberOfLines={1}>{dateChip(nextDate(a)!)}</Text> : whenOf(a) ? <Text style={s.mxWhen} numberOfLines={1}>{whenOf(a)}</Text> : null}
        {shortPlace(a) ? <Text style={[s.mxPlace, { color: t.muted }]} numberOfLines={1}>{shortPlace(a)}</Text> : null}
        <Stats a={a} t={t} max={2} />
        <View style={s.mxRow}><PriceLine a={a} t={t} per={false} /><GoDot /></View>
      </View>
    </Pressable>
  );
}

function GridTicket({ a, t, photoH = 196 }: { a: any; t: Theme; photoH?: number }) {
  // The chip says something worth knowing: the next departure, else the
  // rating, else how long it is. ("TREK" on a treks page said nothing.)
  const next = nextDate(a);
  const r = ratingOf(a);
  const chip = next ? dateChip(next) : r ? `★ ${r.toFixed(1)}` : durationOf(a)?.toUpperCase() || null;
  const name = nameOf(a);
  const size = name.length > 14 ? 17 : 20;
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.mxGrid, { backgroundColor: t.surface }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <PhotoSwipe a={a} width={GRID_W} height={photoH}>
        <LinearGradient colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.82)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        {chip ? (
          <View style={[s.mxTag, next && { backgroundColor: '#F97316' }]} pointerEvents="none">
            <Text style={[s.mxTagText, next && { color: '#fff' }]}>{chip}</Text>
          </View>
        ) : null}
        {a?._id ? <HeartButton id={String(a._id)} size={15} style={s.mxHeart} /> : null}
        <View style={s.mxGridNameWrap} pointerEvents="none">
          <SeatsPill a={a} />
          <Text style={[s.mxName, { fontSize: size, lineHeight: size + 2, marginHorizontal: 0, marginBottom: 0 }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{name}</Text>
        </View>
      </PhotoSwipe>
      <TicketTear pageColor={t.bg} lineColor="rgba(255,255,255,0.16)" inset={10} />
      <View style={s.mxStub}>
        {shortPlace(a) ? <Text style={[s.mxPlace, { color: t.muted }]} numberOfLines={1}>{shortPlace(a)}</Text> : null}
        <Stats a={a} t={t} max={2} />
        <View style={s.mxRow}><PriceLine a={a} t={t} /><GoDot /></View>
      </View>
    </Pressable>
  );
}

function WideTicket({ a, t }: { a: any; t: Theme }) {
  return (
    <Pressable onPress={() => open(a)} style={({ pressed }) => [s.mxWide, { backgroundColor: t.surface }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={titleOf(a)}>
      <Photo a={a} art={artOf(a)} style={s.mxWidePhoto}>
        <LinearGradient colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
        <SeatsPill a={a} floating />
        {a?._id ? <HeartButton id={String(a._id)} size={16} style={s.mxHeart} /> : null}
        <Text style={[s.mxName, { fontSize: 27, lineHeight: 29 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{nameOf(a)}</Text>
      </Photo>
      <TicketTear pageColor={t.bg} lineColor="rgba(255,255,255,0.16)" />
      <View style={[s.mxStub, { paddingHorizontal: 14 }]}>
        <View style={s.mxRow}>
          <View style={{ flex: 1, gap: 2 }}>
            {nextDate(a) ? <Text style={s.mxWhen} numberOfLines={1}>{dateChip(nextDate(a)!)}</Text> : whenOf(a) ? <Text style={s.mxWhen} numberOfLines={1}>{whenOf(a)}</Text> : null}
            {shortPlace(a) ? <Text style={[s.mxPlace, { color: t.muted }]} numberOfLines={1}>{shortPlace(a)}</Text> : null}
          </View>
          <GoDot />
        </View>
        <Stats a={a} t={t} max={3} />
        <PriceLine a={a} t={t} />
      </View>
    </Pressable>
  );
}

function MixHeader({ title, sub, t }: { title: string; sub?: string; t: Theme }) {
  return (
    <View style={s.mxHead}>
      <Text style={[s.mxHeadTitle, { color: t.ink }]}>{title}</Text>
      {sub ? <Text style={[s.mxHeadSub, { color: t.muted }]}>{sub}</Text> : null}
    </View>
  );
}

function AdventureMix({ items, t, playFeatured }: { items: any[]; t: Theme; playFeatured?: boolean }) {
  const { featured, weekend, grid, falls, getaways } = useMemo(() => {
    // Getaways and tours an operator also tagged Trekking go to their own rail
    // at the end, so the trek sections hold treks only.
    const treks = items.filter(isRealTrek);
    const getaways = items.filter((a) => !isRealTrek(a));
    const pool = treks.length >= 3 ? treks : items;
    const ranked = rankStriking(pool);
    const featured = ranked[0];
    const rest = pool.filter((a) => a !== featured);
    const falls = rest.filter((a) => WATERFALL.test(titleOf(a)));
    const others = rest.filter((a) => !falls.includes(a));
    const isWeekend = (a: any) => daysOf(a).some((d) => d === 5 || d === 6 || d === 0);
    const weekend = others.filter(isWeekend).slice(0, 6);
    const grid = others.filter((a) => !weekend.includes(a));
    // A rail of one is not a rail: fold a lone waterfall into the grid.
    const extra = pool === treks ? getaways : [];
    return falls.length >= 2
      ? { featured, weekend, grid, falls, getaways: extra }
      : { featured, weekend, grid: [...grid, ...falls], falls: [], getaways: extra };
  }, [items]);

  const rail = (list: any[], render: (a: any) => React.ReactNode) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" contentContainerStyle={s.mxRail}>
      {list.map(render)}
    </ScrollView>
  );

  return (
    <View>
      {featured ? <View style={{ paddingHorizontal: 16, paddingTop: 6 }}><Featured a={featured} t={t} play={playFeatured} /></View> : null}

      {weekend.length > 0 && (
        <>
          <MixHeader title="Leaving this weekend" t={t} />
          {rail(weekend, (a) => <MiniTicket key={a._id} a={a} t={t} />)}
        </>
      )}

      {grid.length > 0 && (
        <>
          <MixHeader title="More to explore" sub="Peaks, forts, hill towns and more" t={t} />
          {/* Two columns of staggered heights, so the grid flows instead of
              lining up like a table: left starts tall, right starts short. */}
          <View style={s.mxMasonry}>
            {[0, 1].map((c) => (
              <View key={c} style={s.mxCol}>
                {grid.filter((_, i) => i % 2 === c).map((a, j) => (
                  <GridTicket key={a._id} a={a} t={t} photoH={(j + c) % 2 === 0 ? 236 : 172} />
                ))}
              </View>
            ))}
          </View>
        </>
      )}

      {falls.length > 0 && (
        <>
          <MixHeader title="Waterfall treks" sub="Best June to October, in full monsoon" t={t} />
          {rail(falls, (a) => <WideTicket key={a._id} a={a} t={t} />)}
        </>
      )}

      {getaways.length > 0 && (
        <>
          <MixHeader title="Getaways & more adventures" sub="Weekend trips, tours and water sports" t={t} />
          {rail(getaways, (a) => <MiniTicket key={a._id} a={a} t={t} />)}
        </>
      )}
    </View>
  );
}

/* ─── the page ─── */

export function ThemedCategoryView({
  theme, items, total, loading, hasMore, loadingMore, onLoadMore, image, title, subtitle, refreshControl, onBack, query,
  subChips,
}: {
  theme: ThemeKey; items: any[]; total: number; loading: boolean; hasMore: boolean; loadingMore: boolean;
  onLoadMore: () => void; image: string; title: string; subtitle: string; refreshControl?: any; onBack: () => void;
  query?: string;
  /** Group pages: the sub-category chips that narrow on the server. */
  subChips?: { label: string; value: string; active: boolean; onPress: () => void }[];
}) {
  const t = THEMES[theme];
  const trekDates = useTrekDates(t.card === 'poster');
  const dated = useMemo(
    () => items.map((a) => {
      const extra = trekDates[String(a?._id)];
      if (!extra) return a;
      const { includesWhat, ...dates } = extra;
      return { ...a, ...dates, pricing: { ...(a.pricing || {}), ...(includesWhat ? { includesWhat } : {}) } };
    }),
    [items, trekDates],
  );
  const [filter, setFilter] = useState<number | null>(null);
  const snap = usePairSnap(FULL_W + RAIL_GAP);
  const Card = CARDS[t.card];

  // Only offer filters that match something on the page.
  const fits = (f: Theme['filters'][number], a: any) => (f.pred ? f.pred(a) : f.match.test(titleOf(a)));
  const filters = useMemo(() => t.filters.filter((f) => dated.some((a) => fits(f, a))), [t, dated]);
  const shown = useMemo(() => (filter == null || !filters[filter] ? dated : dated.filter((a) => fits(filters[filter], a))), [dated, filters, filter]);
  const twoUp = TWO_UP.includes(t.card);
  // The adventure page browses as a mixed layout, filtered or not; a search, or
  // too few results to fill it, shows the same compact tickets as a grid.
  // Sort and "when" (treks page only). Either one turns the mix into a plain,
  // sorted grid, so the order you asked for is the order you see.
  const [sortBy, setSortBy] = useState<'rec' | 'price' | 'soon' | 'easy'>('rec');
  const [when, setWhen] = useState<'any' | 'this' | 'next'>('any');
  const refined = useMemo(() => {
    if (t.card !== 'poster' || (sortBy === 'rec' && when === 'any')) return shown;
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const friday = new Date(now); friday.setDate(now.getDate() + ((5 - now.getDay() + 7) % 7) - (now.getDay() === 6 ? 7 : now.getDay() === 0 ? 7 : 0));
    const start = new Date(friday); if (when === 'next') start.setDate(start.getDate() + 7);
    const end = new Date(start); end.setDate(start.getDate() + 2);
    let list = shown;
    if (when !== 'any') list = list.filter((a) => { const d = nextDate(a); return !!d && d >= start && d <= end; });
    const priceNum = (a: any) => Number(a.platformSellingPrice || a.pricing?.basePrice || a.price || 0) || Infinity;
    const level = (a: any) => ({ Easy: 0, 'Easy–Moderate': 1, Moderate: 2, Hard: 3 } as any)[difficultyOf(a) || ''] ?? 9;
    if (sortBy === 'price') list = [...list].sort((x, y) => priceNum(x) - priceNum(y));
    if (sortBy === 'soon') list = [...list].sort((x, y) => (nextDate(x)?.getTime() ?? Infinity) - (nextDate(y)?.getTime() ?? Infinity));
    if (sortBy === 'easy') list = [...list].sort((x, y) => level(x) - level(y));
    return list;
  }, [shown, sortBy, when, t.card]);
  const refining = t.card === 'poster' && (sortBy !== 'rec' || when !== 'any');
  const mixed = t.card === 'poster' && !query && !refining && shown.length >= 5;
  const spot = useMemo(() => (query || refining ? [] : [...refined].filter((a) => ratingOf(a) >= 4 && imgOf(a)).sort((x, y) => score(y) - score(x)).slice(0, 5)), [refined, query, refining]);
  const spotIds = new Set(spot.map((a) => a._id));
  const rest = refined.filter((a) => !spotIds.has(a._id));
  const deck = useMemo(
    () => {
      if (t.card !== 'poster') return [];
      const treks = dated.filter(isRealTrek);
      return rankStriking(treks.length >= 4 ? treks : dated).slice(1).filter((a) => imgOf(a)).slice(0, 3);
    },
    [t.card, dated],
  );
  // The featured card sits under the hero; its clip plays only until it is
  // scrolled away (a state change only when that flips, not on every frame).
  const videoAllowed = useHeroVideoAllowed();
  const [featuredOnScreen, setFeaturedOnScreen] = useState(true);
  const onScreenRef = useRef(true);
  const onPageScroll = (e: any) => {
    const vis = e.nativeEvent.contentOffset.y < 700;
    if (vis !== onScreenRef.current) { onScreenRef.current = vis; setFeaturedOnScreen(vis); }
  };
  const [h1, h2] = t.headline[0] ? t.headline : [title, ''];
  // On the photo the eyebrow needs a light colour; fresh's own accent2 is near-black.
  const eyeColor = t.dark ? t.accent : t.card === 'fresh' ? '#FDBA74' : t.accent2;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} showsVerticalScrollIndicator={false} refreshControl={refreshControl} contentContainerStyle={{ paddingBottom: 40 }} onScroll={mixed ? onPageScroll : undefined} scrollEventThrottle={100}>
      {/* Hero */}
      {deck.length === 3 || (t.card === 'poster' && loading) ? (
        <HeroDeck
          cards={deck.length === 3 ? deck : []}
          t={t}
          eyebrow={t.eyebrow}
          h1={h1}
          h2={h2}
          sub={t.headline[0] ? `${title} · ${subtitle}` : subtitle}
          count={total > 0 ? `${total.toLocaleString('en-IN')} ${query ? 'matches' : 'experiences'}` : null}
          onBack={onBack}
        />
      ) : (
      <View style={s.hero}>
        <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        <LinearGradient colors={t.heroGrad} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
        <Pressable onPress={onBack} hitSlop={12} style={s.back} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </Pressable>
        <View style={s.heroBody}>
          <View style={[s.eyebrow, { borderColor: `${eyeColor}88` }]}>
            <Ionicons name={t.icon} size={11} color={eyeColor} />
            <Text style={[s.eyebrowText, { color: eyeColor }]}>{t.eyebrow}</Text>
          </View>
          <Text style={[s.heroH, { fontFamily: t.serif ? SERIF : undefined }, t.upper && s.heroUpper]}>
            {t.upper ? h1.toUpperCase() : h1}
            {h2 ? <Text style={{ color: t.dark ? t.accent : t.accent2 }}>{'\n'}{t.upper ? h2.toUpperCase() : h2}</Text> : null}
          </Text>
          <Text style={s.heroSub}>{t.headline[0] ? `${title} · ${subtitle}` : subtitle}</Text>
          {total > 0 ? (
            <View style={s.glass}><Ionicons name="sparkles" size={12} color="#fff" /><Text style={s.glassText}>{total.toLocaleString('en-IN')} {query ? 'matches' : 'experiences'}</Text></View>
          ) : null}
        </View>
      </View>
      )}

      {/* Sub-categories (groups) or quick filters (single categories) */}
      {subChips?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {subChips.map((c) => (
            <Pressable key={c.label} onPress={c.onPress} style={[s.chip, c.active ? { backgroundColor: t.accent, borderColor: t.accent } : { backgroundColor: t.surface, borderColor: t.line }]}>
              <Text style={[s.chipText, { color: c.active ? '#fff' : t.ink }]}>{c.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : filters.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {[{ label: 'All', icon: 'apps' as Icon }, ...filters].map((f, i) => {
            const idx = i - 1;
            const on = (filter ?? -1) === idx;
            const fg = on ? (t.dark ? '#0E1116' : '#fff') : t.ink;
            return (
              <Pressable key={f.label} onPress={() => setFilter(idx < 0 || on ? null : idx)} style={[s.chip, on ? { backgroundColor: t.accent, borderColor: t.accent } : { backgroundColor: t.surface, borderColor: t.line }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Ionicons name={f.icon} size={13} color={on ? fg : t.accent} />
                <Text style={[s.chipText, { color: fg }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : <View style={{ height: 8 }} />}

      {/* Sort and when (treks page) */}
      {t.card === 'poster' && !loading ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chips, { paddingTop: 0 }]}>
          {([['this', 'This weekend', 'calendar'], ['next', 'Next weekend', 'calendar-outline']] as const).map(([k, label, icon]) => {
            const on = when === k;
            return (
              <Pressable key={k} onPress={() => setWhen(on ? 'any' : k)} style={[s.chip, on ? { backgroundColor: '#F97316', borderColor: '#F97316' } : { backgroundColor: t.surface, borderColor: t.line }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Ionicons name={icon} size={13} color={on ? '#fff' : '#FB923C'} />
                <Text style={[s.chipText, { color: on ? '#fff' : t.ink }]}>{label}</Text>
              </Pressable>
            );
          })}
          <View style={s.chipSep} />
          {([['price', 'Price ↑', 'pricetag-outline'], ['soon', 'Soonest', 'time-outline'], ['easy', 'Easiest', 'leaf-outline']] as const).map(([k, label, icon]) => {
            const on = sortBy === k;
            return (
              <Pressable key={k} onPress={() => setSortBy(on ? 'rec' : k)} style={[s.chip, on ? { backgroundColor: '#F97316', borderColor: '#F97316' } : { backgroundColor: t.surface, borderColor: t.line }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Ionicons name={icon} size={13} color={on ? '#fff' : '#FB923C'} />
                <Text style={[s.chipText, { color: on ? '#fff' : t.ink }]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {loading ? (
        <SkeletonCardGrid padded />
      ) : mixed ? (
        <>
          {filter != null && filters[filter] ? (
            <Text style={[s.secTitle, { color: t.ink }]}>{filters[filter].label}</Text>
          ) : null}
          <AdventureMix items={shown} t={t} playFeatured={videoAllowed && featuredOnScreen} />
          {hasMore ? (
            <Pressable onPress={onLoadMore} disabled={loadingMore} style={[s.more, { borderColor: t.accent }]} accessibilityRole="button">
              {loadingMore ? <ActivityIndicator color={t.accent} /> : <Text style={[s.moreText, { color: t.accent }]}>Show more</Text>}
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          {spot.length ? (
            <View>
              <Text style={[s.secTitle, { color: t.ink, fontFamily: t.serif ? SERIF : undefined }]}>{t.spotlight}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" contentContainerStyle={{ paddingHorizontal: RAIL_PAD, gap: RAIL_GAP, paddingBottom: 6 }} ref={snap.setRef} {...snap.props}>
                {spot.map((a) => <Spotlight key={`s-${a._id}`} a={a} t={t} />)}
              </ScrollView>
            </View>
          ) : null}

          <Text style={[s.secTitle, { color: t.ink, fontFamily: t.serif ? SERIF : undefined }]}>
            {query
              ? `Results for "${query}"`
              : refining
              ? [when === 'this' ? 'This weekend' : when === 'next' ? 'Next weekend' : null, { price: 'Lowest price first', soon: 'Leaving soonest', easy: 'Easiest first', rec: null }[sortBy]].filter(Boolean).join(' · ')
              : filter != null && filters[filter] ? filters[filter].label : t.listTitle}
          </Text>
          {rest.length === 0 && !spot.length ? (
            <Text style={[s.empty, { color: t.muted }]}>{query ? `Nothing matches "${query}" yet.` : `No ${title.toLowerCase()} found yet.`}</Text>
          ) : (
            <View style={[s.list, twoUp && s.listTwo]}>
              {rest.map((a, i) => (
                <View key={a._id || i} style={twoUp ? s.cell : undefined}><Card a={a} t={t} /></View>
              ))}
            </View>
          )}

          {hasMore && filter == null ? (
            <Pressable onPress={onLoadMore} disabled={loadingMore} style={[s.more, { borderColor: t.accent }]} accessibilityRole="button">
              {loadingMore ? <ActivityIndicator color={t.accent} /> : <Text style={[s.moreText, { color: t.accent }]}>Show more</Text>}
            </Pressable>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const CELL_W = Math.floor((FULL_W - 12) / 2);

const s = StyleSheet.create({
  passCard: { flexDirection: 'row', borderRadius: 18, borderWidth: 1, overflow: 'hidden', minHeight: 128 },
  passImg: { width: 116, alignSelf: 'stretch' },
  passPill: { position: 'absolute', left: 8, top: 8 },
  passTear: { width: 0, borderLeftWidth: 1.5, borderStyle: 'dashed', marginVertical: 10 },
  passNotch: { position: 'absolute', left: -8, width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  passBody: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 6 },
  passTitle: { fontSize: 16, fontWeight: '800', lineHeight: 21 },
  passFoot: { flexDirection: 'row', alignItems: 'center', marginTop: 'auto', gap: 6 },
  passPrice: { fontSize: 16, fontWeight: '900' },
  pressed: { transform: [{ scale: 0.985 }] },
  hero: { height: 320, justifyContent: 'flex-end', backgroundColor: '#1f2937' },
  back: { position: 'absolute', top: 12, left: 16, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  heroBody: { padding: 18 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  eyebrowText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 1.4 },
  heroH: { color: '#fff', fontSize: 36, fontWeight: '900', letterSpacing: -1, lineHeight: 40, marginTop: 10 },
  heroUpper: { fontSize: 40, letterSpacing: -0.5, lineHeight: 42 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 13.5, marginTop: 8, lineHeight: 19 },
  glass: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 12 },
  glassText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontSize: 13, fontWeight: '700' },
  secTitle: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4, paddingHorizontal: 16, marginTop: 14, marginBottom: 12 },
  empty: { textAlign: 'center', paddingVertical: 30, fontSize: 14 },
  list: { paddingHorizontal: 16, gap: 16 },
  listTwo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14, gap: 0 },
  cell: { width: CELL_W },
  more: { marginHorizontal: 16, marginTop: 18, borderWidth: 1.5, borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
  moreText: { fontSize: 14, fontWeight: '800' },
  state: { paddingVertical: 60, alignItems: 'center' },

  rating: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  ratingPhoto: { backgroundColor: 'rgba(0,0,0,0.55)' },
  ratingText: { fontSize: 12, fontWeight: '800' },
  ratingCount: { fontSize: 11, fontWeight: '600' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '70%' },
  metaText: { fontSize: 12.5, fontWeight: '600' },
  from: { fontSize: 10.5, fontWeight: '700' },
  price: { fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  footRow: { flexDirection: 'row', alignItems: 'flex-end' },
  pill: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3 },
  pillLow: { top: undefined, bottom: 12 },

  spot: { width: FULL_W, height: 280, borderRadius: 26, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: '#111' },
  spotTop: { flexDirection: 'row', padding: 14, alignItems: 'center' },
  spotFoot: { padding: 16, gap: 6 },
  spotTitle: { color: '#fff', fontSize: 23, fontWeight: '900', letterSpacing: -0.4, lineHeight: 27, textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 8 },
  spotPrice: { color: '#fff', fontSize: 20, fontWeight: '900' },
  spotFrom: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },

  // arch (heritage / spiritual)
  archCard: { borderRadius: 26, borderWidth: 1, overflow: 'hidden', padding: 10 },
  archImg: { height: 210, borderTopLeftRadius: 120, borderTopRightRadius: 120, borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  archBody: { paddingHorizontal: 6, paddingTop: 12, paddingBottom: 4, gap: 8 },
  archTitle: { fontSize: 19, fontWeight: '700', lineHeight: 24 },
  stubLine: { borderTopWidth: 1, borderStyle: 'dashed', marginTop: 2 },

  // journal (wildlife)
  journal: { borderRadius: 18, borderWidth: 1, overflow: 'hidden', padding: 8, height: 330 },
  journalImg: { height: 140, borderRadius: 12 },
  tape: { position: 'absolute', top: -4, left: '35%', width: 46, height: 16, transform: [{ rotate: '-4deg' }] },
  journalBody: { flex: 1, paddingTop: 10, paddingHorizontal: 4, gap: 6 },
  fieldTag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, maxWidth: '100%' },
  fieldTagText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 1 },
  journalTitle: { fontSize: 14.5, fontWeight: '800', lineHeight: 19 },

  // ticket (theme parks)
  ticket: { borderRadius: 24, overflow: 'hidden', shadowColor: '#7C3AED', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  ticketImg: { height: 220, justifyContent: 'flex-end' },
  admit: { position: 'absolute', top: 14, right: -30, transform: [{ rotate: '35deg' }], paddingHorizontal: 34, paddingVertical: 4 },
  admitText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 2 },
  ticketCaption: { padding: 16, gap: 6 },
  ticketTitle: { color: '#fff', fontSize: 21, fontWeight: '900', letterSpacing: -0.4, lineHeight: 25 },
  ticketStub: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  notch: { position: 'absolute', top: -10, width: 20, height: 20, borderRadius: 10 },
  notchL: { left: -10 },
  notchR: { right: -10 },
  ticketPrice: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  ticketPriceText: { color: '#fff', fontSize: 16, fontWeight: '900' },

  // poster (adventure)
  poster: { height: 360, borderRadius: 24, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: '#171B22' },
  // Hero deck
  deckHero: { paddingTop: 64, paddingBottom: 18, overflow: 'hidden' },
  deckGlow: { position: 'absolute', left: 0, right: 0, top: 150, height: 380 },
  deckPh: { backgroundColor: '#1F2937', borderColor: 'rgba(255,255,255,0.12)' },
  deckText: { paddingHorizontal: 20, alignItems: 'center' },
  deck: { height: DECK_H + 40, marginTop: 24, alignItems: 'center', justifyContent: 'center' },
  deckCard: {
    position: 'absolute', width: DECK_W, height: DECK_H, borderRadius: 22, overflow: 'hidden',
    borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: '#1f2937',
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 10 },
  },
  deckPrice: { position: 'absolute', top: 8, right: 8, backgroundColor: '#F97316', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  deckPriceText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  deckName: {
    position: 'absolute', left: 10, right: 10, bottom: 10, color: '#FFE135', fontFamily: fonts.display, fontSize: 20, lineHeight: 22, letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 },
  },

  // Mixed adventure layout
  mxFeat: { height: 470, borderRadius: 28, overflow: 'hidden', backgroundColor: '#1f2937', shadowColor: '#F97316', shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 6 },
  mxFeatChip: { position: 'absolute', top: 16, left: 16, backgroundColor: '#F97316', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  mxFeatChipText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.6 },
  mxFeatBody: { position: 'absolute', left: 18, right: 18, bottom: 18, gap: 8 },
  mxFeatName: {
    color: '#FFE135', fontFamily: fonts.display, fontSize: 50, lineHeight: 52, letterSpacing: 0.4,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 3 },
  },
  mxFeatLine: { color: 'rgba(255,255,255,0.9)', fontSize: 14, lineHeight: 20, fontWeight: '500' },
  mxFeatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  mxFeatPrice: { color: '#fff', fontSize: 26, fontWeight: '900' },
  mxFeatFrom: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  mxBook: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 46, paddingHorizontal: 20, borderRadius: 999, backgroundColor: '#F97316' },
  mxBookText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  mxHead: { paddingHorizontal: 16, marginTop: 34, marginBottom: 12, gap: 2 },
  mxHeadTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  mxHeadSub: { fontSize: 13 },
  mxRail: { gap: 12, paddingHorizontal: 16, paddingBottom: 4 },
  mxMini: { width: 156, borderRadius: 20, overflow: 'hidden' },
  mxMiniPhoto: { height: 168, justifyContent: 'flex-end' },
  mxGrid: { borderRadius: 20, overflow: 'hidden' },
  mxGridPhoto: { height: 196, justifyContent: 'flex-end' },
  mxMasonry: { paddingHorizontal: 16, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  mxCol: { flex: 1, gap: 12 },
  mxPer: { fontSize: 11, fontWeight: '500' },
  mxWide: { width: 286, borderRadius: 22, overflow: 'hidden' },
  mxWidePhoto: { height: 168, justifyContent: 'flex-end' },
  mxName: {
    marginHorizontal: 12, marginBottom: 10, color: '#FFE135', fontFamily: fonts.display, letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 },
  },
  mxTag: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  mxTagText: { color: '#111827', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  mxStub: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 12, gap: 3 },
  mxWhen: { color: '#FB923C', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 },
  mxPlace: { fontSize: 12 },
  mxRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mxPrice: { fontSize: 16, fontWeight: '900' },
  mxDiff: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  mxDiffDot: { width: 7, height: 7, borderRadius: 4 },
  mxDiffText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  // Seats, stats, includes, hearts, swipe dots
  mxSeats: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: '#E11D48', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 6 },
  mxSeatsFloat: { position: 'absolute', top: 10, left: 10, marginBottom: 0 },
  mxSeatsText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.2 },
  mxStats: { gap: 6, marginTop: 4 },
  mxStatsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 5 },
  mxStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mxStatText: { fontSize: 11.5, fontWeight: '600' },
  mxInc: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(249,115,22,0.12)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2.5 },
  mxIncText: { color: '#FDBA74', fontSize: 10, fontWeight: '700' },
  mxFeatIncRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  mxIncGlass: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  mxIncGlassText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  mxHeart: { position: 'absolute', top: 8, right: 8, zIndex: 3 },
  mxHeartBig: { position: 'absolute', top: 14, right: 14, zIndex: 3 },
  mxGridNameWrap: { position: 'absolute', left: 12, right: 12, bottom: 14 },
  mxDots: { position: 'absolute', bottom: 5, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  mxDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  mxDotOn: { width: 14, backgroundColor: '#fff' },
  chipSep: { width: 1, height: 22, alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 2 },
  mxGo: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F97316', alignItems: 'center', justifyContent: 'center' },

  posterTop: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  neon: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: 'rgba(0,0,0,0.4)' },
  neonText: { fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  posterFoot: { padding: 16, gap: 6 },
  posterCity: { fontSize: 11.5, fontWeight: '900', letterSpacing: 2 },
  posterTitle: { color: '#fff', fontSize: 25, fontWeight: '900', lineHeight: 28, letterSpacing: -0.3 },
  posterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  posterPrice: { color: '#fff', fontSize: 20, fontWeight: '900' },
  posterFrom: { fontSize: 11, fontWeight: '800', color: '#8A93A3', letterSpacing: 1 },
  go: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  goText: { color: '#0E1116', fontSize: 13, fontWeight: '900', letterSpacing: 1 },

  // wave (water)
  wave: { borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  waveImg: { height: 200 },
  waveSvg: { position: 'absolute', left: 0, right: 0, bottom: -1 },
  waveBody: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4, gap: 8 },
  waveTitle: { fontSize: 18, fontWeight: '800', lineHeight: 23 },

  // soft (wellness)
  soft: { borderRadius: 30, overflow: 'hidden', padding: 10, shadowColor: '#2F6B4F', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  softImg: { height: 200, borderRadius: 22 },
  softBody: { padding: 10, paddingTop: 14, gap: 8 },
  softTitle: { fontSize: 20, fontWeight: '600', lineHeight: 26 },
  softPrice: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  softPriceText: { fontSize: 14, fontWeight: '800' },

  // board (transport)
  board: { flexDirection: 'row', gap: 12, borderRadius: 18, borderWidth: 1, padding: 10, alignItems: 'center' },
  boardImg: { width: 86, height: 86, borderRadius: 14 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeTxt: { flexShrink: 1, fontSize: 15.5, fontWeight: '900' },
  boardTitle: { fontSize: 15, fontWeight: '800', lineHeight: 19 },
  boardSub: { fontSize: 11.5 },
  boardMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  gate: { borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  gateText: { color: '#FFC72C', fontSize: 9.5, fontWeight: '900', letterSpacing: 1 },
  boardDur: { fontSize: 11.5, fontWeight: '700' },
  boardPrice: { fontSize: 16, fontWeight: '900' },

  // fresh (groups)
  fresh: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  freshImg: { aspectRatio: 16 / 9 },
  freshTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 },
  freshBody: { padding: 14, gap: 8 },
  freshTitle: { fontSize: 17, fontWeight: '800', lineHeight: 22 },
});

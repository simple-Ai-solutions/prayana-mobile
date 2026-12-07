// "Happening now": a curated spotlight near the top of home. One strong pick
// from each thing we sell (a trek, a holiday deal, a Divya Darshana yatra, an
// adventure, outstation cabs, the travel eSIM), each full width on a real
// photo with a LIVE reason to tap and its own button. It slides by itself
// every five seconds (the active dot fills like a story bar) and pauses
// while touched.
//
// Live tags come only from real data: seats left on the next departure, real
// bookings, a real discount, real views. Where there is nothing true to say,
// the tag names the category instead. Photos only: home keeps video off.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, Animated, Easing } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { spacing } from '@prayana/shared-ui';
import { activityMarketplaceAPI, holidayPackagesAPI, cabAPI, esimAPI } from '@prayana/shared-services';
import { retryOnce } from '../../lib/retryOnce';
import { normalizeImageUrl, sizedImageUrl } from '../../lib/imageUrl';
import { coverPhotoFor } from '../../lib/coverPhotos';
import { posterName, isTrekking, regionOf } from '../../lib/trekPoster';
import { assignDealClips } from '../../lib/dealClips';
import { countryImage } from '../../lib/countryAssets';
import { useSeats } from '../../lib/seats';
import { SectionHeader } from './SectionHeader';
import { RailPlaceholder } from './HomeRails';
import { PressableScale } from '../ui/PressableScale';

// ~85% wide so the next card peeks in from the right (it reads as swipeable),
// and shorter than square so the rails below stay in view.
const CARD_W = Math.floor(Dimensions.get('window').width * 0.85);
const CARD_H = Math.round(CARD_W * 0.9);
const PHOTO_H = Math.round(CARD_H * 0.58);

// The solid panel under the photo, one rich colour per category, so the rail
// reads as a row of colours and the text never sits on a weak photo.
const PANEL: Record<string, string> = {
  Trek: '#14532D',
  'Holiday deal': '#0F4C5C',
  'Divya Darshana': '#9A3412',
  Adventure: '#7F1D1D',
  'Outstation cabs': '#1F2937',
  'Travel eSIM': '#3B0764',
};
const GAP = 12;
const AUTO_MS = 5000;
const DAY3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Spot = {
  key: string;
  kind: string;
  accent: string;
  image?: string;
  name: string;
  line: string;
  price?: string;
  strike?: string;
  /** A true reason to act now (red tag), else null. */
  live: string | null;
  /** A true, useful fact when there's nothing urgent (tag in the panel colour). */
  fact?: string | null;
  /** Which part of the photo to keep when cropping (expo-image contentPosition). */
  focus?: 'top' | 'center' | 'bottom';
  /** What the price is for: " + GST", " /person", " one way"... */
  unit?: string;
  cta: string;
  href: string;
  /** The trek: check seats on its next departure (YYYY-MM-DD). */
  seats?: { id: string; date: string };
};

/** "AYODHYA PILGRIMAGE" -> "Ayodhya Pilgrimage"; mixed case is left alone. */
const nice = (t: string) => {
  const x = String(t || '').trim();
  return x === x.toUpperCase() ? x.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()) : x;
};
const inr = (n?: number) => Math.round(Number(n || 0)).toLocaleString('en-IN');
const firstImage = (images?: any[]): string | undefined => {
  const list = (Array.isArray(images) ? images : []).filter((i) => i?.url);
  const pick = list.find((i) => i.isPrimary) || list[0];
  return pick?.url ? normalizeImageUrl(pick.url) : undefined;
};
const listOf = (res: any, key: string): any[] => (Array.isArray(res?.data) ? res.data : res?.data?.[key] || []);
const popularity = (a: any) => (Number(a?.stats?.totalBookings) || 0) * 20 + (Number(a?.stats?.viewCount) || 0);
const dayOf = (iso?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

// ── The picks ───────────────────────────────────────────────────────────

async function trekSpot(): Promise<Spot | null> {
  const res = await retryOnce(() => activityMarketplaceAPI.searchActivities({ category: 'Trekking', limit: 40, page: 1 } as any));
  const a = listOf(res, 'activities')
    .filter((x) => (!x.source || x.source === 'internal') && /\b(trek|hike|peak)\b/i.test(x.title || '') && (coverPhotoFor(x) || firstImage(x.images)))
    .sort((x, y) => popularity(y) - popularity(x))[0];
  if (!a) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const next = (a.upcomingDates || []).map(dayOf).find((d: Date | null) => d && d >= today) || null;
  const bookings = Number(a.stats?.totalBookings) || 0;
  const iso = next ? `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}` : null;
  return {
    key: `trek:${a._id}`,
    kind: 'Trek',
    accent: '#F97316',
    image: coverPhotoFor(a) || firstImage(a.images),
    name: nice(posterName(a.title || '', true).name || a.title),
    line: [a.duration?.label, regionOf(a, true)].filter(Boolean).join(' · '),
    price: `₹${inr(a.platformSellingPrice || a.pricing?.basePrice)}`,
    live: bookings >= 2 ? `Booked ${bookings} times` : null,
    fact: next ? `Next trek ${DAY3[next.getDay()]} ${next.getDate()} ${MON3[next.getMonth()]}` : null,
    unit: ' + GST',
    cta: 'Book trek',
    href: `/activity/${a._id}`,
    seats: iso ? { id: String(a._id), date: iso } : undefined,
  };
}

// Hand-picked real photos for deal destinations whose clip poster is weak
// (Andaman's is plain blue water). Checked by eye 2026-12-07.
const DEAL_PHOTOS: { test: RegExp; url: string }[] = [
  { test: /andaman/i, url: 'https://prayanaai.com/images/place-specific/ChIJk6pG0prTiDARvRqcSV6kYqU/img-1_google_places_02fc7066.jpg' },
];

async function holidaySpot(): Promise<Spot | null> {
  const res = await retryOnce(() => holidayPackagesAPI.getValueDeals({ maxPrice: 25000, limit: 6, only: 'Thailand,Indonesia,Andaman & Nicobar Islands' }));
  const deals: any[] = res?.data || [];
  const p = deals.find((d) => d.platformDiscountPercent > 0 && d.platformMRP > (d.platformSellingPrice || 0)) || deals[0];
  if (!p) return null;
  const clip = assignDealClips(deals)[p._id];
  const sell = p.platformSellingPrice || p.pricing?.startingFrom;
  const off = p.platformDiscountPercent > 0 && p.platformMRP > sell;
  return {
    key: `holiday:${p._id}`,
    kind: 'Holiday deal',
    accent: '#14B8A6',
    image: DEAL_PHOTOS.find((d) => d.test.test(p.dealDestination || p.title || ''))?.url || (clip ? clip.replace(/\.mp4$/, '.jpg') : firstImage(p.images)),
    name: nice(String(p.dealDestination || p.title).split(/\s*&\s*Nicobar/i)[0]),
    line: [p.duration?.nights ? `${p.duration.nights}N / ${p.duration.days}D` : null, (String(p.title).split(/\s+[—–-]\s+/)[1] || '').replace(/\s*\([^)]*\)/g, '').trim() || null].filter(Boolean).join(' · '),
    price: sell ? `₹${inr(sell)}` : undefined,
    strike: off ? `₹${inr(p.platformMRP)}` : undefined,
    live: off ? `${Math.round(p.platformDiscountPercent)}% off` : null,
    cta: 'View deal',
    href: `/packages/${encodeURIComponent(p._id)}`,
  };
}

// Hand-picked real photos (Google Places photos we host) for the yatras we
// feature, because a package's first photo is often a dull, grey one. Checked
// by eye 2026-12-07. Matched on the title.
const YATRA_PHOTOS: { test: RegExp; url: string }[] = [
  { test: /kedar|do ?dham|char ?dham|badrinath/i, url: 'https://prayanaai.com/images/place-specific/ChIJtbCmiuA-CDkRAu4Clouuvds/img-1_google_places_ac225757.jpg' },
  { test: /kashi|varanasi|banaras/i, url: 'https://prayanaai.com/images/places/varanasi/dashashwamedh-ghat/google_places_60181a2b.jpg' },
];

/** Kedarnath, Badrinath and the Char Dham shrines close for winter (roughly
 *  November to April), so we only feature them May to October. */
const himalayanOpen = () => { const m = new Date().getMonth(); return m >= 4 && m <= 9; };

/** The next departure still open with seats, if the package runs fixed dates. */
function nextDeparture(p: any): { date: Date; left: number } | null {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const open = (Array.isArray(p?.departures) ? p.departures : [])
    .map((d: any) => ({ date: dayOf(d?.startDate), left: (Number(d?.availableSlots) || 0) - (Number(d?.bookedSlots) || 0), status: d?.status }))
    .filter((d: any) => d.date && d.date >= today && d.left > 0 && (!d.status || d.status === 'open'))
    .sort((a: any, b: any) => a.date - b.date);
  return open[0] ? { date: open[0].date, left: open[0].left } : null;
}

async function yatraSpot(): Promise<Spot | null> {
  const res = await retryOnce(() => holidayPackagesAPI.search({ category: 'Pilgrimage', limit: 40 }));
  const list = listOf(res, 'packages').filter((x) => firstImage(x.images));
  // Feature a trip people dream of: a famous yatra that is open this season,
  // a proper few days, and fixed dates coming up if any.
  const score = (x: any) =>
    (/kedar|char ?dham|badrinath|do ?dham/i.test(x.title || '') ? (himalayanOpen() ? 30 : -100) : 0) +
    (nextDeparture(x) ? 15 : 0) +
    (/kashi|varanasi|tirupati|amarnath|vaishno|rameshwaram|jyotirling/i.test(x.title || '') ? 20 : 0) +
    (/ayodhya|puri|dwarka|shirdi/i.test(x.title || '') ? 8 : 0) +
    Math.min(Number(x.duration?.nights) || 0, 6) * 3;
  const p = list.slice().sort((x, y) => score(y) - score(x))[0];
  if (!p) return null;
  const sell = p.platformSellingPrice || p.pricing?.startingFrom;
  const dep = nextDeparture(p);
  return {
    key: `yatra:${p._id}`,
    kind: 'Divya Darshana',
    accent: '#F59E0B',
    image: YATRA_PHOTOS.find((y) => y.test.test(p.title || ''))?.url || firstImage(p.images),
    name: nice(String(p.title).split(/\s+[—–-]\s+|:|\(/)[0]),
    line: [p.duration?.nights ? `${p.duration.nights}N / ${p.duration.days}D` : null, 'Darshan, stay & travel'].filter(Boolean).join(' · '),
    price: sell ? `₹${inr(sell)}` : undefined,
    live: dep && dep.left <= 10 ? `${dep.left} seats left` : null,
    fact: dep ? `Next departure ${dep.date.getDate()} ${MON3[dep.date.getMonth()]}` : 'Darshan open all year',
    cta: 'Plan yatra',
    href: `/packages/${encodeURIComponent(p._id)}`,
  };
}

async function adventureSpot(): Promise<Spot | null> {
  const res = await retryOnce(() => activityMarketplaceAPI.searchActivities({ category: 'Adventure', limit: 40, page: 1 } as any));
  const a = listOf(res, 'activities')
    .filter((x) => !isTrekking(x) && /bungee|bungy|paraglid|rafting|zipline|skydiv|scuba/i.test(x.title || '') && firstImage(x.images))
    .sort((x, y) => popularity(y) - popularity(x))[0];
  if (!a) return null;
  const views = Number(a.stats?.viewCount) || 0;
  return {
    key: `adv:${a._id}`,
    kind: 'Adventure',
    accent: '#EF4444',
    image: coverPhotoFor(a) || firstImage(a.images),
    name: nice(posterName(a.title || '', false).name || a.title),
    line: [a.location?.city, a.duration?.label].filter(Boolean).join(' · '),
    price: `₹${inr(a.platformSellingPrice || a.pricing?.basePrice)}`,
    live: views >= 20 ? `${views} people viewed` : null,
    fact: a.location?.city ? `In ${a.location.city}` : null,
    unit: ' + GST',
    cta: 'Book now',
    href: `/activity/${a._id}`,
  };
}

/** The next Saturday, as YYYY-MM-DD: the day people take a road trip. */
function nextSaturday(): string {
  const d = new Date(); d.setDate(d.getDate() + (((6 - d.getDay()) + 7) % 7 || 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// A real, all-in fare for a favourite weekend route, priced by the server like
// any cab search (tolls, driver and GST included). Without it, the card still
// shows, just without a price.
async function cabSpot(): Promise<Spot> {
  const base: Spot = {
    key: 'cabs',
    kind: 'Outstation cabs',
    accent: '#EAB308',
    image: 'https://prayanaai.com/self-drive/road-16.jpg',
    focus: 'bottom',
    name: 'Road trip this weekend?',
    line: 'Intercity cabs with a driver · fare shown upfront',
    live: null,
    fact: 'Fare shown upfront',
    cta: 'Get a cab',
    href: '/outstation-cabs',
  };
  try {
    const res: any = await (cabAPI as any).search({ from: 'Bengaluru, Karnataka', to: 'Madikeri, Karnataka', departureDate: nextSaturday(), pickupTime: '07:00' });
    const fares = (res?.data?.vehicles || []).map((v: any) => ({ amt: Number(v?.fare?.totalAmount) || 0, km: Number(v?.fare?.distanceKm) || 0 })).filter((f: any) => f.amt > 0);
    if (!fares.length) return base;
    const low = fares.sort((x: any, y: any) => x.amt - y.amt)[0];
    return {
      ...base,
      name: 'Bengaluru → Coorg',
      line: `${low.km ? `${low.km} km · ` : ''}driver, tolls & GST included`,
      price: `₹${inr(low.amt)}`,
      unit: ' one way',
      fact: 'All-in fare',
    };
  } catch {
    return base;
  }
}

// The cheapest Thailand-only plan from the live catalogue (our most-booked
// abroad trip), with its real data and days.
async function esimSpot(): Promise<Spot> {
  const base: Spot = {
    key: 'esim',
    kind: 'Travel eSIM',
    accent: '#8B5CF6',
    image: countryImage('TH', 1000) || undefined,
    name: 'Going abroad?',
    line: 'Data the moment you land · no SIM swap',
    live: null,
    fact: 'Works as you land',
    cta: 'Get eSIM',
    href: '/esim?country=TH',
  };
  try {
    const res: any = await esimAPI.getCatalogue({ country: 'TH' });
    const plans = (res?.data?.bundles || [])
      .filter((b: any) => Array.isArray(b?.coverages) && b.coverages.length === 1 && Number(b?.sellingPrice) > 0)
      .sort((x: any, y: any) => x.sellingPrice - y.sellingPrice);
    const b = plans[0];
    if (!b) return base;
    const data = b.isUnlimited ? 'Unlimited data' : `${b.dataAmountGB} GB`;
    return {
      ...base,
      name: 'Thailand eSIM',
      line: `${data} for ${b.durationDays} days · 5G/LTE`,
      price: `₹${inr(b.sellingPrice)}`,
      unit: ' per plan',
      live: Number(b.discountPercent) > 0 ? `${Math.round(b.discountPercent)}% off` : null,
      strike: Number(b.originalPrice) > b.sellingPrice ? `₹${inr(b.originalPrice)}` : undefined,
    };
  } catch {
    return base;
  }
}

// The order they slide in.
const SOURCES: Array<() => Promise<Spot | null>> = [trekSpot, holidaySpot, yatraSpot, adventureSpot, cabSpot, esimSpot];

// ── The card ────────────────────────────────────────────────────────────

/** The live tag on the photo: red with a true reason (seats left on the trek's
 *  next departure, a real discount...), else a small white category chip. */
function LiveTag({ spot }: { spot: Spot }) {
  const seats = useSeats(spot.seats?.id || null, spot.seats?.date || null);
  const text = seats && seats.available <= 0
    ? 'Sold out this date'
    : seats && seats.available <= 10
    ? `${seats.available} seats left`
    : spot.live;
  if (!text) {
    // Nothing urgent: a true, useful fact in the category colour.
    return (
      <View style={[s.tag, { backgroundColor: PANEL[spot.kind] || '#111827' }]}>
        <Text style={s.tagText}>{(spot.fact || spot.kind).toUpperCase()}</Text>
      </View>
    );
  }
  return (
    <View style={[s.tag, s.tagLive]}>
      <View style={s.dot} />
      <Text style={s.tagText}>{text.toUpperCase()}</Text>
    </View>
  );
}

function SpotCard({ spot }: { spot: Spot }) {
  const panel = PANEL[spot.kind] || '#111827';
  const perUnit = spot.unit ?? ' /person';
  return (
    <PressableScale
      onPress={() => router.push(spot.href as any)}
      style={() => [{ width: CARD_W }]}
      accessibilityRole="link"
      accessibilityLabel={`${spot.kind}: ${spot.name}. ${spot.line}${spot.price ? `, ${spot.price}` : ''}`}
    >
      <View style={[s.card, { backgroundColor: panel }]}>
        <View style={s.photo}>
          {spot.image ? (
            <Image source={{ uri: sizedImageUrl(spot.image, CARD_W) }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={spot.focus || 'center'} transition={250} cachePolicy="memory-disk" />
          ) : (
            <LinearGradient colors={['#374151', '#111827']} style={StyleSheet.absoluteFill} />
          )}
          {/* A soft fade into the panel colour, so photo and panel feel like one piece */}
          <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', `${panel}00`, `${panel}E6`]} locations={[0, 0.3, 0.7, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <View style={s.top} pointerEvents="none"><LiveTag spot={spot} /></View>
        </View>
        <View style={s.panel} pointerEvents="none">
          <Text style={s.kind}>{spot.kind.toUpperCase()}</Text>
          <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{spot.name}</Text>
          {!!spot.line && <Text style={s.line} numberOfLines={1}>{spot.line}</Text>}
          <View style={s.row}>
            <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              {spot.price ? <Text style={s.price}>{spot.price}<Text style={s.priceSub}>{perUnit}</Text></Text> : null}
              {spot.strike ? <Text style={s.strike}>{spot.strike}</Text> : null}
            </View>
            <View style={s.cta}>
              <Text style={[s.ctaText, { color: panel }]}>{spot.cta} →</Text>
            </View>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

// ── The rail ────────────────────────────────────────────────────────────

export function SpotlightRail() {
  // One slot per source, filled as each answers: undefined = still loading.
  const [found, setFound] = useState<(Spot | null | undefined)[]>(() => SOURCES.map(() => undefined));
  const [index, setIndex] = useState(0);
  const ref = useRef<ScrollView | null>(null);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    SOURCES.forEach((load, i) => {
      load().catch(() => null).then((spot) => {
        if (!alive) return;
        setFound((prev) => { const next = prev.slice(); next[i] = spot; return next; });
      });
    });
    return () => { alive = false; };
  }, []);

  const spots = found.filter((x): x is Spot => !!x);
  const loading = found.some((x) => x === undefined);

  // The active dot fills over five seconds, then the rail slides on. A touch
  // stops the fill; once the swipe settles the fill starts again from empty.
  const run = (from: number) => {
    progress.stopAnimation();
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: AUTO_MS, easing: Easing.linear, useNativeDriver: false })
      .start(({ finished }) => {
        if (!finished) return;
        const next = (from + 1) % spots.length;
        ref.current?.scrollTo({ x: next * (CARD_W + GAP), animated: true });
        setIndex(next);
      });
  };
  useEffect(() => {
    if (loading || spots.length < 2) return;
    run(index);
    return () => progress.stopAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, spots.length, index]);

  if (loading && spots.length < 3) {
    return <RailPlaceholder cardW={CARD_W} cardH={CARD_H} paddingTop={30} />;
  }

  return (
    <View style={s.section}>
      <SectionHeader title="Happening now" live />
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={CARD_W + GAP}
        snapToAlignment="start"
        disableIntervalMomentum
        contentContainerStyle={{ paddingLeft: spacing.lg, paddingRight: spacing.lg, gap: GAP }}
        onScrollBeginDrag={() => { progress.stopAnimation(); progress.setValue(0); }}
        onMomentumScrollEnd={(e) => {
          const i = Math.max(0, Math.min(spots.length - 1, Math.round(e.nativeEvent.contentOffset.x / (CARD_W + GAP))));
          if (i === index) run(i); else setIndex(i);
        }}
      >
        {spots.map((sp) => <SpotCard key={sp.key} spot={sp} />)}
      </ScrollView>
      <View style={s.dots}>
        {spots.map((sp, i) => i === index ? (
          <View key={sp.key} style={s.bar}>
            <Animated.View
              style={[s.barFill, { backgroundColor: sp.accent, width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
            />
          </View>
        ) : (
          <View key={sp.key} style={[s.dotBar, i < index && { backgroundColor: 'rgba(107,114,128,0.7)' }]} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  section: { paddingTop: 30, paddingBottom: 4 },
  card: { height: CARD_H, borderRadius: 22, overflow: 'hidden' },
  photo: { height: PHOTO_H, overflow: 'hidden', backgroundColor: '#1F2937' },
  top: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  tagLive: { backgroundColor: '#E11D48' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  tagText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  panel: { flex: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, justifyContent: 'space-between' },
  kind: { color: 'rgba(255,255,255,0.65)', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4 },
  name: { color: '#fff', fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  line: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  strike: { color: 'rgba(255,255,255,0.55)', fontSize: 12, textDecorationLine: 'line-through' },
  price: { color: '#fff', fontSize: 19, fontWeight: '900' },
  priceSub: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '700' },
  cta: { borderRadius: 999, paddingHorizontal: 14, height: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  ctaText: { fontSize: 13.5, fontWeight: '800' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 12 },
  bar: { width: 28, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(107,114,128,0.25)' },
  barFill: { height: 6, borderRadius: 3 },
  dotBar: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(107,114,128,0.4)' },
});

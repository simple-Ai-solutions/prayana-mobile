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
import { spacing, fonts } from '@prayana/shared-ui';
import { activityMarketplaceAPI, holidayPackagesAPI } from '@prayana/shared-services';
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
const CARD_H = Math.round(CARD_W * 0.75);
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
  /** A true reason to act now, else null (the tag then names the category). */
  live: string | null;
  cta: string;
  href: string;
  /** The trek: check seats on its next departure (YYYY-MM-DD). */
  seats?: { id: string; date: string };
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
    name: (posterName(a.title || '', true).name || a.title).toUpperCase(),
    line: [next ? `Leaves ${DAY3[next.getDay()]} ${next.getDate()} ${MON3[next.getMonth()]}` : null, a.duration?.label, regionOf(a, true)].filter(Boolean).join(' · '),
    price: `₹${inr(a.platformSellingPrice || a.pricing?.basePrice)}`,
    live: bookings >= 2 ? `Booked ${bookings} times` : null,
    cta: 'Book trek',
    href: `/activity/${a._id}`,
    seats: iso ? { id: String(a._id), date: iso } : undefined,
  };
}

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
    image: clip ? clip.replace(/\.mp4$/, '.jpg') : firstImage(p.images),
    name: String(p.dealDestination || p.title).split(/\s*&\s*Nicobar/i)[0].toUpperCase(),
    line: [p.duration?.nights ? `${p.duration.nights}N / ${p.duration.days}D` : null, String(p.title).split(/\s+[—–-]\s+/)[1] || null].filter(Boolean).join(' · '),
    price: sell ? `₹${inr(sell)}` : undefined,
    strike: off ? `₹${inr(p.platformMRP)}` : undefined,
    live: off ? `${Math.round(p.platformDiscountPercent)}% off` : null,
    cta: 'View deal',
    href: `/packages/${encodeURIComponent(p._id)}`,
  };
}

async function yatraSpot(): Promise<Spot | null> {
  const res = await retryOnce(() => holidayPackagesAPI.search({ category: 'Pilgrimage', limit: 12 }));
  const list = listOf(res, 'packages').filter((x) => firstImage(x.images));
  const p = list.find((x) => /kedar|char dham|badrinath|kashi|varanasi|tirupati|ayodhya/i.test(x.title || '')) || list[0];
  if (!p) return null;
  const sell = p.platformSellingPrice || p.pricing?.startingFrom;
  return {
    key: `yatra:${p._id}`,
    kind: 'Divya Darshana',
    accent: '#F59E0B',
    image: firstImage(p.images),
    name: String(p.title).split(/\s+[—–-]\s+|:|\(/)[0].trim().toUpperCase(),
    line: [p.duration?.nights ? `${p.duration.nights}N / ${p.duration.days}D` : null, 'Darshan, stay & travel'].filter(Boolean).join(' · '),
    price: sell ? `₹${inr(sell)}` : undefined,
    live: null,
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
    name: (posterName(a.title || '', false).name || a.title).toUpperCase(),
    line: [a.location?.city, a.duration?.label].filter(Boolean).join(' · '),
    price: `₹${inr(a.platformSellingPrice || a.pricing?.basePrice)}`,
    live: views >= 20 ? `${views} people viewed` : null,
    cta: 'Book now',
    href: `/activity/${a._id}`,
  };
}

const CAB_SPOT: Spot = {
  key: 'cabs',
  kind: 'Outstation cabs',
  accent: '#EAB308',
  image: 'https://prayanaai.com/self-drive/road-05.jpg',
  name: 'ROAD TRIP?',
  line: 'Intercity cabs with a driver · fare shown upfront',
  live: null,
  cta: 'Get a cab',
  href: '/outstation-cabs',
};

const ESIM_SPOT: Spot = {
  key: 'esim',
  kind: 'Travel eSIM',
  accent: '#8B5CF6',
  image: countryImage('TH', 1000) || undefined,
  name: 'GOING ABROAD?',
  line: 'Data the moment you land · no SIM swap',
  live: null,
  cta: 'Get eSIM',
  href: '/esim',
};

// The order they slide in.
const SOURCES: Array<() => Promise<Spot | null>> = [trekSpot, holidaySpot, yatraSpot, adventureSpot];

// ── The card ────────────────────────────────────────────────────────────

/** The live tag: seats left on the trek's next departure when few remain, else the spot's own reason. */
function LiveTag({ spot }: { spot: Spot }) {
  const seats = useSeats(spot.seats?.id || null, spot.seats?.date || null);
  const text = seats && seats.available <= 0
    ? 'Sold out this date'
    : seats && seats.available <= 10
    ? `${seats.available} seats left`
    : spot.live;
  return (
    <View style={[s.tag, { backgroundColor: text ? 'rgba(225,29,72,0.92)' : 'rgba(17,24,39,0.6)' }]}>
      <View style={[s.dot, { backgroundColor: text ? '#fff' : spot.accent }]} />
      <Text style={s.tagText}>{(text || spot.kind).toUpperCase()}</Text>
    </View>
  );
}

function SpotCard({ spot }: { spot: Spot }) {
  const perUnit = spot.kind === 'Trek' || spot.kind === 'Adventure' ? ' + GST' : ' /person';
  return (
    <PressableScale
      onPress={() => router.push(spot.href as any)}
      style={() => [{ width: CARD_W }]}
      accessibilityRole="link"
      accessibilityLabel={`${spot.kind}: ${spot.name}. ${spot.line}${spot.price ? `, ${spot.price}` : ''}`}
    >
      <View style={s.card}>
        {spot.image ? (
          <Image source={{ uri: sizedImageUrl(spot.image, CARD_W) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" />
        ) : (
          <LinearGradient colors={['#374151', '#111827']} style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient
          colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.92)']}
          locations={[0, 0.25, 0.42, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {/* The category's colour along the top edge */}
        <View style={[s.strip, { backgroundColor: spot.accent }]} />
        <View style={s.top} pointerEvents="none">
          <LiveTag spot={spot} />
          {spot.live || spot.seats ? (
            <View style={s.kind}><Text style={s.kindText}>{spot.kind.toUpperCase()}</Text></View>
          ) : null}
        </View>
        <View style={s.body} pointerEvents="none">
          <Text style={s.name} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>{spot.name}</Text>
          {!!spot.line && <Text style={s.line} numberOfLines={1}>{spot.line}</Text>}
          <View style={s.row}>
            <View style={{ flexShrink: 1 }}>
              {spot.strike ? <Text style={s.strike}>{spot.strike}</Text> : null}
              {spot.price ? <Text style={s.price}>{spot.price}<Text style={s.priceSub}>{perUnit}</Text></Text> : null}
            </View>
            <View style={[s.cta, { backgroundColor: spot.accent }]}>
              <Text style={[s.ctaText, spot.accent === '#EAB308' && { color: '#111827' }]}>{spot.cta} →</Text>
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

  const spots = [...found.filter((x): x is Spot => !!x), CAB_SPOT, ESIM_SPOT];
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

  if (loading && spots.length < 4) {
    return <RailPlaceholder cardW={CARD_W} cardH={CARD_H} paddingTop={30} />;
  }

  return (
    <View style={s.section}>
      <SectionHeader title="Happening now" />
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
  card: { height: CARD_H, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1F2937' },
  strip: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  top: { position: 'absolute', top: 16, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tagText: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  kind: { backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  kindText: { color: '#111827', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  body: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 4 },
  name: {
    color: '#FFE135', fontFamily: fonts.display, fontSize: 32, lineHeight: 35, letterSpacing: 0.4,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 7, textShadowOffset: { width: 0, height: 2 },
  },
  line: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6, gap: 10 },
  strike: { color: 'rgba(255,255,255,0.6)', fontSize: 12, textDecorationLine: 'line-through' },
  price: { color: '#fff', fontSize: 20, fontWeight: '900' },
  priceSub: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '700' },
  cta: { borderRadius: 999, paddingHorizontal: 14, height: 40, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 13.5, fontWeight: '800' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 12 },
  bar: { width: 28, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(107,114,128,0.25)' },
  barFill: { height: 6, borderRadius: 3 },
  dotBar: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(107,114,128,0.4)' },
});

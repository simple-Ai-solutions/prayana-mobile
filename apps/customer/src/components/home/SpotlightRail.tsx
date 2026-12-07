// "Trending now": the five experiences people view and book most on Prayana,
// ranked #1 to #5 in the big centred carousel. Each card is the listing's own
// photo with its rank, kind, golden name, place and price laid over it.
//
// Photos only, no clips: the home page keeps video off (HOME_VIDEOS in
// HomeRails), because decoding clips while the page scrolls made it stutter.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { spacing, fonts } from '@prayana/shared-ui';
import { activityMarketplaceAPI } from '@prayana/shared-services';
import { retryOnce } from '../../lib/retryOnce';
import { normalizeImageUrl, sizedImageUrl } from '../../lib/imageUrl';
import { coverPhotoFor } from '../../lib/coverPhotos';
import { posterName, isTrekking, regionOf } from '../../lib/trekPoster';
import { SPOTLIGHT_W } from '../../lib/railLayout';
import { SpotlightCarousel } from './SpotlightCarousel';
import { SectionHeader } from './SectionHeader';
import { RailPlaceholder } from './HomeRails';
import { PressableScale } from '../ui/PressableScale';
import { HeartButton } from '../ui/HeartButton';

const ORANGE = '#EA580C';
const POSTER_RATIO = 5 / 4; // height / width: a tall 4:5 poster

const inr = (n?: number) => Math.round(Number(n || 0)).toLocaleString('en-IN');

const firstImage = (images?: any[]): string | undefined => {
  const list = (Array.isArray(images) ? images : []).filter((i) => i?.url);
  const pick = list.find((i) => i.isPrimary) || list[0];
  return pick?.url ? normalizeImageUrl(pick.url) : undefined;
};

const activityList = (res: any): any[] =>
  (Array.isArray(res?.data) ? res.data : res?.data?.activities || []);

const joinDot = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

// ── The ranking ─────────────────────────────────────────────────────────
// A real chart, so the rank numbers are honest: the experiences people view
// and book most on Prayana (stats.viewCount, stats.totalBookings; a booking
// counts for twenty views), our own listings with a real photo, top five.

const popularity = (a: any) => (Number(a?.stats?.totalBookings) || 0) * 20 + (Number(a?.stats?.viewCount) || 0);

type Ranked = {
  key: string;
  rank: number;
  kind: string;
  image?: string;
  name: string;
  line: string;
  price?: number;
  views: number;
  bookings: number;
  href: string;
  heartId: string;
};

async function loadTop(): Promise<Ranked[]> {
  const res = await retryOnce(() => activityMarketplaceAPI.searchActivities({ limit: 60, page: 1 } as any));
  const list = activityList(res)
    .filter((a) => (!a.source || a.source === 'internal') && (coverPhotoFor(a) || firstImage(a.images)))
    .sort((x, y) => popularity(y) - popularity(x))
    .slice(0, 5);
  return list.map((a, i) => {
    const trek = isTrekking(a);
    const days = a.duration?.label || (a.duration?.value ? `${a.duration.value} ${a.duration.unit || 'hours'}` : '');
    return {
      key: `top:${a._id}`,
      rank: i + 1,
      kind: trek ? 'Trek' : String((Array.isArray(a.category) ? a.category.find((c: string) => c !== 'Adventure') || a.category[0] : a.category) || a.primaryCategory || 'Experience'),
      image: coverPhotoFor(a) || firstImage(a.images),
      name: (posterName(a.title || '', trek).name || a.title || '').toUpperCase(),
      line: joinDot(regionOf(a, trek) || a.location?.city, days),
      price: a.platformSellingPrice || a.pricing?.basePrice,
      views: Number(a.stats?.viewCount) || 0,
      bookings: Number(a.stats?.totalBookings) || 0,
      href: `/activity/${a._id}`,
      heartId: String(a._id),
    };
  });
}

// ── The card ────────────────────────────────────────────────────────────

function RankCard({ item, width }: { item: Ranked; width: number }) {
  const height = Math.round(width * POSTER_RATIO);
  return (
    <PressableScale
      onPress={() => router.push(item.href as any)}
      style={() => [{ width }]}
      accessibilityRole="link"
      accessibilityLabel={`Number ${item.rank}: ${item.name}. ${item.line}${item.price ? `, from ₹${inr(item.price)}` : ''}`}
    >
      <View style={[styles.poster, { height }]}>
        {item.image ? (
          <Image source={{ uri: sizedImageUrl(item.image, width) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="memory-disk" />
        ) : (
          <LinearGradient colors={['#374151', '#111827']} style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient
          colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.9)']}
          locations={[0, 0.28, 0.45, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {/* The rank, big, like a chart */}
        <View style={styles.rankWrap} pointerEvents="none">
          <Text style={styles.rankHash}>#</Text>
          <Text style={styles.rankNum}>{item.rank}</Text>
        </View>
        <View style={styles.kind} pointerEvents="none">
          <Text style={styles.kindText}>{item.kind.toUpperCase()}</Text>
        </View>
        <HeartButton id={item.heartId} style={styles.heart} />
        <View style={styles.body} pointerEvents="none">
          {item.bookings > 0 ? (
            <View style={styles.hot}><Text style={styles.hotText}>🔥 Booked {item.bookings === 1 ? 'once' : `${item.bookings} times`}</Text></View>
          ) : item.views >= 20 ? (
            <View style={styles.hotGlass}><Text style={styles.hotText}>{item.views} views</Text></View>
          ) : null}
          <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65}>{item.name}</Text>
          {!!item.line && <Text style={styles.line} numberOfLines={1}>{item.line}</Text>}
          <View style={styles.row}>
            {item.price ? (
              <Text style={styles.price}>₹{inr(item.price)}<Text style={styles.priceSub}> + GST</Text></Text>
            ) : <View />}
            <View style={styles.go}><Text style={styles.goArrow}>→</Text></View>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

// ── The rail ────────────────────────────────────────────────────────────

export function SpotlightRail() {
  const [top, setTop] = useState<Ranked[] | null>(null);

  useEffect(() => {
    let alive = true;
    loadTop().then((t) => alive && setTop(t)).catch(() => alive && setTop([]));
    return () => { alive = false; };
  }, []);

  if (top === null) {
    return <RailPlaceholder cardW={SPOTLIGHT_W} cardH={Math.round(SPOTLIGHT_W * POSTER_RATIO)} centered />;
  }
  if (top.length < 3) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title="Trending now" />
      <Text style={styles.sub}>Most viewed and booked on Prayana</Text>
      <SpotlightCarousel
        data={top}
        keyExtractor={(p) => p.key}
        itemWidth={SPOTLIGHT_W}
        accent={ORANGE}
        renderItem={(p, _i, width) => <RankCard item={p} width={width} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 36, paddingBottom: 4 },
  sub: { marginTop: -8, marginBottom: 10, paddingHorizontal: spacing.lg, fontSize: 13, color: '#6B7280' },
  poster: { borderRadius: 24, overflow: 'hidden', backgroundColor: '#1F2937' },
  rankWrap: { position: 'absolute', top: 10, left: 14, flexDirection: 'row', alignItems: 'flex-start' },
  rankHash: { color: '#F97316', fontFamily: fonts.display, fontSize: 24, lineHeight: 34, marginRight: 1 },
  rankNum: {
    color: '#fff', fontFamily: fonts.display, fontSize: 56, lineHeight: 60,
    textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 },
  },
  kind: { position: 'absolute', top: 16, right: 56, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  kindText: { color: '#111827', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  heart: { position: 'absolute', top: 10, right: 10 },
  body: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 5 },
  hot: { alignSelf: 'flex-start', backgroundColor: '#E11D48', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  hotGlass: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  hotText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  name: {
    color: '#FFE135', fontFamily: fonts.display, fontSize: 30, lineHeight: 33, letterSpacing: 0.4,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 },
  },
  line: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  price: { color: '#fff', fontSize: 20, fontWeight: '900' },
  priceSub: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '700' },
  go: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F97316', alignItems: 'center', justifyContent: 'center' },
  goArrow: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: -2 },
});

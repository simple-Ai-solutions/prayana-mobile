// "Trending now": one pick from each thing we sell, in the big centred
// carousel. A trek, a bungee jump, a holiday package, a Divya Darshana yatra
// and the travel eSIM, each on a tall photo with its kind tagged at the top
// and the title and one line underneath.
//
// Photos only, no clips: the home page already keeps video off
// (HOME_VIDEOS in HomeRails) because decoding clips while the page scrolls
// made it stutter, and a photo costs a fraction of the data.
//
// Each pick loads on its own. One that fails or finds nothing is left out,
// so the rail never waits on its slowest source or shows an empty card.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTheme, spacing, fonts } from '@prayana/shared-ui';
import { activityMarketplaceAPI, holidayPackagesAPI } from '@prayana/shared-services';
import { retryOnce } from '../../lib/retryOnce';
import { normalizeImageUrl, sizedImageUrl } from '../../lib/imageUrl';
import { trekArtFor } from '../../lib/trekArt';
import { assignDealClips } from '../../lib/dealClips';
import { countryImage } from '../../lib/countryAssets';
import { SPOTLIGHT_W } from '../../lib/railLayout';
import { SpotlightCarousel } from './SpotlightCarousel';
import { SectionHeader } from './SectionHeader';
import { RailPlaceholder } from './HomeRails';
import { PressableScale } from '../ui/PressableScale';
import { HeartButton } from '../ui/HeartButton';

const ORANGE = '#EA580C';
const POSTER_RATIO = 5 / 4; // height / width: a tall 4:5 poster

type Pick = {
  key: string;
  kind: string;
  image?: string;
  title: string;
  subtitle: string;
  href: string;
  /** Activity id, for the save heart. Packages and the eSIM have none. */
  heartId?: string;
};

const inr = (n?: number) => Math.round(Number(n || 0)).toLocaleString('en-IN');

const firstImage = (images?: any[]): string | undefined => {
  const list = (Array.isArray(images) ? images : []).filter((i) => i?.url);
  const pick = list.find((i) => i.isPrimary) || list[0];
  return pick?.url ? normalizeImageUrl(pick.url) : undefined;
};

const activityList = (res: any): any[] =>
  (Array.isArray(res?.data) ? res.data : res?.data?.activities || []);
const packageList = (res: any): any[] =>
  (Array.isArray(res?.data) ? res.data : res?.data?.packages || []);

const fromPrice = (n?: number) => (n ? `from ₹${inr(n)}` : '');
const joinDot = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

// ── The five picks ──────────────────────────────────────────────────────

async function trekPick(): Promise<Pick | null> {
  const res = await retryOnce(() =>
    activityMarketplaceAPI.searchActivities({ category: 'Trekking', limit: 12, page: 1, sort: 'rating' }));
  const a = activityList(res).find((x) => (!x.source || x.source === 'internal') && firstImage(x.images));
  if (!a) return null;
  return {
    key: `trek:${a._id}`,
    kind: 'Trek',
    image: trekArtFor(a)?.poster || firstImage(a.images),
    title: a.title,
    subtitle: joinDot(a.location?.city, fromPrice(a.platformSellingPrice || a.pricing?.basePrice)),
    href: `/activity/${a._id}`,
    heartId: String(a._id),
  };
}

async function bungeePick(): Promise<Pick | null> {
  const res = await retryOnce(() =>
    activityMarketplaceAPI.searchActivities({ category: 'Adventure', q: 'bungee', limit: 12, page: 1 }));
  const jumps = activityList(res).filter((x) => /bungee jump/i.test(x.title || '') && firstImage(x.images));
  // The tallest jump makes the strongest poster; any bungee jump otherwise.
  const a = jumps.find((x) => /109\s*m/i.test(x.title)) || jumps[0];
  if (!a) return null;
  return {
    key: `bungee:${a._id}`,
    kind: 'Adventure',
    image: firstImage(a.images),
    title: a.title,
    subtitle: joinDot(a.location?.city, fromPrice(a.platformSellingPrice || a.pricing?.basePrice)),
    href: `/activity/${a._id}`,
    heartId: String(a._id),
  };
}

async function holidayPick(): Promise<Pick | null> {
  const res = await retryOnce(() =>
    holidayPackagesAPI.getValueDeals({ maxPrice: 25000, limit: 6, only: 'Thailand,Indonesia,Andaman & Nicobar Islands' }));
  const deals: any[] = res?.data || [];
  const p = deals[0];
  if (!p) return null;
  // The deal's clip poster is the sea-and-sand shot; its own photo otherwise.
  const clip = assignDealClips(deals)[p._id];
  const nights = p.duration?.nights ? `${p.duration.nights}N/${p.duration.days}D` : '';
  return {
    key: `holiday:${p._id}`,
    kind: 'Holiday package',
    image: clip ? clip.replace(/\.mp4$/, '.jpg') : firstImage(p.images),
    title: p.title,
    subtitle: joinDot(nights, fromPrice(p.platformSellingPrice || p.pricing?.startingFrom)),
    href: `/packages/${encodeURIComponent(p._id)}`,
  };
}

async function darshanaPick(): Promise<Pick | null> {
  const res = await retryOnce(() => holidayPackagesAPI.search({ category: 'Pilgrimage', limit: 12 }));
  const list = packageList(res).filter((x) => firstImage(x.images));
  // The best-known yatras first; any pilgrimage with a photo otherwise.
  const p = list.find((x) => /kedar|char dham|badrinath|kashi|varanasi|tirupati|ayodhya/i.test(x.title || '')) || list[0];
  if (!p) return null;
  return {
    key: `darshana:${p._id}`,
    kind: 'Divya Darshana',
    image: firstImage(p.images),
    title: p.title,
    subtitle: joinDot('Darshan, stay & travel', fromPrice(p.platformSellingPrice || p.pricing?.startingFrom)),
    href: `/packages/${encodeURIComponent(p._id)}`,
  };
}

// The eSIM needs no request: it is one product, sold country by country.
const ESIM_PICK: Pick = {
  key: 'esim',
  kind: 'Travel eSIM',
  image: countryImage('TH', 900) || undefined,
  title: 'Stay online abroad',
  subtitle: 'Data the moment you land · no SIM swap',
  href: '/esim',
};

// The order the cards sit in, left to right.
const SOURCES: Array<() => Promise<Pick | null>> = [trekPick, bungeePick, holidayPick, darshanaPick];

// ── The card ────────────────────────────────────────────────────────────

function SpotlightCard({ pick, width }: { pick: Pick; width: number }) {
  const { themeColors, isDarkMode } = useTheme();
  const height = Math.round(width * POSTER_RATIO);
  return (
    <PressableScale
      onPress={() => router.push(pick.href as any)}
      style={() => [{ width }]}
      accessibilityRole="link"
      accessibilityLabel={`${pick.kind}: ${pick.title}. ${pick.subtitle}`}
    >
      <View style={[styles.poster, { height, backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
        {pick.image ? (
          <Image
            source={{ uri: sizedImageUrl(pick.image, width) }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={250}
            cachePolicy="memory-disk"
          />
        ) : (
          <LinearGradient colors={['#374151', '#111827']} style={StyleSheet.absoluteFill} />
        )}
        {/* A light wash at the top so the tag reads on a bright photo. */}
        <LinearGradient
          colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']}
          locations={[0, 0.3]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.tag} pointerEvents="none">
          <View style={styles.tagDot} />
          <Text style={styles.tagText}>{pick.kind}</Text>
        </View>
        {!!pick.heartId && <HeartButton id={pick.heartId} style={styles.heart} />}
      </View>
      <Text style={[styles.title, { color: themeColors?.text || (isDarkMode ? '#fff' : '#111827') }]} numberOfLines={1}>
        {pick.title}
      </Text>
      {!!pick.subtitle && (
        <Text style={[styles.subtitle, { color: isDarkMode ? 'rgba(255,255,255,0.7)' : '#6B7280' }]} numberOfLines={1}>
          {pick.subtitle}
        </Text>
      )}
    </PressableScale>
  );
}

// ── The rail ────────────────────────────────────────────────────────────

export function SpotlightRail() {
  // One slot per source, filled as each answers: undefined = still loading.
  const [found, setFound] = useState<(Pick | null | undefined)[]>(() => SOURCES.map(() => undefined));

  useEffect(() => {
    let alive = true;
    SOURCES.forEach((load, i) => {
      load()
        .catch(() => null)
        .then((pick) => {
          if (!alive) return;
          setFound((prev) => {
            const next = prev.slice();
            next[i] = pick;
            return next;
          });
        });
    });
    return () => { alive = false; };
  }, []);

  const picks = [...found.filter((p): p is Pick => !!p), ESIM_PICK];
  const loading = found.some((p) => p === undefined);

  // Hold the space until at least two real picks are in, so the rail opens
  // with neighbours on both sides rather than growing one card at a time.
  if (loading && picks.length < 3) {
    return <RailPlaceholder cardW={SPOTLIGHT_W} cardH={Math.round(SPOTLIGHT_W * POSTER_RATIO) + 50} centered />;
  }

  return (
    <View style={styles.section}>
      <SectionHeader title="Trending now" />
      <SpotlightCarousel
        data={picks}
        keyExtractor={(p) => p.key}
        itemWidth={SPOTLIGHT_W}
        accent={ORANGE}
        renderItem={(p, _i, width) => <SpotlightCard pick={p} width={width} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 36, paddingBottom: 4 },
  poster: { borderRadius: 20, overflow: 'hidden' },
  tag: {
    position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(17,24,39,0.62)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6,
  },
  tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE },
  tagText: { color: '#fff', fontSize: 12, fontFamily: fonts.semibold },
  heart: { position: 'absolute', top: 10, right: 10 },
  title: {
    marginTop: 12, paddingHorizontal: spacing.xs, textAlign: 'center',
    fontSize: 16, fontFamily: fonts.bold,
  },
  subtitle: { marginTop: 3, paddingHorizontal: spacing.xs, textAlign: 'center', fontSize: 13 },
});

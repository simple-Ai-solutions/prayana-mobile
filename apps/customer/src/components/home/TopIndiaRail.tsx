// "Top 20 Destinations to visit in India", ported from the web home page:
//   components/collections/MasonrySection + PosterTile variant="rank"
//
// A tall photo wearing its list position as a white "#01" chip, a green "In
// season" tag when this month is a good time to go, and the name and a
// one-line strap over it; the rating and best months sit in a strip beneath.
// While a card is on screen its photos step through the place's gallery.
import { pkgPrice } from '../packages/HolidayCards';
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { PressableScale } from '../ui/PressableScale';
import { TicketTear } from '../ui/TicketTear';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight } from 'lucide-react-native';
import { useTheme, spacing } from '@prayana/shared-ui';
import { Rail, useRailPlayback, useRailClock, usePhotoStep } from './HomeRails';
import { RAIL_GAP, TWO_UP_W } from '../../lib/railLayout';
import { TOP_INDIA, TOP_INDIA_GALLERY, type TopPlace } from '../../lib/topIndia';
import { bestMonths, inSeasonNow } from '../../lib/bestSeason';
import { holidayPackagesAPI } from '@prayana/shared-services';
import { HeartButton } from '../ui/HeartButton';

// What to ask the package search for, where the card's name isn't the word
// packages use ("Himachal Pradesh" is fine; "Andaman Islands" is "Andaman").
const SEARCH_AS: Record<string, string> = { andaman: 'Andaman', rann_kutch: 'Kutch' };

// The cheapest bookable trip to each place, fetched only once a card comes
// into view (two or three at a time, never twenty at once) and kept for the
// session. null = we sell no trip there yet.
const fromPrice = new Map<string, number | null>();
const asking = new Map<string, Promise<number | null>>();
function askFromPrice(place: TopPlace): Promise<number | null> {
  if (fromPrice.has(place.id)) return Promise.resolve(fromPrice.get(place.id)!);
  if (!asking.has(place.id)) {
    asking.set(place.id, holidayPackagesAPI
      .search({ destination: SEARCH_AS[place.id] || place.name, sort: 'price_low', limit: 5 })
      .then((res: any) => {
        const list = Array.isArray(res?.data) ? res.data : res?.data?.packages || [];
        // The lowest price checkout charges among the cheapest few (the
        // server sorts on its own list price, which can differ slightly).
        const ps = list.map((p: any) => pkgPrice(p).price).filter((x: number) => x > 0);
        const n = ps.length ? Math.min(...ps) : null;
        fromPrice.set(place.id, n);
        return n;
      })
      .catch(() => null));
  }
  return asking.get(place.id)!;
}

function useFromPrice(place: TopPlace, visible: boolean) {
  const [n, setN] = useState<number | null | undefined>(fromPrice.get(place.id));
  useEffect(() => {
    if (!visible || n !== undefined) return;
    let alive = true;
    askFromPrice(place).then((v) => alive && setN(v));
    return () => { alive = false; };
  }, [visible, n, place]);
  return n;
}

const CARD_W = TWO_UP_W;
const PHOTO_H = Math.round((CARD_W * 5) / 4); // the web's 4:5 photo
const GAP = RAIL_GAP;

/** "Golden beaches, Portuguese heritage, and …" -> "Golden beaches". */
const strapOf = (d = '') => d.split(/,|\s+with\s+|\s+—\s+/i)[0].trim();

function RankCard({ place, rank, playing, near, tick, onPress }: {
  place: TopPlace; rank: number; playing: boolean; near: boolean; tick: number; onPress: () => void;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const frames = useMemo(
    () => [...new Set([place.image, ...(TOP_INDIA_GALLERY[place.id] || [])])],
    [place],
  );
  const { photo, onLoad } = usePhotoStep(frames, playing, tick, CARD_W);
  const season = bestMonths(place.id);
  const inSeason = inSeasonNow(place.id);
  const from = useFromPrice(place, near);

  return (
    <PressableScale
      onPress={onPress}
      style={() => [
        styles.card,
        {
          backgroundColor: isDarkMode ? '#111827' : '#fff',
          borderColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(229,231,235,0.8)',
        },
      ]}
      accessibilityRole="link"
      accessibilityLabel={`Number ${rank}, ${place.name}${inSeason ? ', in season now' : ''}${season ? `, best ${season}` : ''}`}
    >
      <View style={styles.photo}>
        <Image
          source={{ uri: photo }}
          style={StyleSheet.absoluteFillObject}
          contentFit="cover"
          // Short: cards swiped into view should not sit dark for most of a second.
          transition={200}
          cachePolicy="memory-disk"
          onLoad={onLoad}
        />
        <LinearGradient
          colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.82)']}
          locations={[0, 0.28, 0.5, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.rankChip}>
          <Text style={styles.rankHash}>#</Text>
          <Text style={styles.rankNum}>{String(rank).padStart(2, '0')}</Text>
        </View>
        <HeartButton
          id={`top-india:${place.id}`}
          place={{ placeId: `top-india:${place.id}`, name: place.name, image: place.image, description: place.description, rating: place.rating }}
          size={16}
          style={styles.heart}
        />
        <View style={styles.photoBody}>
          {inSeason && (
            <View style={styles.seasonTag}>
              <View style={styles.seasonDot} />
              <Text style={styles.seasonText}>IN SEASON</Text>
            </View>
          )}
          <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{place.name}</Text>
          <Text style={styles.strap} numberOfLines={1}>{strapOf(place.description)}</Text>
          {/* No star rating: the numbers in lib/topIndia are typed in, not from reviews. */}
          {season ? <Text style={[styles.rateLine]} numberOfLines={1}>Best {season}</Text> : null}
        </View>
      </View>

      <TicketTear pageColor={themeColors.background} lineColor={isDarkMode ? 'rgba(255,255,255,0.18)' : undefined} />
      <View style={styles.footer}>
        {/* What you can do next: a real trip price where we sell one, else plan it. */}
        <View style={{ flex: 1 }}>
          {from ? (
            <>
              <Text style={[styles.fromLabel, { color: themeColors.textSecondary }]}>Trips from</Text>
              <Text style={[styles.fromPrice, { color: isDarkMode ? '#F9FAFB' : '#111827' }]} numberOfLines={1}>
                ₹{Math.round(from).toLocaleString('en-IN')}<Text style={styles.per}> /person</Text>
              </Text>
            </>
          ) : from === null ? (
            <>
              <Text style={[styles.fromLabel, { color: themeColors.textSecondary }]}>Your own itinerary</Text>
              <Text style={[styles.plan, { color: isDarkMode ? '#7FD1C1' : '#1F7A6C' }]} numberOfLines={1}>Plan a trip</Text>
            </>
          ) : (
            <>
              <View style={[styles.skel, { width: 54, backgroundColor: isDarkMode ? '#1F2937' : '#F3F4F6' }]} />
              <View style={[styles.skel, { width: 86, height: 14, backgroundColor: isDarkMode ? '#1F2937' : '#F3F4F6' }]} />
            </>
          )}
        </View>
        <View style={styles.go}>
          <ArrowRight size={16} color="#fff" strokeWidth={2.4} />
        </View>
      </View>
    </PressableScale>
  );
}

export function TopIndiaRail({ onPlacePress }: {
  onPlacePress: (place: TopPlace) => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const [seasonOnly, setSeasonOnly] = useState(false);
  const ranked = useMemo(() => TOP_INDIA.map((place, i) => ({ place, rank: i + 1 })), []);
  const inSeasonCount = useMemo(() => TOP_INDIA.filter((p) => inSeasonNow(p.id)).length, []);
  const shown = seasonOnly ? ranked.filter((r) => inSeasonNow(r.place.id)) : ranked;
  const { canPlay, scrollProps: railProps, inView } = useRailPlayback(CARD_W, GAP);
  // Which card is first on screen, kept here (the shared rail only tracks
  // scrolling when its photo reels are on), so prices load just ahead of the
  // swipe: the cards on screen and the pair after them.
  const [first, setFirst] = useState(0);
  const scrollProps = {
    ...railProps,
    onScroll: (e: any) => {
      railProps.onScroll(e);
      const i = Math.max(0, Math.floor((e?.nativeEvent?.contentOffset?.x || 0) / (CARD_W + GAP)));
      setFirst((f) => (f === i ? f : i));
    },
  };
  const isNear = (i: number) => i >= first && i < first + 4;
  const tick = useRailClock(inView);
  const chip = (on: boolean, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on
        ? { backgroundColor: isDarkMode ? '#F9FAFB' : '#111827', borderColor: 'transparent' }
        : { borderColor: isDarkMode ? 'rgba(255,255,255,0.2)' : '#E5E7EB' }]}
    >
      <Text style={[styles.chipText, { color: on ? (isDarkMode ? '#111827' : '#fff') : themeColors.text }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      {inSeasonCount > 0 && (
        <View style={styles.chips}>
          {chip(!seasonOnly, 'All 20', () => { setSeasonOnly(false); setFirst(0); })}
          {chip(seasonOnly, `In season now · ${inSeasonCount}`, () => { setSeasonOnly(true); setFirst(0); })}
        </View>
      )}
    <Rail key={seasonOnly ? 'season' : 'all'} scrollProps={scrollProps as typeof railProps} contentContainerStyle={styles.rail}>
      {shown.map(({ place, rank }, i) => (
        <RankCard
          key={place.id}
          place={place}
          rank={rank}
          playing={canPlay(i)}
          near={isNear(i)}
          tick={tick}
          onPress={() => onPlacePress(place)}
        />
      ))}
    </Rail>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { gap: GAP, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  card: {
    width: CARD_W, borderRadius: 20, overflow: 'hidden', borderWidth: 1,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  photo: { height: PHOTO_H, backgroundColor: '#111827', overflow: 'hidden' },

  rankChip: {
    position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'baseline', gap: 2,
    backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  rankHash: { color: '#3FAE9C', fontSize: 11, fontWeight: '700' },
  rankNum: { color: '#111827', fontSize: 20, fontWeight: '900', lineHeight: 22, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },

  photoBody: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  name: {
    color: '#fff', fontSize: 19, fontWeight: '900', lineHeight: 21, letterSpacing: -0.4,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 12, textShadowOffset: { width: 0, height: 2 },
  },
  strap: { marginTop: 4, color: 'rgba(255,255,255,0.85)', fontSize: 11.5 },
  seasonTag: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6,
    backgroundColor: '#16A34A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3,
  },
  seasonDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#BBF7D0' },
  seasonText: { color: '#fff', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8 },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12 },
  rateLine: { marginTop: 6, color: '#FCD34D', fontSize: 11.5, fontWeight: '700' },
  heart: { position: 'absolute', top: 12, right: 10, width: 34, height: 34, borderRadius: 17 },
  fromLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.2 },
  fromPrice: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3, marginTop: 1 },
  per: { color: '#6B7280', fontSize: 10, fontWeight: '500' },
  plan: { fontSize: 14, fontWeight: '800', marginTop: 1 },
  skel: { height: 10, borderRadius: 4, marginTop: 3 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.lg, marginTop: -6, marginBottom: 4 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontSize: 13, fontWeight: '700' },
  go: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#163A35' },
});

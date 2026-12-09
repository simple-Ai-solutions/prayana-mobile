// The Treks page (/experiences/trekking): a clean list, photo on the left and
// the facts a trekker compares on the right: difficulty, duration, place,
// next departure and price. Layout from Prayana's own mockup (2026-12-08).
// Every figure is the listing's own; a field that is missing drops its line.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, ActivityIndicator, Modal, TextInput } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView } from 'react-native-gesture-handler';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { HeartButton } from '../ui/HeartButton';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused } from '@react-navigation/native';
import { AccessibilityInfo, AppState, Animated, Easing } from 'react-native';
import { fallbackPhoto } from '../../lib/fallbackPhoto';
import { difficultyOf, DIFFICULTY_COLOR, isEasyish, isModerateish, isHard } from '../../lib/trekDifficulty';
import { inclusions } from '../../lib/trekPoster';
import { useSeats, seatsBadge } from '../../lib/seats';
import { listingPriceNow } from '../../lib/exchangeRates';
import { bookColors } from '../../lib/bookButton';
import {
  imgOf, titleOf, ratingOf, reviewsOf, durationOf, priceOf, shortPlace, score, nextDate, useTrekDates,
} from './ThemedCategoryView';

const TEAL = '#0D9488';
// Teal for text on the near-black dark background (TEAL is too dim there).
const TEAL_DARK = '#2DD4BF';
// The banner's clip: hikers on a green ridge above the clouds. Free stock
// footage from Pexels (Pexels licence: free to use, no credit needed),
// pexels.com/video/4763911, cut to a 10 s silent loop at 960 px (~0.8 MB) and
// bundled, so it starts at once and costs no data. The photo stays under it.
const BANNER_CLIP = require('../../../assets/video/treks-hero.mp4');

function BannerVideo() {
  const player = useVideoPlayer(BANNER_CLIP, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />
    </View>
  );
}
const ORANGE = '#F97316';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const sellOf = (a: any): number => Number(a.platformSellingPrice ?? a.pricing?.basePrice ?? a.price ?? 0) || 0;
export const isInr = (a: any) => String(a.pricing?.currency || a.currency || 'INR').toUpperCase() === 'INR';
/** The vendor's title, readable: "KODACHADRI TREK" -> "Kodachadri Trek", and
 *  the tail after a dash dropped ("Dudhsagar Trek — Goa & Yellapura"). */
export const nameOf = (a: any) => {
  const t = titleOf(a).split(/\s+[—–|]\s+/)[0];
  return t === t.toUpperCase() ? t.toLowerCase().replace(/\b\p{L}/gu, (ch) => ch.toUpperCase()) : t;
};
const isNight = (a: any) => /\bnight\b/i.test(titleOf(a));
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The discount shown on the photo, only when the platform sells below its MRP. */
function offerOf(a: any): { big: string; small: string } | null {
  const mrp = Number(a.platformMRP) || 0;
  const sell = sellOf(a);
  if (!(mrp > sell && sell > 0)) return null;
  const pct = Math.round(((mrp - sell) / mrp) * 100);
  if (pct < 5) return null;
  return { big: `${pct}% OFF`, small: `SAVE ${listingPriceNow(mrp - sell, a)}` };
}

/** Runs on a Fri, Sat or Sun between today and this coming Sunday. */
function runsThisWeekend(a: any): boolean {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const sunday = new Date(today); sunday.setDate(today.getDate() + ((7 - today.getDay()) % 7));
  const dates: Date[] = [];
  for (const iso of Array.isArray(a?.upcomingDates) ? a.upcomingDates : []) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (m) dates.push(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }
  const weekly: number[] = Array.isArray(a?.weeklySchedule?.days) ? a.weeklySchedule.days.map(Number) : [];
  for (let d = new Date(today); d <= sunday; d.setDate(d.getDate() + 1)) {
    if (![5, 6, 0].includes(d.getDay())) continue;
    if (weekly.includes(d.getDay()) || dates.some((x) => x.getTime() === d.getTime())) return true;
  }
  return false;
}

// What the price covers, as icons. Only the three a trekker weighs.
const INCLUDED: { key: 'Travel' | 'Food' | 'Stay'; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'Travel', label: 'Transport', icon: 'bus-outline' },
  { key: 'Food', label: 'Meals', icon: 'restaurant-outline' },
  { key: 'Stay', label: 'Stay', icon: 'bed-outline' },
];
// Darker text for each difficulty colour, readable on its pale tint.
const LEVEL_INK: Record<string, string> = { Easy: '#15803D', 'Easy–Moderate': '#0F766E', Moderate: '#B45309', Hard: '#B91C1C' };

type Sort = 'recommended' | 'price_asc' | 'price_desc' | 'rating';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'rating', label: 'Top rated' },
];
type Quick = 'weekend' | 'under5k' | 'night' | 'easy' | 'moderate' | 'hard';

export function TrekListView({
  items, total, loading, hasMore, loadingMore, onLoadMore, refreshControl, search, onSearch, image,
}: {
  items: any[];
  /** How many treks match on the server; the list arrives in pages. */
  total?: number;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  refreshControl?: React.ReactElement<any>;
  search: string;
  onSearch: (s: string) => void;
  /** The category's own picture, until a trek photo loads. */
  image?: string;
}) {
  const { themeColors: c, isDarkMode } = useTheme();
  const [sort, setSort] = useState<Sort>('recommended');
  const [sortOpen, setSortOpen] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [quick, setQuick] = useState<Set<Quick>>(new Set());
  const toggle = (q: Quick) => setQuick((prev) => {
    const n = new Set(prev);
    n.has(q) ? n.delete(q) : n.add(q);
    return n;
  });

  // Filters and sorting run on the phone, so they need every trek, not just
  // the first page: while any is on, keep fetching until the list is whole.
  const narrowing = quick.size > 0 || sort !== 'recommended';
  useEffect(() => {
    if (narrowing && hasMore && !loading && !loadingMore) onLoadMore();
  }, [narrowing, hasMore, loading, loadingMore, items.length]);

  // The list endpoint carries no schedule; borrow it from the trek search.
  const trekDates = useTrekDates(true);
  const dated = useMemo(() => items.map((a) => {
    const extra = trekDates[String(a?._id)];
    if (!extra) return a;
    const { includesWhat, ...dates } = extra;
    return { ...a, ...dates, pricing: { ...(a.pricing || {}), ...(includesWhat ? { includesWhat } : {}) } };
  }), [items, trekDates]);

  // The top few by rating and reviews are the bestsellers.
  const bestIds = useMemo(() => new Set(
    [...dated].filter((a) => reviewsOf(a) >= 20 && ratingOf(a) >= 4.3).sort((x, y) => score(y) - score(x)).slice(0, 3).map((a) => String(a._id)),
  ), [dated]);

  const list = useMemo(() => {
    let out = dated.filter((a) => {
      if (quick.has('weekend') && !runsThisWeekend(a)) return false;
      if (quick.has('under5k') && !(isInr(a) && sellOf(a) > 0 && sellOf(a) < 5000)) return false;
      if (quick.has('night') && !isNight(a)) return false;
      const lv = difficultyOf(a);
      const levels = (['easy', 'moderate', 'hard'] as Quick[]).filter((q) => quick.has(q));
      if (levels.length && !levels.some((q) => (q === 'easy' ? isEasyish(lv) : q === 'moderate' ? isModerateish(lv) : isHard(lv)))) return false;
      return true;
    });
    if (sort === 'price_asc') out = [...out].sort((x, y) => (sellOf(x) || 1e9) - (sellOf(y) || 1e9));
    else if (sort === 'price_desc') out = [...out].sort((x, y) => sellOf(y) - sellOf(x));
    else if (sort === 'rating') out = [...out].sort((x, y) => ratingOf(y) - ratingOf(x) || reviewsOf(y) - reviewsOf(x));
    return out;
  }, [dated, quick, sort]);
  // Unfiltered: the server's total (more pages may be on the way). Filtered:
  // the treks that match, counted once every page is in.
  const shownCount = narrowing ? list.length : Math.max(total || 0, list.length);

  const line = isDarkMode ? 'rgba(255,255,255,0.12)' : '#E5E7EB';
  const accent = isDarkMode ? TEAL_DARK : TEAL;
  const chip = (label: string, on: boolean, onPress: () => void, icon?: keyof typeof Ionicons.glyphMap, caret?: boolean) => (
    <Pressable
      key={label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[s.chip, { borderColor: on ? accent : line, backgroundColor: on ? (isDarkMode ? 'rgba(13,148,136,0.18)' : '#E6F6F4') : c.surface }]}
    >
      {icon ? <Ionicons name={icon} size={15} color={on ? accent : c.text} /> : null}
      <Text style={[s.chipText, { color: on ? accent : c.text }]}>{label}</Text>
      {caret ? <Ionicons name="chevron-down" size={14} color={c.text} /> : null}
    </Pressable>
  );

  // The title scrolls away; search and chips (the next row) stay pinned.
  // A photo banner: the most striking trek's own photo, darkened at the foot
  // so the white words read on any picture.
  const bannerImg = useMemo(() => {
    // Not a photo from the first few cards, which sit right below the banner.
    const a = items.slice(4).filter((x) => imgOf(x)).sort((x, y) => score(y) - score(x))[0];
    return (a && imgOf(a)) || image || null;
  }, [items, image]);
  // Plays while the screen is on top with motion allowed (videoPolicy), and
  // stops once the banner has scrolled out of view.
  // Bundled, so no Wi-Fi rule (the shared videoPolicy guards streamed clips).
  const focused = useIsFocused();
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduceMotion(on));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub.remove(); };
  }, []);
  // And only while the app is in the foreground (not locked or switched away).
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setAppActive(st === 'active'));
    return () => sub.remove();
  }, []);
  // Off screen, on another page, app in the background or reduce motion on:
  // the player is unmounted, not paused, so it decodes nothing.
  const videoAllowed = focused && appActive && !reduceMotion;
  const [bannerGone, setBannerGone] = useState(false);
  const playClip = videoAllowed && !bannerGone;
  const titleBlock = (
    <View style={{ backgroundColor: c.background, paddingHorizontal: 16, paddingTop: 8 }}>
      <View style={s.banner}>
        {bannerImg ? <Image source={{ uri: bannerImg }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
        {playClip ? <BannerVideo /> : null}
        <LinearGradient
          colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.05)', 'rgba(4,47,46,0.92)']}
          locations={[0, 0.35, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={s.bannerTop}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/activities'))}
            hitSlop={10}
            accessibilityLabel="Back"
            style={s.glass}
          >
            <Ionicons name="chevron-back" size={20} color="#fff" />
          </Pressable>
        </View>
        <View style={s.bannerBody}>
          <Text style={s.eyebrow}>GUIDED TREKS NEAR YOU</Text>
          <Text style={s.bannerTitle}>Treks</Text>
          <View style={s.quoteRow}>
            <View style={s.quoteBar} />
            <Text style={s.quote} numberOfLines={1}>Leave the city behind. Find your summit.</Text>
          </View>
        </View>
      </View>
    </View>
  );
  const filtersBlock = (
    <View style={[s.pinned, { backgroundColor: c.background, borderBottomColor: line }]}>
      <View style={[s.search, { backgroundColor: c.surface, borderColor: line }]}>
        <TextInput
          value={search}
          onChangeText={onSearch}
          placeholder="Search treks, places, peaks"
          placeholderTextColor={c.textTertiary}
          style={[s.searchInput, { color: c.text }]}
          returnKeyType="search"
          autoCorrect={false}
        />
        {search ? (
          <Pressable onPress={() => onSearch('')} hitSlop={8} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={19} color={c.textTertiary} />
          </Pressable>
        ) : (
          <Ionicons name="search" size={20} color={c.text} />
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chips, { gap: 8 }]}>
            {chip('Filter', showLevels, () => setShowLevels((v) => !v), 'options-outline')}
            {chip(sort === 'recommended' ? 'Sort by' : SORTS.find((x) => x.key === sort)!.label, sort !== 'recommended', () => setSortOpen(true), undefined, true)}
            {chip('This weekend', quick.has('weekend'), () => toggle('weekend'))}
            {chip('Under ₹5k', quick.has('under5k'), () => toggle('under5k'))}
            {chip('Night trek', quick.has('night'), () => toggle('night'))}
      </ScrollView>
      {showLevels ? (
        <View style={[s.chips, { flexDirection: 'row', gap: 8, paddingTop: 0 }]}>
          {chip('Easy', quick.has('easy'), () => toggle('easy'))}
          {chip('Moderate', quick.has('moderate'), () => toggle('moderate'))}
          {chip('Hard', quick.has('hard'), () => toggle('hard'))}
        </View>
      ) : null}
    </View>
  );
  const countBlock = !loading ? (
        <View style={s.countRow}>
          <View style={[s.rule, { backgroundColor: line }]} />
          <Text style={[s.count, { color: c.textSecondary }]}>
            {shownCount} {shownCount === 1 ? 'TREK' : 'TREKS'} TO EXPLORE
          </Text>
          <View style={[s.rule, { backgroundColor: line }]} />
        </View>
      ) : null;

  const stateBlock = loading ? (
    <ActivityIndicator style={{ marginTop: 48 }} color={accent} />
  ) : (
    <View style={s.empty}>
      <Ionicons name="trail-sign-outline" size={36} color={c.textTertiary} />
      <Text style={[s.emptyText, { color: c.textSecondary }]}>
        {quick.size || search ? 'No treks match. Try removing a filter.' : 'No treks listed right now.'}
      </Text>
    </View>
  );
  // Rows: title, pinned filters, count, then the treks (or a loading/empty state).
  const rows: any[] = ['__title', '__filters', '__count', ...(loading || !list.length ? ['__state'] : list)];
  const renderRow = ({ item }: { item: any }) => {
    if (item === '__title') return titleBlock;
    if (item === '__filters') return filtersBlock;
    if (item === '__count') return countBlock;
    if (item === '__state') return stateBlock;
    return <TrekRow a={item} best={bestIds.has(String(item._id))} shine={!reduceMotion} />;
  };

  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={(a, i) => (typeof a === 'string' ? a : String(a?._id || i))}
        renderItem={renderRow}
        stickyHeaderIndices={[1]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        onScroll={(e) => {
          const gone = e.nativeEvent.contentOffset.y > 200;
          if (gone !== bannerGone) setBannerGone(gone);
        }}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={refreshControl}
        onEndReachedThreshold={0.6}
        onEndReached={() => hasMore && !loading && onLoadMore()}
        ListFooterComponent={loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} color={accent} /> : null}
      />
      <Modal visible={sortOpen} transparent animationType="fade" onRequestClose={() => setSortOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setSortOpen(false)}>
          <View style={[s.sheet, { backgroundColor: c.surface }]}>
            <Text style={[s.sheetTitle, { color: c.text }]}>Sort by</Text>
            {SORTS.map((o) => (
              <Pressable key={o.key} style={s.sheetRow} onPress={() => { setSort(o.key); setSortOpen(false); }}>
                <Text style={[s.sheetText, { color: c.text }]}>{o.label}</Text>
                {sort === o.key ? <Ionicons name="checkmark" size={20} color={accent} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** A polished photo: a soft light across the top corner, depth at the foot,
 *  a bright hairline edge, and one shine that sweeps across when the card
 *  first appears (skipped when the phone asks for less motion). */
function Gloss({ shine }: { shine: boolean }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!shine) return;
    const anim = Animated.timing(x, { toValue: 1, duration: 1100, delay: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [shine, x]);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-120, 220] });
  return (
    <>
      {/* Depth, not haze: darker top and foot frame the middle, which makes
          pale, foggy photos read richer. A white wash would flatten them. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.32)']}
        locations={[0, 0.28, 0.6, 1]}
        style={StyleSheet.absoluteFill}
      />
      {/* The gloss: a thin bright band along the top edge only. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 0.12 }}
        style={StyleSheet.absoluteFill}
      />
      {shine ? (
        <Animated.View pointerEvents="none" style={[s.sweep, { transform: [{ translateX }, { rotate: '18deg' }] }]}>
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
      <View pointerEvents="none" style={s.edge} />
    </>
  );
}

function TrekRow({ a, best, shine }: { a: any; best: boolean; shine: boolean }) {
  const { themeColors: c, isDarkMode } = useTheme();
  const next = nextDate(a);
  const seats = seatsBadge(useSeats(a?._id, next ? ymd(next) : null));
  const img = imgOf(a) || fallbackPhoto(a);
  const offer = offerOf(a);
  const r = ratingOf(a);
  const dur = durationOf(a);
  const level = difficultyOf(a);
  const inc = INCLUDED.filter((i) => inclusions(a).includes(i.key));
  const created = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
  const isNew = !best && created > 0 && Date.now() - created < 45 * 86400000;
  const badge = best ? 'BESTSELLER' : isNew ? 'NEW' : null;
  const place = shortPlace(a);
  const when = next ? `${DAY[next.getDay()]} ${next.getDate()} ${MON[next.getMonth()]}` : null;
  const price = priceOf(a);
  const tealText = isDarkMode ? TEAL_DARK : TEAL;

  return (
    <Pressable
      onPress={() => a?._id && router.push(`/activity/${a._id}` as any)}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={nameOf(a)}
    >
      <View style={[s.photoShadow, isDarkMode && { shadowOpacity: 0.5 }]}>
      <View style={s.photo}>
        <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        <Gloss shine={shine} />
        {offer ? <View style={s.shade} pointerEvents="none" /> : null}
        {a?._id ? <HeartButton id={String(a._id)} size={16} style={s.heart} /> : null}
        {offer ? (
          <View style={s.offer} pointerEvents="none">
            <Text style={s.offerBig}>{offer.big}</Text>
            <Text style={s.offerSmall}>{offer.small}</Text>
          </View>
        ) : null}
      </View>
      </View>
      <View style={s.info}>
        {level || badge ? (
          <View style={s.tags}>
            {level ? (
              <View style={[s.level, { backgroundColor: `${DIFFICULTY_COLOR[level]}${isDarkMode ? '2E' : '1F'}` }]}>
                <View style={[s.levelDot, { backgroundColor: DIFFICULTY_COLOR[level] }]} />
                <Text style={[s.levelText, { color: isDarkMode ? DIFFICULTY_COLOR[level] : LEVEL_INK[level] }]}>{level.toUpperCase()}</Text>
              </View>
            ) : null}
            {badge ? (
              <View style={[s.badge, { backgroundColor: isDarkMode ? 'rgba(249,115,22,0.16)' : '#FFF1E6' }]}>
                <Text style={s.badgeText}>{badge}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Text style={[s.name, { color: c.text }]} numberOfLines={2}>{nameOf(a)}</Text>
        <View style={s.rateRow}>
          {r ? (
            <>
              <View style={s.star}><Ionicons name="star" size={9} color="#fff" /></View>
              <Text style={[s.rate, { color: c.text }]}>{r.toFixed(1)}</Text>
              {reviewsOf(a) ? <Text style={[s.rateCount, { color: c.textSecondary }]}> ({reviewsOf(a)})</Text> : null}
            </>
          ) : (
            // No reviews yet: say so plainly rather than leave a gap.
            <View style={[s.newTag, { backgroundColor: isDarkMode ? 'rgba(13,148,136,0.18)' : '#E6F6F4' }]}>
              <Ionicons name="sparkles" size={10} color={tealText} />
              <Text style={[s.newTagText, { color: tealText }]}>New on Prayana</Text>
            </View>
          )}
          {dur ? <Text style={[s.rate, { color: c.text }]}>{'  ·  '}{dur}</Text> : null}
        </View>
        {inc.length ? (
          <View style={s.incRow}>
            {inc.map((i) => (
              <View key={i.key} style={s.inc}>
                <Ionicons name={i.icon} size={13} color={c.textSecondary} />
                <Text style={[s.incText, { color: c.textSecondary }]}>{i.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {place ? (
          <View style={s.line}>
            <Ionicons name="location-outline" size={13} color={c.textSecondary} />
            <Text style={[s.meta, { color: c.textSecondary }]} numberOfLines={1}>{place}</Text>
          </View>
        ) : null}
        {when ? (
          <View style={s.line}>
            <Ionicons name="calendar-outline" size={13} color={tealText} />
            <Text style={[s.when, { color: tealText }]} numberOfLines={1}>
              Leaves {when}
              {seats ? <Text style={{ color: seats.tone === 'gone' ? c.textTertiary : ORANGE }}>{'  ·  '}{seats.text}</Text> : null}
            </Text>
          </View>
        ) : null}
        <View style={s.priceRow}>
          {price ? (
            <Text style={[s.price, { color: c.text }]} numberOfLines={1}>
              {price}<Text style={[s.per, { color: c.textSecondary }]}> / person</Text>
            </Text>
          ) : <View style={{ flex: 1 }} />}
          {/* Says the card opens to booking; the whole card is the tap target. */}
          <View
            style={[s.book, { backgroundColor: bookColors(isDarkMode).bg, borderColor: bookColors(isDarkMode).bg }]}
            pointerEvents="none"
          >
            <Text style={[s.bookText, { color: bookColors(isDarkMode).fg }]}>Book</Text>
            <Ionicons name="arrow-forward" size={14} color={bookColors(isDarkMode).fg} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  banner: { height: 196, borderRadius: 22, overflow: 'hidden', backgroundColor: '#0D5E5F' },
  bannerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 },
  glass: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.22)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  bannerBody: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  eyebrow: { color: '#5ED8E4', fontFamily: fonts.extrabold, fontSize: 10.5, letterSpacing: 1.8 },
  bannerTitle: { color: '#fff', fontFamily: fonts.extrabold, fontSize: 34, letterSpacing: -0.8, lineHeight: 40, marginTop: 2 },
  quoteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  quoteBar: { width: 3, height: 15, borderRadius: 2, backgroundColor: ORANGE },
  quote: { flex: 1, color: 'rgba(255,255,255,0.92)', fontFamily: fonts.semibold, fontSize: 13.5 },
  pinned: { borderBottomWidth: StyleSheet.hairlineWidth },
  search: {
    marginHorizontal: 16, marginTop: 10, height: 50, borderRadius: 25, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 10,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 15, paddingVertical: 0 },
  chips: { paddingHorizontal: 16, paddingVertical: 12 },
  chip: { height: 38, borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipText: { fontFamily: fonts.semibold, fontSize: 13.5 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  rule: { flex: 1, height: 1 },
  count: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 1.6 },
  row: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, marginBottom: 22 },
  photo: { width: 132, height: 160, borderRadius: 16, overflow: 'hidden', backgroundColor: '#D1D5DB' },
  photoShadow: {
    width: 132, height: 160, alignSelf: 'flex-start', borderRadius: 16, backgroundColor: '#D1D5DB',
    shadowColor: '#0F172A', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  edge: { ...StyleSheet.absoluteFillObject, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.32)' },
  sweep: { position: 'absolute', top: -40, bottom: -40, left: 0, width: 46 },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.18)' },
  heart: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14 },
  offer: { position: 'absolute', left: 10, bottom: 9 },
  offerBig: { color: '#fff', fontFamily: fonts.extrabold, fontSize: 15, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  offerSmall: { color: '#fff', fontFamily: fonts.bold, fontSize: 9.5, letterSpacing: 0.3, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  info: { flex: 1, minWidth: 0, paddingTop: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  levelDot: { width: 6, height: 6, borderRadius: 3 },
  levelText: { fontFamily: fonts.extrabold, fontSize: 10, letterSpacing: 0.6 },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#C2410C', fontFamily: fonts.extrabold, fontSize: 10, letterSpacing: 0.8 },
  name: { fontFamily: fonts.extrabold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  rateRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  star: { width: 16, height: 16, borderRadius: 8, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center', marginRight: 5 },
  rate: { fontFamily: fonts.semibold, fontSize: 13.5 },
  rateCount: { fontFamily: fonts.medium, fontSize: 12.5 },
  newTag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  newTagText: { color: TEAL, fontFamily: fonts.bold, fontSize: 11 },
  incRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2, marginTop: 7 },
  inc: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  incText: { fontFamily: fonts.medium, fontSize: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  meta: { flex: 1, fontFamily: fonts.medium, fontSize: 13 },
  when: { flex: 1, color: TEAL, fontFamily: fonts.bold, fontSize: 12.5 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  price: { flex: 1, fontFamily: fonts.extrabold, fontSize: 16 },
  book: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingLeft: 13, paddingRight: 10, paddingVertical: 7 },
  bookText: { fontFamily: fonts.extrabold, fontSize: 13 },
  per: { fontFamily: fonts.medium, fontSize: 12.5 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 48, paddingHorizontal: 32 },
  emptyText: { fontFamily: fonts.medium, fontSize: 14, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 34 },
  sheetTitle: { fontFamily: fonts.extrabold, fontSize: 18, marginBottom: 6 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  sheetText: { fontFamily: fonts.medium, fontSize: 15 },
});

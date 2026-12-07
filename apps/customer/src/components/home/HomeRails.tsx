// Two home rails that sit between "More ways to explore" and "Discover by
// Interest", ported from the web home page:
//   TrekkingRail   — components/activities/TrekkingHomeRail + TrekOverlayCard
//   ValueDealsRail — components/packages/ValueDealsRail
//
// Both cards are the same shell: a 3:4 photo, a bottom scrim covering the
// lower 62%, and white text over it. Only the overlay contents differ, so the
// shell lives in one component here rather than being written twice.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, AccessibilityInfo, useWindowDimensions,
  Animated, Platform, type StyleProp, type ViewStyle,
} from 'react-native';
import { retryOnce } from '../../lib/retryOnce';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView, setVideoCacheSizeAsync } from 'expo-video';
import { useNetInfo } from '@react-native-community/netinfo';
import { useTheme, spacing, fontWeight } from '@prayana/shared-ui';
import { activityMarketplaceAPI, holidayPackagesAPI } from '@prayana/shared-services';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { TrekPosterCard } from './TrekPosterCard';
import { SectionHeader } from './SectionHeader';
import { SpotlightCarousel } from './SpotlightCarousel';
import { TWO_UP_W, RAIL_GAP, SPOTLIGHT_W, usePairSnap } from '../../lib/railLayout';
import { dealPhoto } from '../../lib/dealPhotos';
import { assignDealClips } from '../../lib/dealClips';
import { sizedImageUrl } from '../../lib/imageUrl';
import { Skeleton } from '../ui/Skeleton';
import { TicketTear } from '../ui/TicketTear';

/**
 * Holds a rail's space while its data loads. Rails used to render nothing
 * until then and pop in seconds later, pushing the page down under the finger.
 */
export function RailPlaceholder({ cardW, cardH = cardW, round = false, centered = false, subtitleLines = 0, paddingTop = 36 }: {
  cardW: number;
  cardH?: number;
  round?: boolean;
  centered?: boolean;
  subtitleLines?: number;
  paddingTop?: number;
}) {
  return (
    <View style={{ paddingTop, paddingBottom: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={{ paddingHorizontal: spacing.lg, marginBottom: 14, gap: 8 }}>
        <Skeleton width={170} height={22} radius={6} />
        {Array.from({ length: subtitleLines }, (_, i) => (
          <Skeleton key={i} width={i === subtitleLines - 1 ? '60%' : '90%'} height={12} />
        ))}
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: RAIL_GAP,
          overflow: 'hidden',
          justifyContent: centered ? 'center' : 'flex-start',
          paddingHorizontal: centered ? 0 : spacing.lg,
        }}
      >
        {[0, 1, 2, 3].map((i) =>
          round ? (
            <View key={i} style={{ alignItems: 'center' }}>
              <Skeleton width={cardW} height={cardW} radius={cardW / 2} />
              <Skeleton width={56} height={10} style={{ marginTop: 10 }} />
            </View>
          ) : (
            <Skeleton key={i} width={cardW} height={cardH} radius={16} />
          ),
        )}
      </View>
    </View>
  );
}

const TREK_ACCENT = '#16A34A';   // green icon tile on the trekking rail
const DEALS_ACCENT = '#10B981';  // emerald icon tile on the deals rail
// Two whole cards across the phone (see lib/railLayout).
const CARD_W = TWO_UP_W;
const CARD_H = Math.round((CARD_W * 4) / 3); // aspect 3:4

const inr = (n?: number) => Number(n || 0).toLocaleString('en-IN');

const primaryImage = (images?: any[]): string | undefined => {
  const list = Array.isArray(images) ? images : [];
  const pick = list.find((i) => i?.isPrimary && i?.url) || list.find((i) => i?.url);
  return pick?.url ? normalizeImageUrl(pick.url) : undefined;
};

// Clips are cached on the phone so each one downloads once. All of the home
// clips together are about 31 MB, so 64 MB holds them with room to spare
// (the player's own default is 1 GB). This must run before any player exists,
// which is why it sits at module load; the size persists across launches.
setVideoCacheSizeAsync(64 * 1024 * 1024).catch(() => {});

/**
 * Muted looping clip over a card's photo. Only mounted while the card leads
 * its rail on screen and the phone is on Wi-Fi, so a rail of twelve treks
 * decodes one video at a time and mobile data is never spent on it. A
 * TextureView stays transparent until its first frame, so the poster
 * underneath shows while the clip loads (no fade wrapper: on Android an
 * opacity layer around it kept the video from ever drawing).
 */
export function CardVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer({ uri, useCaching: true }, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        // The default SurfaceView draws behind the window, under the card's
        // photo; a TextureView composites in order and honours the clip.
        surfaceType="textureView"
      />
    </View>
  );
}

/**
 * Boarding-pass deal card: the photo on top (with its badges), a torn ticket
 * edge, and the stub the rail supplies underneath.
 */
function OverlayCard({
  image, video, onPress, children, topLeft, topRight,
}: {
  /** A web address, or a photo bundled with the app (a `require()` number). */
  image?: string | number;
  video?: string | null;
  onPress: () => void;
  children: React.ReactNode;
  topLeft?: React.ReactNode;
  topRight?: React.ReactNode;
}) {
  const { isDarkMode, themeColors } = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [styles.card, isDarkMode && styles.cardDark, pressed && { opacity: 0.9 }]}
      onPress={onPress}
    >
      <View style={styles.cardPhoto}>
        {image ? (
          <Image source={typeof image === 'number' ? image : { uri: sizedImageUrl(image, CARD_W) }} style={StyleSheet.absoluteFillObject} contentFit="cover"
            transition={200} cachePolicy="memory-disk" />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.cardPh]} />
        )}
        {!!video && <CardVideo uri={video} />}
        {topLeft}
        {topRight}
      </View>
      <TicketTear pageColor={themeColors.background} lineColor={isDarkMode ? 'rgba(255,255,255,0.18)' : undefined} />
      <View style={styles.cardBody}>{children}</View>
    </Pressable>
  );
}

function RailHeader({
  title, onSeeAll,
}: { icon?: any; tint?: string; title: string; subtitle?: string; onSeeAll: () => void }) {
  // Every rail shares the one home section header; the icon tile and the
  // subtitle line are gone so the page reads as one app.
  return <SectionHeader title={title} onSeeAll={onSeeAll} />;
}

/**
 * Which cards of a horizontal rail are on screen, so only those play a clip:
 * the rail itself has to be within the window (the home page scrolls it in
 * and out), and the card within the rail's sideways scroll. Reduce-motion
 * users get no motion at all and keep the stills. Nothing moves off Wi-Fi:
 * on mobile data a video rail stays as posters and a photo-reel rail shows
 * each card's one main photo, so the home screen never spends someone's data
 * pack on clips or extra photos. A `video` rail plays only its lead card. The rail must
 * use `spacing.lg` side padding and the given card width and gap.
 */
export function useRailPlayback(cardW = CARD_W, gap = RAIL_GAP, { video = false } = {}) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [scrollX, setScrollX] = useState(0);
  const [inView, setInView] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  // Rests on a whole pair of cards after every swipe.
  const snap = usePairSnap(2 * (cardW + gap));
  const ref = snap.ref;
  // Unknown counts as mobile data until NetInfo says otherwise.
  const net = useNetInfo();
  const onWifi =
    (net.type === 'wifi' || net.type === 'ethernet') &&
    !(net.details as { isConnectionExpensive?: boolean } | null)?.isConnectionExpensive;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduceMotion(on));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub.remove(); };
  }, []);

  // With clips and photo reels off nothing on the rail plays, so there is no
  // need to know where it scrolled to or whether it is on screen — tracking
  // that re-rendered the whole rail every 100 ms of a swipe.
  const tracks = video ? HOME_VIDEOS : HOME_PHOTO_REELS;

  // The page's own scroll is not ours to listen to, so check where the rail
  // sits a few times a second; a state update only happens when it changes.
  useEffect(() => {
    if (!tracks) return;
    const check = () => {
      (ref.current as any)?.measureInWindow?.((_x: number, y: number, _w: number, h: number) => {
        setInView(h > 0 && y < screenH && y + h > 0);
      });
    };
    check();
    const id = setInterval(check, 700);
    return () => clearInterval(id);
  }, [screenH, tracks]);

  const leftOf = (i: number) => spacing.lg + i * (cardW + gap) - scrollX;
  // A video rail plays only its lead card — the first one at least half on
  // screen — since several decoders at once are too much for a slower phone.
  const lead = Math.max(0, Math.ceil((scrollX - spacing.lg - cardW / 2) / (cardW + gap)));
  const canPlay = (i: number) => {
    if (!tracks || reduceMotion || !inView || !onWifi) return false;
    // Video rails show posters only: decoding clips while the page scrolls
    // made the home screen stutter. The clips play on the detail pages.
    if (video) return HOME_VIDEOS && i === lead;
    const left = leftOf(i);
    return left < screenW && left + cardW > 0;
  };
  const scrollProps = {
    ref,
    onScroll: (e: any) => { if (tracks) setScrollX(e.nativeEvent.contentOffset.x); },
    scrollEventThrottle: 100,
    snapStep: snap.step,
    ...snap.props,
  };
  return { canPlay, scrollProps, inView };
}

/**
 * A horizontal home rail with its progress bar: spread `scrollProps` from
 * useRailPlayback into it in place of a ScrollView. The bar under the rail is
 * a short track whose thumb is sized to the share of the rail on screen and
 * slides as the rail scrolls, so a first-time user can see there is more to
 * swipe to (Myntra/Flipkart style). It tracks every frame on the native
 * driver; the playback hook still hears about the scroll only every 100 ms,
 * since each of its updates re-renders the rail.
 */
export type RailProgressProps = { scrollX: Animated.Value; contentW: number; viewW: number };

export function Rail({
  scrollProps, contentContainerStyle, children, refCallback, onScrollBeginDrag, renderProgress,
}: {
  scrollProps: ReturnType<typeof useRailPlayback>['scrollProps'];
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  /** Use instead of scrollProps.ref when the rail needs its own handle too. */
  refCallback?: (node: ScrollView | null) => void;
  onScrollBeginDrag?: () => void;
  /** Draw a section's own progress indicator in place of the standard bar. */
  renderProgress?: (p: RailProgressProps) => React.ReactNode;
}) {
  const { ref, onScroll: report, scrollEventThrottle: _t, snapStep, ...jsSnapProps } = scrollProps;
  // iOS snaps natively: the phone glides straight onto the next pair, with no
  // JavaScript between the finger and the rail. The hand-rolled snap let the
  // glide start, then stopped it from JS and animated again, which felt like
  // the rail hanging after every swipe (worst in Expo Go's dev mode). Android
  // keeps the JS snap (native snapToInterval made the page jump vertically
  // there, see usePairSnap) but with a short glide, so there is little to undo.
  // A gentle swipe moves one pair; a fling glides on through several and lands
  // on a pair (no disableIntervalMomentum, and the JS snap lets flings run).
  const snapProps = Platform.OS === 'ios'
    ? { snapToInterval: snapStep, snapToAlignment: 'start' as const, decelerationRate: 'fast' as const }
    : { ...jsSnapProps, decelerationRate: 'fast' as const };
  const scrollX = useRef(new Animated.Value(0)).current;
  const lastReport = useRef(0);
  // The hook hands us a fresh callback each render; read it through a ref so
  // the native scroll binding is made once.
  const reportRef = useRef(report);
  reportRef.current = report;
  const [contentW, setContentW] = useState(0);
  const [viewW, setViewW] = useState(0);

  const onScroll = useMemo(() => Animated.event(
    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
    {
      useNativeDriver: true,
      listener: (e: any) => {
        const now = Date.now();
        if (now - lastReport.current >= 100) {
          lastReport.current = now;
          reportRef.current(e);
        }
      },
    },
  ), [scrollX]);

  return (
    <View>
      <Animated.ScrollView
        ref={(refCallback ?? ref) as any}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={contentContainerStyle}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={onScrollBeginDrag}
        onContentSizeChange={(w) => setContentW(w)}
        onLayout={(e) => setViewW(e.nativeEvent.layout.width)}
        {...snapProps}
      >
        {children}
      </Animated.ScrollView>
      {renderProgress
        ? renderProgress({ scrollX, contentW, viewW })
        : <RailProgress scrollX={scrollX} contentW={contentW} viewW={viewW} />}
    </View>
  );
}

const TRACK_W = 56;

function RailProgress({ scrollX, contentW, viewW }: {
  scrollX: Animated.Value; contentW: number; viewW: number;
}) {
  const { isDarkMode } = useTheme();
  // Nothing to show until measured, or when everything already fits.
  if (!contentW || !viewW || contentW <= viewW + 1) return <View style={styles.progressSpacer} />;
  const thumbW = Math.max(12, Math.round((TRACK_W * viewW) / contentW));
  const thumbX = scrollX.interpolate({
    inputRange: [0, contentW - viewW],
    outputRange: [0, TRACK_W - thumbW],
    extrapolate: 'clamp',
  });
  return (
    <View
      style={[styles.progressTrack, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.16)' : 'rgba(17,24,39,0.1)' }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.progressThumb, { width: thumbW, transform: [{ translateX: thumbX }] }]} />
    </View>
  );
}

const PHOTO_STEP_MS = 3200; // the web's touch-screen pace for photo reels
/** Clips on home rails. Off: posters only, for a smooth home scroll. */
export const HOME_VIDEOS = false;
/** Photo reels on home rails. Off: each card keeps its main photo — every step
 *  re-rendered the rail and pulled another photo while the page scrolled. */
export const HOME_PHOTO_REELS = false;

/**
 * One clock for a whole rail of photo reels: a counter that ticks every
 * PHOTO_STEP_MS. Each card on screen moves to its next photo on a tick.
 */
export function useRailClock(active = true) {
  const [tick, setTick] = useState(0);
  // Stopped while the rail is off screen: a tick re-renders the whole rail,
  // and a dozen rails ticking out of sight made the home page scroll unevenly.
  useEffect(() => {
    if (!active || !HOME_PHOTO_REELS) return;
    const id = setInterval(() => setTick((t) => t + 1), PHOTO_STEP_MS);
    return () => clearInterval(id);
  }, [active]);
  return tick;
}

/**
 * The photo a card shows from `frames`: it steps on each `tick` while the
 * card is `playing`, counted from when it came on screen so it always opens
 * on its main photo. It only steps once the photo on show AND the next one
 * have both downloaded — switching sooner cancels the download in flight,
 * and on a slow connection a large photo would then never appear. Pass the
 * returned `onLoad` to the Image.
 */
export function usePhotoStep(rawFrames: string[], playing: boolean, tick: number, widthPt = 0) {
  // Card-sized copies (see sizedImageUrl), so the reel's prefetch of the next
  // photo downloads the same small file the card will show.
  const frames = useMemo(
    () => (widthPt ? rawFrames.map((f) => sizedImageUrl(f, widthPt)) : rawFrames),
    [rawFrames, widthPt],
  );
  const [step, setStep] = useState(0);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const lastTick = useRef(tick);
  const markLoaded = useCallback((url?: string) => {
    if (!url) return;
    setLoaded((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  }, []);

  const photo = frames.length ? frames[step % frames.length] : undefined;
  const next = frames.length > 1 ? frames[(step + 1) % frames.length] : undefined;

  useEffect(() => {
    if (!playing || frames.length < 2) {
      lastTick.current = tick;
      return;
    }
    if (tick === lastTick.current) return;
    lastTick.current = tick;
    if (photo && next && loaded.has(photo) && loaded.has(next)) setStep((n) => n + 1);
  }, [tick, playing, frames.length, photo, next, loaded]);

  // Fetch the next photo only once the one on show is in, so the two never
  // compete for a slow connection.
  useEffect(() => {
    if (!playing || !photo || !next || !loaded.has(photo) || loaded.has(next)) return;
    let alive = true;
    Image.prefetch(next).then((ok) => alive && ok && markLoaded(next));
    return () => { alive = false; };
  }, [playing, photo, next, loaded, markLoaded]);

  return { photo, onLoad: () => markLoaded(photo) };
}

// ── Trek Together (group treks) ─────────────────────────────────────────
export function TrekkingRail() {
  const [items, setItems] = useState<any[] | null>(null);

  useEffect(() => {
    let alive = true;
    retryOnce(() => activityMarketplaceAPI.searchActivities({ category: 'Trekking', limit: 12, page: 1, sort: 'rating' }))
      .then((res: any) => {
        if (!alive) return;
        const raw = Array.isArray(res?.data) ? res.data : res?.data?.activities || [];
        setItems(raw.filter((a: any) => !a.source || a.source === 'internal'));
      })
      .catch(() => alive && setItems([]));
    return () => { alive = false; };
  }, []);

  // Poster = square photo + ~130pt of text, plus the dots under the carousel.
  if (items === null) return <RailPlaceholder cardW={SPOTLIGHT_W} cardH={SPOTLIGHT_W + 150} centered subtitleLines={1} />;
  // The web hides this below two results rather than showing a lone card.
  if (items.length < 2) return null;

  // Spotlight layout: one poster large in the middle, its neighbours peeking
  // in smaller at the edges. Posters only — HOME_VIDEOS keeps clips off the
  // home page, and the clips play on the trek's own page.
  return (
    <View style={styles.section}>
      <RailHeader
        icon="footsteps"
        tint={TREK_ACCENT}
        title="Trek Together"
        subtitle="Join a group or bring your crew"
        onSeeAll={() => router.push('/experiences/trekking' as any)}
      />
      <SpotlightCarousel
        data={items}
        keyExtractor={(a) => String(a._id)}
        itemWidth={SPOTLIGHT_W}
        accent="#EA580C"
        renderItem={(a, _i, width) => (
          <TrekPosterCard
            activity={a}
            width={width}
            onPress={() => router.push(`/activity/${a._id}` as any)}
          />
        )}
      />
    </View>
  );
}

// ── Sea, sand, savings (last-minute deals) ──────────────────────────────

const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The first day this package can start: today plus its booking notice, and
 *  not before the season opens. Null once the season has closed. */
function earliestStart(p: any): Date | null {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + (Number(p?.availability?.advanceBookingDays) || 0));
  const from = p?.availability?.availableFrom ? new Date(p.availability.availableFrom) : null;
  const to = p?.availability?.availableTo ? new Date(p.availability.availableTo) : null;
  const start = from && from > d ? from : d;
  return to && start > to ? null : start;
}

/** "Andaman & Nicobar Islands" -> "Andaman": short enough for a card. */
const shortDest = (d = '') => String(d).split(/\s*&\s*|\s+and\s+/i)[0].replace(/\s+Islands?$/i, '').trim();

/** A package title as a card name: "Andaman 3N/4D — Port Blair (3N PB ONLY)"
 *  -> "Port Blair"; "Beaches of Bali — 4N/5D (4N Kuta)" -> "Beaches of Bali".
 *  Nights and the destination already show on the line above. */
function dealName(title = '', dest = ''): string {
  const parts = String(title).split(/\s+[—–-]\s+/)
    .map((x) => x.replace(/\([^)]*\)/g, '').replace(/\b\d+\s*N\s*\/\s*\d+\s*D\b/gi, '').replace(/\s{2,}/g, ' ').trim())
    .filter((x) => x && x.toLowerCase() !== shortDest(dest).toLowerCase() && x.toLowerCase() !== String(dest).toLowerCase());
  return parts[parts.length > 1 ? 1 : 0] || String(title);
}

/** Alternate destinations (Andaman, Thailand, Bali, Andaman...) so the first
 *  cards are not three of the same island. Cheapest first within each. */
function mixByDestination(list: any[]): any[] {
  const groups = new Map<string, any[]>();
  list.forEach((p) => {
    const k = shortDest(p.dealDestination || '');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  });
  const out: any[] = [];
  const queues = [...groups.values()];
  while (queues.some((q) => q.length)) queues.forEach((q) => { const x = q.shift(); if (x) out.push(x); });
  return out;
}
export function ValueDealsRail() {
  const { isDarkMode } = useTheme();
  const ink = isDarkMode ? '#F9FAFB' : '#111827';
  const [deals, setDeals] = useState<any[] | null>(null);

  useEffect(() => {
    let alive = true;
    retryOnce(() => holidayPackagesAPI.getValueDeals({ maxPrice: 25000, limit: 12, only: 'Thailand,Indonesia,Andaman & Nicobar Islands' }))
      .then((res: any) => alive && setDeals(mixByDestination(res?.data || [])))
      .catch(() => alive && setDeals([]));
    return () => { alive = false; };
  }, []);

  // The web home shelf's own footage, one distinct clip per card.
  const clips = useMemo(() => assignDealClips(deals || []), [deals]);
  const { canPlay, scrollProps } = useRailPlayback(CARD_W, RAIL_GAP, { video: true });

  if (deals === null) return <RailPlaceholder cardW={CARD_W} cardH={CARD_H} subtitleLines={2} />;
  if (deals.length === 0) return null;

  return (
    <View style={styles.section}>
      <RailHeader
        icon="pricetag"
        tint={DEALS_ACCENT}
        title="Sea, sand, savings"
        subtitle="Island escapes to Andaman, Bali and Thailand, all under ₹25,000 — our lowest prices, ready to book."
        onSeeAll={() => router.push('/packages?maxBudget=25000' as any)}
      />
      <Rail scrollProps={scrollProps} contentContainerStyle={styles.rail}>
        {deals.map((p, i) => {
          const listPrice = p.pricing?.startingFrom || 0;
          const sell = p.platformSellingPrice || listPrice;
          const mrp = p.platformMRP || 0;
          const pct = p.platformDiscountPercent || 0;
          // Only strike through when there is a genuine markup to discount from.
          const hasDiscount = pct > 0 && mrp > sell;
          const start = earliestStart(p);

          return (
            <OverlayCard
              key={p._id}
              // The clip's own first frame is the poster, so on mobile data
              // the card still shows the sea-and-sand shot, and on Wi-Fi the
              // clip takes over from it without a visible change.
              image={dealPhoto(p.dealDestination, deals.slice(0, i).filter((x) => x.dealDestination === p.dealDestination).length)
                || (clips[p._id] ? clips[p._id].replace(/\.mp4$/, '.jpg') : primaryImage(p.images))}
              video={canPlay(i) ? clips[p._id] || null : null}
              // Deals route by slug; the trek cards route by _id.
              onPress={() => router.push(`/packages/${encodeURIComponent(p._id)}` as any)}
              // One tag on the photo, so nothing collides on a narrow card;
              // the booking notice moves down beside the price.
              topLeft={hasDiscount ? (
                <View style={[styles.badge, styles.discountBadge]}>
                  <Text style={styles.discountText}>{pct}% OFF</Text>
                </View>
              ) : null}
            >
              {/* The stub: where and how long, then the price and a go arrow. */}
              <Text style={styles.place} numberOfLines={1}>
                {[shortDest(p.dealDestination), p.duration?.nights ? `${p.duration.nights}N / ${p.duration.days}D` : null]
                  .filter(Boolean).join(' · ').toUpperCase()}
              </Text>
              <Text style={[styles.title, { color: ink }]} numberOfLines={2}>{dealName(p.title, p.dealDestination)}</Text>
              {/* Always takes its line, so cards in the rail stay one height. */}
              <View style={styles.notice}>
                {start && <Ionicons name="calendar-outline" size={11} color="#0D9488" />}
                {start && (
                  <Text style={styles.noticeText} numberOfLines={1}>
                    Go from <Text style={styles.noticeStrong}>{start.getDate()} {MON3[start.getMonth()]}</Text>
                  </Text>
                )}
              </View>
              <View style={styles.priceRow}>
                <View style={{ flexShrink: 1 }}>
                  {hasDiscount && <Text style={styles.strike}>₹{inr(mrp)}</Text>}
                  <Text style={[styles.price, { color: ink }]} numberOfLines={1}>
                    ₹{inr(sell)}<Text style={styles.per}> /person</Text>
                  </Text>
                </View>
                <View style={styles.goArrow}>
                  <Ionicons name="arrow-forward" size={15} color="#fff" />
                </View>
              </View>
            </OverlayCard>
          );
        })}
      </Rail>
    </View>
  );
}

const styles = StyleSheet.create({
  progressTrack: {
    alignSelf: 'center', width: TRACK_W, height: 4, borderRadius: 2, marginTop: 8, overflow: 'hidden',
  },
  progressThumb: { height: 4, borderRadius: 2, backgroundColor: '#EA580C' },
  progressSpacer: { height: 12 },
  section: { paddingTop: 36, paddingBottom: 4 },
  rail: { gap: RAIL_GAP, paddingHorizontal: spacing.lg },

  card: {
    width: CARD_W, borderRadius: 20, overflow: 'hidden', backgroundColor: '#fff',
    borderWidth: 1, borderColor: 'rgba(229,231,235,0.8)',
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  cardDark: { backgroundColor: '#111827', borderColor: '#1F2937' },
  cardPhoto: { height: Math.round(CARD_W * 1.05), overflow: 'hidden', backgroundColor: '#e5e7eb' },
  cardPh: { backgroundColor: '#e5e7eb' },
  cardBody: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 12 },

  badge: {
    position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4,
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: fontWeight.semibold, letterSpacing: 0.5 },
  discountPill: {
    position: 'absolute', top: 10, right: 10, backgroundColor: '#EF4444',
    borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3,
  },
  discountText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  discountBadge: { backgroundColor: '#EF4444' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, height: 15 },
  noticeText: { color: '#6B7280', fontSize: 11 },
  noticeStrong: { color: '#0D9488', fontWeight: '700' },

  place: { color: '#EA580C', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6, marginBottom: 3 },
  title: { fontSize: 13.5, fontWeight: fontWeight.bold, lineHeight: 18, minHeight: 36 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 10 },
  strike: { color: '#9CA3AF', fontSize: 10.5, textDecorationLine: 'line-through', marginBottom: 1 },
  price: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  per: { color: '#6B7280', fontSize: 10, fontWeight: fontWeight.normal },
  goArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F97316', alignItems: 'center', justifyContent: 'center' },
});

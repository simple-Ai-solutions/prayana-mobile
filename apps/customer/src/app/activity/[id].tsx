import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  FlatList,
  ActivityIndicator,
  Animated,
  Platform,
  Linking,
  StatusBar as RNStatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Toast from 'react-native-toast-message';
import {
  colors,
  fontSize,
  fontWeight,
  spacing,
  borderRadius,
  shadow,
  Button,
  StarRating,
  ErrorView,
  useTheme,
  fonts,
} from '@prayana/shared-ui';
import { activityMarketplaceAPI, makeAPICall, bookingAPI } from '@prayana/shared-services';
import { useRequireAuth } from '../../lib/useRequireAuth';
import { trackRecentlyViewed } from '../../lib/recentlyViewedActivities';
import { SPOTLIGHT_W } from '../../lib/railLayout';
import { SpotlightCarousel } from '../../components/home/SpotlightCarousel';
import { TrekPosterCard } from '../../components/home/TrekPosterCard';
import { SimilarTrekRail } from '../../components/activity/SimilarTrekRail';
import { bookColors } from '../../lib/bookButton';
import { fallbackPhoto } from '../../lib/fallbackPhoto';
import { SkeletonDetailPage } from '../../components/ui/Skeleton';
import { handedOffPhoto } from '../../lib/photoHandoff';
import { HeartButton } from '../../components/ui/HeartButton';
import { PhotoViewer } from '../../components/ui/PhotoViewer';
import { scheduleLine, posterName, isTrekking, regionOf } from '../../lib/trekPoster';
import { goBack } from '../../lib/goBack';
import { trekArtFor } from '../../lib/trekArt';
import { CardVideo } from '../../components/home/HomeRails';
import { useHeroVideoAllowed } from '../../lib/videoPolicy';
import { HeroCarousel, CAROUSEL_HERO_H } from '../../components/activity/HeroCarousel';
import { useSeats } from '../../lib/seats';
import { difficultyOf } from '../../lib/trekDifficulty';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
// A tall, poster-like photo: the place sells the trip. The content sheet
// slides up over its bottom edge (SHEET_OVERLAP).
const HERO_HEIGHT = Math.min(520, Math.round(SCREEN_WIDTH * 1.25));
const SHEET_OVERLAP = 28;
const DESCRIPTION_PREVIEW_LINES = 3;
const ORANGE = '#F97316';
const SAND = { light: '#FDF6EC', dark: '#1C1917', line: '#E7D8C3' };
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HIGHLIGHT_ICONS = ['sparkles-outline', 'leaf-outline', 'flame-outline', 'water-outline', 'camera-outline', 'trail-sign-outline'] as const;

const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "20:00" -> "8:00 PM"; anything else is shown as given. */
function clock12(t?: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
  if (!m) return t ? String(t) : null;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The next `count` dates on the operator's weekly days, after its notice period. */
function nextDepartures(days: number[], noticeDays: number, count = 5): Date[] {
  if (!days.length) return [];
  const out: Date[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + Math.max(1, noticeDays || 1));
  for (let i = 0; i < 90 && out.length < count; i++) {
    if (days.includes(d.getDay())) out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Global experiences are priced in their own currency — a Versailles ticket is
 * EUR 25, not INR 25. This used to hardcode the rupee symbol, so a €25 ticket
 * displayed as "₹25" and understated the real price by roughly 90x.
 */
const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '\u20B9', USD: '$', EUR: '\u20AC', GBP: '\u00A3', AED: 'AED ',
  SGD: 'S$', THB: '\u0E3F', AUD: 'A$', JPY: '\u00A5', MYR: 'RM ',
  IDR: 'Rp ', LKR: 'LKR ', NPR: 'NPR ', CHF: 'CHF ', CAD: 'C$',
};

function formatCurrency(amount: number, currencyCode?: string): string {
  const code = (currencyCode || 'INR').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  // Whole units: "₹2,220", never "₹2,220.44" (partner prices carry paise).
  return `${symbol}${Math.round(amount).toLocaleString(locale)}`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getCancellationLabel(policy: string | undefined): { label: string; color: string; desc: string } {
  switch (policy) {
    case 'flexible':
      return {
        label: 'Flexible',
        color: colors.success,
        desc: 'Full refund up to 24 hours before the activity.',
      };
    case 'moderate':
      return {
        label: 'Moderate',
        color: colors.warning,
        desc: 'Full refund up to 7 days before. 50% refund up to 24 hours before.',
      };
    case 'strict':
      return {
        label: 'Strict',
        color: colors.error,
        desc: 'Full refund up to 14 days before. No refund within 7 days.',
      };
    default:
      return {
        label: 'Standard',
        color: colors.info,
        desc: 'Refer to the activity provider for cancellation terms.',
      };
  }
}

/**
 * Append booking intent to a partner deep link.
 *
 * Mirrors the web's withBookingParams in app/activity/[id]/page.js so a user
 * who picked a date/traveller count here does not have to re-enter it on the
 * partner site. React Native has a WHATWG URL implementation but its
 * searchParams support is unreliable across engines, so build the query by
 * hand and only touch URLs we can see are well-formed.
 */
function withBookingParams(
  url: string,
  { date, adults, children }: { date?: string | null; adults?: number; children?: number } = {},
): string {
  if (!url) return url;
  const parts: string[] = [];
  if (date) parts.push(`date=${encodeURIComponent(date)}`);
  const a = Number(adults) || 0;
  const c = Number(children) || 0;
  if (a + c > 0) parts.push(`travelers=${a + c}`);
  if (a > 0) parts.push(`adults=${a}`);
  if (c > 0) parts.push(`children=${c}`);
  if (!parts.length) return url;
  // Preserve any existing query, and never push params past a fragment.
  const [beforeHash, hash] = url.split('#');
  // Some partner links already end in a bare "?" — appending "&" there would
  // yield "?&date=...". Use "?" unless real query content follows it.
  const qIndex = beforeHash.indexOf('?');
  const hasQuery = qIndex !== -1 && qIndex < beforeHash.length - 1;
  const sep = qIndex === -1 ? '?' : hasQuery ? '&' : '';
  const joined = beforeHash + sep + parts.join('&');
  return hash ? `${joined}#${hash}` : joined;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Horizontal paging image gallery with dots */
function ImageGallery({
  images,
  onOpenFullscreen,
  videoUri,
}: {
  images: string[];
  onOpenFullscreen: (index: number) => void;
  /** A clip to play over the first photo, when it may play now. */
  videoUri?: string | null;
}) {
  const { themeColors } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<FlatList>(null);

  const onScroll = useCallback(
    (e: any) => {
      const offsetX = e.nativeEvent.contentOffset.x;
      const index = Math.round(offsetX / SCREEN_WIDTH);
      if (index !== activeIndex && index >= 0 && index < images.length) {
        setActiveIndex(index);
      }
    },
    [activeIndex, images.length],
  );

  if (images.length === 0) {
    return (
      <View style={[galleryStyles.placeholder, { height: HERO_HEIGHT, backgroundColor: themeColors.surface }]}>
        <Ionicons name="image-outline" size={48} color={colors.gray[300]} />
        <Text style={[galleryStyles.placeholderText, { color: themeColors.textTertiary }]}>No images available</Text>
      </View>
    );
  }

  return (
    <View>
      <FlatList
        ref={scrollRef}
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(_, i) => `img-${i}`}
        renderItem={({ item, index }) => (
          <TouchableOpacity activeOpacity={0.9} onPress={() => onOpenFullscreen(index)}>
            <Image source={{ uri: item }} style={galleryStyles.heroImage} resizeMode="cover" />
            {/* Only over the first photo, and only while it is the one showing. */}
            {index === 0 && activeIndex === 0 && !!videoUri && <CardVideo uri={videoUri} />}
          </TouchableOpacity>
        )}
      />
      {/* Photo count, and a hint that tapping opens them full screen. */}
      <TouchableOpacity
        style={galleryStyles.countPill}
        onPress={() => onOpenFullscreen(activeIndex)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Open photos, ${activeIndex + 1} of ${images.length}`}
      >
        <Ionicons name="images-outline" size={13} color="#fff" />
        <Text style={galleryStyles.countText}>{activeIndex + 1} / {images.length}</Text>
      </TouchableOpacity>
    </View>
  );
}

const galleryStyles = StyleSheet.create({
  countPill: {
    position: 'absolute', right: 16, bottom: SHEET_OVERLAP + 16, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
  },
  countText: { color: '#fff', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  heroImage: {
    width: SCREEN_WIDTH,
    height: HERO_HEIGHT,
  },
  placeholder: {
    width: SCREEN_WIDTH,
    backgroundColor: colors.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    marginTop: spacing.sm,
    fontSize: fontSize.sm,
    color: colors.textTertiary,
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.5)',
    marginHorizontal: 4,
  },
  dotActive: {
    backgroundColor: '#ffffff',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});

/** Fullscreen image modal */


/** Single review card */
function ReviewCard({ review }: { review: any }) {
  const { themeColors } = useTheme();
  return (
    <View style={[reviewStyles.card, { backgroundColor: themeColors.surface }]}>
      <View style={reviewStyles.header}>
        <View style={reviewStyles.avatar}>
          <Text style={reviewStyles.avatarText}>
            {(review.customerName || 'A')[0].toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[reviewStyles.name, { color: themeColors.text }]}>{review.customerName || 'Anonymous'}</Text>
          <Text style={[reviewStyles.date, { color: themeColors.textTertiary }]}>{formatDate(review.createdAt)}</Text>
        </View>
        <StarRating rating={review.rating} size={14} />
      </View>
      {review.comment ? <Text style={[reviewStyles.comment, { color: themeColors.textSecondary }]}>{review.comment}</Text> : null}
    </View>
  );
}

const reviewStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.gray[50],
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.primary[700],
  },
  name: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  date: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 1,
  },
  comment: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
});

// ---------------------------------------------------------------------------
// Departures with live seats
// ---------------------------------------------------------------------------

/** Below this many seats a date says how many are left. */
const FEW_SEATS = 10;

/** One departure date card; reads its own seat count. Full dates can't be picked. */
function DepartureChip({ activityId, date, iso, selected, onPick, cardStyle }: {
  activityId: string; date: Date; iso: string; selected: boolean; onPick: () => void; cardStyle: any;
}) {
  const { themeColors } = useTheme();
  const seats = useSeats(activityId, iso);
  const full = !!seats && seats.available <= 0;
  const few = !!seats && !full && seats.available <= FEW_SEATS;
  return (
    <TouchableOpacity
      onPress={onPick}
      disabled={full}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: full }}
      accessibilityLabel={`${DAY_SHORT[date.getDay()]} ${date.getDate()} ${MONTH_SHORT[date.getMonth()]}${full ? ', full' : few ? `, ${seats!.available} seats left` : ''}`}
      style={[
        styles.dateChip,
        cardStyle,
        selected && { borderColor: '#2EC4B6', borderWidth: 2, backgroundColor: 'rgba(46,196,182,0.14)' },
        full && { opacity: 0.45 },
      ]}
    >
      <Text style={[styles.dateDow, { color: themeColors.textSecondary }]}>{DAY_SHORT[date.getDay()]}</Text>
      <Text style={[styles.dateDay, { color: themeColors.text }, full && { textDecorationLine: 'line-through' }]}>{date.getDate()}</Text>
      <Text style={[styles.dateMonth, { color: themeColors.text }]}>{MONTH_SHORT[date.getMonth()]}</Text>
      {full ? (
        <Text style={[styles.dateSeats, { color: '#DC2626' }]}>Full</Text>
      ) : few ? (
        <Text style={[styles.dateSeats, { color: '#C2410C' }]}>{seats!.available} left</Text>
      ) : null}
    </TouchableOpacity>
  );
}

/**
 * What one person really pays (trek price + GST + fees), asked of the server
 * so it is right whatever the pricing rules are. Shown under the per-person
 * price so the total at checkout is no surprise.
 */
function OneTravellerTotal({ activityId, iso, base }: { activityId: string; iso: string | null; base: number }) {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    (bookingAPI as any)
      .calculateBreakdown({ activityId, adults: 1, children: 0, date: iso || undefined })
      .then((r: any) => { const t = (r?.data || r)?.totalPayable; if (alive && Number.isFinite(t)) setTotal(t); })
      .catch(() => {});
    return () => { alive = false; };
  }, [activityId, iso]);
  if (total == null || Math.round(total) <= Math.round(base)) return null;
  return <Text style={styles.bottomTotal} numberOfLines={1}>{formatCurrency(total)} incl. GST & fees</Text>;
}

/** "· 4 seats left" for the picked date in the book bar, when seats are low. */
function PickedSeats({ activityId, iso }: { activityId: string; iso: string | null }) {
  const seats = useSeats(activityId, iso);
  if (!seats || seats.available > FEW_SEATS) return null;
  return (
    <Text style={styles.bottomSeats} numberOfLines={1}>
      {seats.available <= 0 ? 'This date is full' : `Only ${seats.available} seat${seats.available === 1 ? '' : 's'} left`}
    </Text>
  );
}

// ---------------------------------------------------------------------------
// Section wrapper
// ---------------------------------------------------------------------------

function Section({
  title,
  children,
  id,
}: {
  title: string;
  children: React.ReactNode;
  id?: string;
}) {
  const { themeColors } = useTheme();
  return (
    <View style={sectionStyles.container}>
      <Text style={[sectionStyles.title, { color: themeColors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

const sectionStyles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.lg,
    paddingTop: 32,
  },
  title: {
    fontSize: 20,
    lineHeight: 28,
    fontFamily: fonts.bold,
    color: colors.text,
    marginBottom: 14,
  },
});

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------

export default function ActivityDetailScreen() {
  const { themeColors, isDarkMode } = useTheme();
  // date/adults/children/variantId/autobook arrive when the chat agent has
  // already collected the booking intent (see chat's confirm_booking card).
  const {
    id,
    date: paramDate,
    adults: paramAdults,
    children: paramChildren,
    variantId: paramVariantId,
    autobook: paramAutobook,
  } = useLocalSearchParams<{
    id: string;
    date?: string;
    adults?: string;
    children?: string;
    variantId?: string;
    autobook?: string;
  }>();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const reviewsSectionY = useRef(0);

  // State
  const [activity, setActivity] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [reviewMeta, setReviewMeta] = useState<{ total: number; averageRating: number }>({
    total: 0,
    averageRating: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [descExpanded, setDescExpanded] = useState(false);
  const [allHighlights, setAllHighlights] = useState(false);
  const [similar, setSimilar] = useState<any[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  // Departure picked on this page (index into the next few dates), the open
  // itinerary day, and the price tab.
  const [pickedDeparture, setPickedDeparture] = useState(0);
  // The hero clip plays while the top photo is on screen and the phone allows
  // it; scrolling past the photo stops it (state flips only on the change).
  const videoAllowed = useHeroVideoAllowed();
  const [heroOnScreen, setHeroOnScreen] = useState(true);
  const [openDay, setOpenDay] = useState<number | null>(0);
  const [priceTab, setPriceTab] = useState<'in' | 'out' | 'carry'>('in');
  // The departure date to hand to checkout, written during render.
  const departureISO = useRef<string | null>(null);
  const [fullscreenVisible, setFullscreenVisible] = useState(false);
  const [fullscreenIndex, setFullscreenIndex] = useState(0);

  // Scroll-driven header opacity
  const scrollY = useRef(new Animated.Value(0)).current;
  // Treks open on the sliding card row, which is taller than the photo hero.
  const heroH = isTrekking(activity) ? CAROUSEL_HERO_H : HERO_HEIGHT;
  const heroHRef = useRef(heroH);
  heroHRef.current = heroH;
  useEffect(() => {
    let vis = true;
    const id = scrollY.addListener(({ value }) => {
      const now = value < heroHRef.current - 80;
      if (now !== vis) { vis = now; setHeroOnScreen(now); }
    });
    return () => scrollY.removeListener(id);
  }, [scrollY]);
  const headerOpacity = scrollY.interpolate({
    // Solid before the big poster name slides under the bar, so the two never
    // show through each other.
    inputRange: [Math.max(0, heroH - 420), Math.max(1, heroH - 300)],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  // ---------------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------------

  const fetchActivity = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await activityMarketplaceAPI.getActivityById(id);
      if (response?.success && response.data) {
        setActivity(response.data);
        // Feed the "Pick up where you left off" rail on Things to Do (web parity:
        // the detail page records the view in recently-viewed history).
        trackRecentlyViewed(response.data);
        // Similar activities rail (web parity) — non-critical, fire-and-forget.
        activityMarketplaceAPI
          .getSimilarActivities(response.data._id)
          .then((r: any) => {
            const list = r?.data || r?.activities || [];
            if (Array.isArray(list)) setSimilar(list.slice(0, 10));
          })
          .catch(() => {});
      } else {
        setError('Activity not found.');
      }
    } catch (err: any) {
      console.error('[ActivityDetail] fetch error:', err.message);
      setError(err.message || 'Failed to load activity details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchReviews = useCallback(async () => {
    if (!id) return;
    try {
      const res = await makeAPICall(`/activities/${id}/reviews?page=1&sort=newest&limit=3`);
      if (res?.success) {
        setReviews(res.data || []);
        setReviewMeta({
          total: res.pagination?.total || res.total || 0,
          averageRating: res.averageRating ?? res.data?.[0]?.activityRating ?? 0,
        });
      }
    } catch (err: any) {
      // Non-fatal -- we just show no reviews
      console.warn('[ActivityDetail] reviews fetch:', err.message);
    }
  }, [id]);

  useEffect(() => {
    fetchActivity();
    fetchReviews();
  }, [fetchActivity, fetchReviews]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleScrollToReviews = () => {
    if (reviewsSectionY.current && scrollRef.current) {
      scrollRef.current.scrollTo({ y: reviewsSectionY.current, animated: true });
    }
  };

  const handleOpenFullscreen = (index: number) => {
    setFullscreenIndex(index);
    setFullscreenVisible(true);
  };

  // Headout and Viator listings are affiliate inventory: Prayana never holds the
  // seat, so pushing them into /activity/book would create an order the partner
  // knows nothing about — which is exactly why those bookings were failing. Send
  // the user to the partner's own checkout instead, as the web does.
  const affiliateDeepLink: string | null =
    activity?.provider?.mode === 'affiliate'
      ? activity.provider.deepLink ||
        // canonicalUrl is absolute; externalData.url is a site-relative path
        // ("/versailles-palace-tickets/...") and is useless to Linking.openURL.
        activity.externalData?.canonicalUrl ||
        null
      : null;

  const partnerName =
    activity?.provider?.providerName ||
    (activity?.source === 'headout'
      ? 'Headout'
      : activity?.source === 'viator'
        ? 'Viator'
        : null);

  const requireAuth = useRequireAuth();
  const handleBookNow = () => {
    if (!activity) return;

    if (affiliateDeepLink) {
      // No auth gate: there is nothing to save to the account, and a login wall
      // in front of an outbound affiliate link only loses the click.
      const url = withBookingParams(affiliateDeepLink, {
        date: paramDate || null,
        adults: Number(paramAdults) || 2,
        children: Number(paramChildren) || 0,
      });
      Linking.openURL(url).catch(() => {
        Toast.show({
          type: 'error',
          text1: 'Could not open partner site',
          text2: `We could not reach ${partnerName || 'the partner'} on this device.`,
        });
      });
      return;
    }

    const bookDate = paramDate || departureISO.current;
    const parts = [
      bookDate ? `date=${encodeURIComponent(bookDate)}` : '',
      paramAdults ? `adults=${encodeURIComponent(paramAdults)}` : '',
      paramChildren ? `children=${encodeURIComponent(paramChildren)}` : '',
      paramVariantId ? `variantId=${encodeURIComponent(paramVariantId)}` : '',
    ].filter(Boolean);
    const target = `/activity/book/${activity._id}${parts.length ? `?${parts.join('&')}` : ''}`;
    if (!requireAuth({ reason: 'Sign in to book this activity. Your booking and payment receipt will be saved to your account.', redirectAfter: target })) return;
    router.push(target);
  };

  // The chat agent's "Confirm booking" card routes here with autobook=1 so the
  // user keeps the single tap they already made in chat. Fire once, only after
  // the activity has loaded, so the handler can see provider.mode and pick the
  // affiliate vs internal path. A ref guard (not a dep on handleBookNow, which
  // is rebuilt every render) keeps this from re-firing on re-render or on a
  // back-navigation to this screen.
  // Hold the latest closure so the effect below need not depend on it. Declared
  // before the effect: `const` is not hoisted, so reading it from an effect that
  // appears earlier in the body would hit the temporal dead zone on first render
  // — which is precisely when autobook fires.
  const handleBookNowRef = useRef<(() => void) | null>(null);
  handleBookNowRef.current = handleBookNow;

  const autobookFired = useRef(false);
  useEffect(() => {
    if (paramAutobook !== '1' || autobookFired.current) return;
    if (loading || !activity) return;
    autobookFired.current = true;
    handleBookNowRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramAutobook, loading, activity]);


  // ---------------------------------------------------------------------------
  // Loading / Error states
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      // The page's outline at once, filled in as the data lands.
      <View style={[styles.screen, { backgroundColor: themeColors.background }]}>
        <SkeletonDetailPage photo={handedOffPhoto(id)} />
      </View>
    );
  }

  if (error || !activity) {
    return (
      <SafeAreaView style={[styles.loadingContainer, { backgroundColor: themeColors.background }]} edges={['top']}>
        <ErrorView
          fullScreen
          title="Could not load activity"
          message={error || 'The activity you are looking for could not be found.'}
          onRetry={fetchActivity}
        />
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const ownImages: string[] = (activity.images?.map((img: any) =>
    typeof img === 'string' ? img : img?.url,
  ) || []).filter(Boolean);
  // A listing with no photos still opens on a matching travel photo.
  const images: string[] = ownImages.length ? ownImages : [fallbackPhoto(activity)];

  const basePrice =
    activity.pricing?.basePrice ?? activity.pricing?.adultPrice ?? activity.price ?? 0;
  const priceCurrency =
    (activity as any).pricing?.currency || (activity as any).currency || 'INR';

  const avgRating =
    activity.averageRating ?? activity.rating?.average ?? reviewMeta.averageRating ?? 0;
  const totalReviews =
    activity.totalReviews ?? activity.rating?.count ?? reviewMeta.total ?? 0;
  const hasReviews = totalReviews > 0 || reviews.length > 0;

  // Highlights are the experience's selling points; inclusions/exclusions are a
  // SEPARATE thing (what the price does / doesn't cover). The old code read
  // `highlights || whatsIncluded` into one list — wrong data. Web parity:
  // pricing.includesWhat (green ✓) vs pricing.excludesWhat (red ✗).
  const highlights: string[] = activity.highlights || [];
  const includesWhat: string[] =
    activity.pricing?.includesWhat || activity.whatsIncluded || activity.includesWhat || [];
  const excludesWhat: string[] =
    activity.pricing?.excludesWhat || activity.whatsNotIncluded || activity.excludesWhat || [];
  const faqs: Array<{ question: string; answer: string }> = Array.isArray(activity.faqs)
    ? activity.faqs.filter((f: any) => f?.question && f?.answer)
    : [];
  const categories: string[] = Array.isArray(activity.category)
    ? activity.category
    : activity.category
      ? [activity.category]
      : [];

  const cancellation = getCancellationLabel(activity.cancellationPolicy?.type || activity.cancellationPolicy);

  // Our canned schedule ("full refund up to 7 days before") is Prayana's policy.
  // On an affiliate listing the partner owns the refund, so stating ours would
  // be a promise we cannot keep. The server already ships the correct sentence
  // in cancellationPolicyDetail — prefer it whenever it is present.
  const cancellationDesc: string =
    (typeof activity.cancellationPolicyDetail === 'string' &&
      activity.cancellationPolicyDetail.trim()) ||
    cancellation.desc;

  // Headout/Viator send a ready-made `label` ("7 hours"); our own listings send
  // display, or value+unit. The previous expression's ternary bound across the
  // `||`, so the pre-formatted strings were computed and then thrown away.
  const duration: string | null =
    activity.duration?.label ||
    activity.duration?.display ||
    (activity.duration?.value
      ? `${activity.duration.value} ${activity.duration.unit || 'hours'}`
      : null);

  const isInstantBooking = activity.instantBooking?.enabled ?? false;

  // When it runs: "Every Friday" from the weekly schedule, or the next date.
  // The list endpoint sends weeklySchedule; the detail endpoint sends the raw
  // availabilitySchedule rows, so rebuild the weekdays from the open ones.
  const openDays: number[] = Array.isArray(activity.availabilitySchedule)
    ? [...new Set<number>(
        activity.availabilitySchedule
          .filter((r: any) => !r?.isBlocked && !r?.specificDate && typeof r?.dayOfWeek === 'number')
          .map((r: any) => r.dayOfWeek),
      )].sort((x, y) => x - y)
    : [];
  // The bus's departure, for stops the organiser listed without a time.
  const schedRows: any[] = Array.isArray(activity.availabilitySchedule)
    ? activity.availabilitySchedule.filter((r: any) => !r?.isBlocked && r?.startTime)
    : [];
  const departTimes = [...new Set(schedRows.map((r: any) =>
    r.endTime && r.endTime !== r.startTime ? `${clock12(r.startTime)} – ${clock12(r.endTime)}` : clock12(r.startTime)))];
  const departLabel = departTimes.length === 1 ? departTimes[0] : null;
  const runs: string | null = scheduleLine(
    activity.weeklySchedule?.days?.length || !openDays.length
      ? activity
      : { ...activity, weeklySchedule: { days: openDays } },
    null,
  );

  const safetyInfo = activity.safetyRequirements || activity.requirements || null;
  const meetingPoint = activity.meetingPoint || activity.location?.meetingPoint || null;

  // Key facts under the title, as icon tiles. Only facts the listing actually
  // has; at most four so they fit one row.
  const city = activity.location?.city || activity.city;
  const facts = [
    duration && { icon: 'time-outline', value: duration, label: 'Duration' },
    difficultyOf(activity) && { icon: 'trending-up-outline', value: difficultyOf(activity)!, label: 'Difficulty' },
    runs && { icon: 'calendar-outline', value: runs, label: 'Runs' },
    typeof safetyInfo === 'object' && safetyInfo?.fitnessLevel &&
      { icon: 'fitness-outline', value: String(safetyInfo.fitnessLevel), label: 'Fitness' },
    isInstantBooking && !affiliateDeepLink && { icon: 'flash-outline', value: 'Instant', label: 'Confirmation' },
    Number(activity.groupSize?.max) > 1 && { icon: 'people-outline', value: `${activity.groupSize.max} max`, label: 'Group' },
    city && { icon: 'location-outline', value: city, label: 'Where' },
  ].filter(Boolean).slice(0, 4) as { icon: any; value: string; label: string }[];

  const HIGHLIGHTS_SHOWN = 4;
  const shownHighlights = allHighlights ? highlights : highlights.slice(0, HIGHLIGHTS_SHOWN);

  // ── Poster hero ──
  const trek = isTrekking(activity);
  const poster = posterName(activity.title || '', trek);
  const region = regionOf(activity, trek);
  const placeLine =
    region ||
    [activity.location?.city || activity.city, activity.location?.state || activity.state].filter(Boolean).join(', ');
  const heroTags = [poster.kind, ...categories].filter(
    (t, i, all): t is string => !!t && all.findIndex((x) => String(x).toLowerCase() === String(t).toLowerCase()) === i,
  ).slice(0, 2);

  // ── Who runs it ──
  const operatorName: string | null = activity.business?.businessName || null;
  const operatorInitials = (operatorName || '')
    .split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('');

  // ── Departures: the next few dates on its weekly days (own listings only) ──
  const departures = affiliateDeepLink ? [] : nextDepartures(openDays, Number(activity.advanceBookingDays) || 1);
  const picked = departures[Math.min(pickedDeparture, departures.length - 1)] || null;
  departureISO.current = picked ? toLocalISODate(picked) : null;
  const pickedLine = picked
    ? `${DAY_SHORT[picked.getDay()]} ${picked.getDate()} ${MONTH_SHORT[picked.getMonth()]} departure`
    : null;

  // ── Day by day ──
  const itinerary: any[] = Array.isArray(activity.itinerary)
    ? [...activity.itinerary].filter((d) => d?.title || d?.description).sort((a, b) => (a.dayNumber || 0) - (b.dayNumber || 0))
    : [];

  // ── Price tabs: included / not included / what to carry ──
  const carryList: string[] = Array.isArray(activity.thingsToCarry) && activity.thingsToCarry.length
    ? activity.thingsToCarry
    : Array.isArray(safetyInfo?.whatToBring) ? safetyInfo.whatToBring : [];
  const priceTabs = ([
    ['in', 'Included', includesWhat],
    ['out', 'Not included', excludesWhat],
    ['carry', 'Carry', carryList],
  ] as const).filter(([, , list]) => list.length > 0);
  const activeTab = priceTabs.find(([k]) => k === priceTab) || priceTabs[0];
  const tabMark = {
    in: { icon: 'checkmark', bg: isDarkMode ? 'rgba(45,212,191,0.18)' : 'rgba(46,196,182,0.18)', fg: isDarkMode ? '#2DD4BF' : '#0F766E' },
    out: { icon: 'close', bg: isDarkMode ? 'rgba(248,113,113,0.16)' : 'rgba(239,68,68,0.12)', fg: isDarkMode ? '#F87171' : '#DC2626' },
    carry: { icon: 'bag-handle-outline', bg: isDarkMode ? 'rgba(251,146,60,0.16)' : 'rgba(249,115,22,0.15)', fg: isDarkMode ? '#FB923C' : '#C2410C' },
  } as const;

  // ── Boarding points ──
  const boardingPoints: any[] = Array.isArray(activity.boardingPoints)
    ? activity.boardingPoints.filter((b: any) => b?.name)
    : [];
  const openPlace = (b: any) => {
    const lat = b?.coordinates?.lat;
    const lng = b?.coordinates?.lng;
    const url = b?.mapsUrl
      || (lat && lng ? `https://maps.apple.com/?q=${lat},${lng}` : b?.address ? `https://maps.apple.com/?q=${encodeURIComponent(b.address)}` : null);
    if (url) Linking.openURL(url).catch(() => {});
  };

  const sandBg = isDarkMode ? SAND.dark : SAND.light;
  const cardStyle = { backgroundColor: themeColors.surfaceElevated, borderColor: themeColors.border };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <View style={[styles.screen, { backgroundColor: themeColors.background }]}>
      {/* Animated header background */}
      <Animated.View
        style={[
          styles.animatedHeader,
          {
            backgroundColor: themeColors.background,
            borderBottomColor: themeColors.border,
            opacity: headerOpacity,
            paddingTop: Platform.OS === 'ios'
              ? (RNStatusBar.currentHeight || 44) + 4
              : (RNStatusBar.currentHeight || 0) + 10,
          },
        ]}
      >
        <Text style={[styles.animatedHeaderTitle, { color: themeColors.text }]} numberOfLines={1}>
          {activity.title}
        </Text>
      </Animated.View>

      {/* Floating back button */}
      <SafeAreaView style={styles.backBtnContainer} edges={['top']}>
        <TouchableOpacity
          style={[styles.glassBtn, isDarkMode && styles.glassBtnDark]}
          onPress={() => goBack()}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={22} color={isDarkMode ? '#fff' : '#222222'} />
        </TouchableOpacity>
      </SafeAreaView>

      {/* Floating save (wishlist) button */}
      <SafeAreaView style={styles.saveBtnContainer} edges={['top']}>
        {/* Same popping heart as the cards. */}
        <HeartButton id={String(activity._id)} size={21} plain color={isDarkMode ? '#fff' : '#222222'} style={[styles.glassBtn, isDarkMode && styles.glassBtnDark]} />
      </SafeAreaView>

      <Animated.ScrollView
        ref={scrollRef as any}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true },
        )}
        scrollEventThrottle={16}
      >
        {/* Poster hero: the photos, with the name laid over the bottom. */}
        <View>
          {trek ? (
            <HeroCarousel
              images={images}
              clip={trekArtFor(activity)?.video}
              playVideo={videoAllowed && heroOnScreen}
              autoplay={heroOnScreen}
              onOpenPhoto={handleOpenFullscreen}
            />
          ) : (
            <ImageGallery
              images={images}
              onOpenFullscreen={handleOpenFullscreen}
              videoUri={null}
            />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.88)']}
            locations={[0, 0.22, 0.45, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.heroText} pointerEvents="none">
            {heroTags.length > 0 && (
              <View style={styles.heroTags}>
                {heroTags.map((t) => (
                  <View key={t} style={styles.heroTag}>
                    <Text style={styles.heroTagText}>{String(t).toUpperCase()}</Text>
                  </View>
                ))}
              </View>
            )}
            {trek ? (
              <Text style={[styles.posterName, styles.posterNameCompact]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {poster.name.toUpperCase()}
              </Text>
            ) : (
              <Text style={styles.heroTitle} numberOfLines={3}>{activity.title}</Text>
            )}
            {!!placeLine && (
              <View style={styles.heroPlace}>
                <Ionicons name="location-outline" size={16} color="rgba(255,255,255,0.92)" />
                <Text style={styles.heroPlaceText} numberOfLines={1}>{placeLine}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Content sheet, rounded, over the photo's bottom edge */}
        <View style={[styles.sheet, { backgroundColor: themeColors.background }]}>
          {/* Full name for treks (the poster shows the short one) and rating */}
          <View style={styles.sheetHead}>
            {trek && (
              <Text style={[styles.fullTitle, { color: themeColors.textSecondary }]} numberOfLines={2}>
                {activity.title}
              </Text>
            )}
            {/* Rating row — only once there's a rating to show; "0.0 (0 reviews)"
                on a new listing reads as a bad score rather than no score. */}
            {hasReviews && (
              <TouchableOpacity style={styles.ratingRow} onPress={handleScrollToReviews} activeOpacity={0.7}>
                <StarRating rating={Math.round(avgRating)} size={16} />
                <Text style={[styles.ratingText, { color: themeColors.textSecondary }]}>
                  {avgRating.toFixed(1)} ({totalReviews} review{totalReviews !== 1 ? 's' : ''})
                </Text>
              </TouchableOpacity>
            )}

            {/* Key facts: duration, when it runs, fitness, group, where.
                The price lives in the sticky bar, so it isn't repeated here. */}
            {facts.length > 0 && (
              <View style={styles.factsRow}>
                {facts.map((f) => (
                  <View key={f.label} style={[styles.fact, cardStyle]}>
                    <Ionicons name={f.icon} size={20} color="#1DA599" />
                    {/* A single long word ("Chikkamagaluru") would break mid-word over two lines */}
                    <Text
                      style={[styles.factValue, { color: themeColors.text }]}
                      numberOfLines={f.value.includes(' ') ? 2 : 1}
                      adjustsFontSizeToFit={!f.value.includes(' ')}
                      minimumFontScale={0.7}
                    >
                      {f.value}
                    </Text>
                    <Text style={[styles.factLabel, { color: themeColors.textTertiary }]}>{f.label}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Who runs it */}
            {!!operatorName && !affiliateDeepLink && (
              <View style={[styles.operator, cardStyle]}>
                <LinearGradient colors={['#2EC4B6', '#1DA599']} style={styles.operatorAvatar}>
                  <Text style={styles.operatorInitials}>{operatorInitials}</Text>
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.operatorLabel, { color: themeColors.textTertiary }]}>Hosted by</Text>
                  <Text style={[styles.operatorName, { color: themeColors.text }]} numberOfLines={1}>{operatorName}</Text>
                </View>
                {!hasReviews && (
                  <View style={styles.newChip}>
                    <Text style={[styles.newChipText, { color: themeColors.text }]}>New on Prayana</Text>
                  </View>
                )}
              </View>
            )}

            {/* Tell the user before they tap that checkout happens on the partner
                site — otherwise leaving the app looks like a bug. */}
            {affiliateDeepLink && (
              <View style={[styles.partnerNotice, cardStyle]}>
                <Ionicons name="open-outline" size={16} color={themeColors.textSecondary} />
                <Text style={[styles.partnerNoticeText, { color: themeColors.textSecondary }]}>
                  Secure checkout on {partnerName || 'our booking partner'}. You'll finish
                  booking on their site.
                </Text>
              </View>
            )}
          </View>

          {/* Pick a departure: the next dates it runs, carried into checkout */}
          {departures.length > 0 && (
            <View style={styles.block}>
              <Text style={[sectionStyles.title, styles.padX, { color: themeColors.text, marginBottom: 2 }]}>Pick a departure</Text>
              {!!runs && (
                <Text style={[styles.blockSub, styles.padX, { color: themeColors.textSecondary }]}>{runs}</Text>
              )}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
                {departures.map((d, i) => (
                  <DepartureChip
                    key={d.toISOString()}
                    activityId={String(activity._id)}
                    date={d}
                    iso={toLocalISODate(d)}
                    selected={d === picked}
                    onPick={() => setPickedDeparture(i)}
                    cardStyle={cardStyle}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          {/* Description */}
          <Section title={trek ? 'About this trek' : 'About'}>
            {/* Collapsed: the first paragraph only. Clipping the whole text left
                a stray "…" line where the blank line after it fell. */}
            <Text
              style={[styles.descText, { color: themeColors.textSecondary }]}
              numberOfLines={descExpanded ? undefined : DESCRIPTION_PREVIEW_LINES + 1}
            >
              {descExpanded
                ? activity.description || 'No description available.'
                : String(activity.description || 'No description available.').split(/\n\s*\n/)[0].trim()}
            </Text>
            {activity.description && activity.description.length > 150 && (
              <TouchableOpacity onPress={() => setDescExpanded(!descExpanded)} hitSlop={8}>
                <Text style={[styles.readMore, { color: themeColors.text }]}>
                  {descExpanded ? 'Show less' : 'Read more'}
                </Text>
              </TouchableOpacity>
            )}
          </Section>

          {/* Highlights — the experience's selling points, as tiles */}
          {highlights.length > 0 && (
            <Section title="Highlights">
              <View style={styles.hlGrid}>
                {shownHighlights.map((item, idx) => (
                  <View key={idx} style={styles.hlTile}>
                    <Ionicons name={HIGHLIGHT_ICONS[idx % HIGHLIGHT_ICONS.length]} size={22} color={themeColors.text} />
                    <Text style={[styles.hlText, { color: themeColors.text }]} numberOfLines={4}>{item}</Text>
                  </View>
                ))}
              </View>
              {highlights.length > HIGHLIGHTS_SHOWN && (
                <TouchableOpacity onPress={() => setAllHighlights(!allHighlights)} hitSlop={8}>
                  <Text style={[styles.readMore, { color: themeColors.text }]}>
                    {allHighlights ? 'Show less' : `Show all ${highlights.length} highlights`}
                  </Text>
                </TouchableOpacity>
              )}
            </Section>
          )}

          {/* Day by day */}
          {itinerary.length > 0 && (
            <View style={[styles.itinerary, { backgroundColor: sandBg }]}>
              <Text style={styles.eyebrow}>DAY BY DAY</Text>
              <Text style={[sectionStyles.title, { color: themeColors.text, marginTop: 4, marginBottom: 18 }]}>
                {itinerary.length === 2 ? 'Your weekend' : 'Your trip'}
              </Text>
              {itinerary.map((day, i) => {
                const open = openDay === i;
                const last = i === itinerary.length - 1;
                const tags = [
                  ...String(day.meals || '').split(',').map((m: string) => m.trim()),
                  String(day.stayType || '').trim(),
                ].filter(Boolean);
                return (
                  <View key={day._id || i} style={styles.dayRow}>
                    <View style={styles.dayRail}>
                      <View style={[styles.dayDot, { backgroundColor: i === 0 ? ORANGE : '#111827' }]}>
                        <Text style={styles.dayDotText}>{day.dayNumber || i + 1}</Text>
                      </View>
                      {!last && <View style={[styles.dayLine, { backgroundColor: SAND.line }]} />}
                    </View>
                    <View style={[styles.dayBody, last && { paddingBottom: 0 }]}>
                      <TouchableOpacity
                        onPress={() => setOpenDay(open ? null : i)}
                        activeOpacity={0.7}
                        style={styles.dayHead}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: open }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.dayWhen, { color: themeColors.textSecondary }]}>Day {day.dayNumber || i + 1}</Text>
                          <Text style={[styles.dayTitle, { color: themeColors.text }]}>{day.title || `Day ${i + 1}`}</Text>
                        </View>
                        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={themeColors.textSecondary} />
                      </TouchableOpacity>
                      {open && !!day.description && (
                        <Text style={[styles.dayText, { color: themeColors.textSecondary }]}>{day.description}</Text>
                      )}
                      {tags.length > 0 && (
                        <View style={styles.dayTags}>
                          {tags.map((t) => (
                            <View key={t} style={[styles.dayTag, cardStyle]}>
                              <Text style={[styles.dayTagText, { color: themeColors.text }]}>{t}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* What's in the price: included / not included / carry */}
          {activeTab && (
            <Section title="What's in the price">
              {priceTabs.length > 1 && (
                <View style={[styles.tabs, cardStyle]}>
                  {priceTabs.map(([key, label]) => {
                    const on = key === activeTab[0];
                    return (
                      <TouchableOpacity
                        key={key}
                        onPress={() => setPriceTab(key)}
                        activeOpacity={0.8}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        style={[styles.tab, on && { backgroundColor: '#111827' }]}
                      >
                        <Text style={[styles.tabText, { color: on ? '#fff' : themeColors.text }]}>{label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
              <View style={{ gap: 10, marginTop: priceTabs.length > 1 ? 14 : 0 }}>
                {activeTab[2].map((item, idx) => {
                  const mark = tabMark[activeTab[0]];
                  return (
                    <View key={idx} style={styles.listRow}>
                      <View style={[styles.listMark, { backgroundColor: mark.bg }]}>
                        <Ionicons name={mark.icon} size={12} color={mark.fg} />
                      </View>
                      <Text style={[styles.listText, { color: themeColors.text }]}>{item}</Text>
                    </View>
                  );
                })}
              </View>
            </Section>
          )}

          {/* Boarding points with pickup times */}
          {boardingPoints.length > 0 && (
            <Section title="Boarding points">
              {boardingPoints.some((b) => !String(b.pickupTime || '').trim()) && (
                <View style={styles.boardNote}>
                  <Ionicons name="time-outline" size={16} color={themeColors.text} />
                  <Text style={[styles.boardNoteText, { color: themeColors.textSecondary }]}>
                    {departLabel ? <Text style={{ color: themeColors.text, fontFamily: fonts.bold }}>Bus departs {departLabel}. </Text> : null}
                    The organiser hasn't listed a time for each stop.
                  </Text>
                </View>
              )}
              <View style={[styles.boardCard, cardStyle]}>
                {boardingPoints.map((b, i) => {
                  const time = clock12(b.pickupTime);
                  const canOpen = !!(b.mapsUrl || b.coordinates?.lat || b.address);
                  return (
                    <TouchableOpacity
                      key={b._id || i}
                      disabled={!canOpen}
                      onPress={() => openPlace(b)}
                      activeOpacity={0.7}
                      style={[styles.boardRow, i < boardingPoints.length - 1 && { borderBottomWidth: 1, borderBottomColor: themeColors.border }]}
                    >
                      {!!time && (
                        <View style={[styles.boardTime, i === 0 ? { backgroundColor: '#111827' } : { backgroundColor: themeColors.background, borderWidth: 1, borderColor: themeColors.border }]}>
                          <Text style={[styles.boardTimeText, { color: i === 0 ? '#fff' : themeColors.text }]}>{time}</Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.boardName, { color: themeColors.text }]} numberOfLines={2}>{b.name}</Text>
                        {!!b.address && (
                          <Text style={[styles.boardAddr, { color: themeColors.textTertiary }]} numberOfLines={1}>{b.address}</Text>
                        )}
                      </View>
                      {canOpen && <Ionicons name="navigate-outline" size={16} color={themeColors.textTertiary} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Section>
          )}

          {/* Safety & Requirements (the packing list lives in the Carry tab) */}
          {safetyInfo && (safetyInfo.minimumAge || safetyInfo.fitnessLevel || typeof safetyInfo === 'string') && (
            <Section title="Safety & Requirements">
              {safetyInfo.minimumAge && (
                <View style={styles.highlightRow}>
                  <Ionicons name="person-outline" size={18} color="#1DA599" style={{ marginRight: spacing.sm }} />
                  <Text style={[styles.highlightText, { color: themeColors.textSecondary }]}>Minimum age: {safetyInfo.minimumAge} years</Text>
                </View>
              )}
              {safetyInfo.fitnessLevel && (
                <View style={styles.highlightRow}>
                  <Ionicons name="fitness-outline" size={18} color="#1DA599" style={{ marginRight: spacing.sm }} />
                  <Text style={[styles.highlightText, { color: themeColors.textSecondary }]}>Fitness level: {safetyInfo.fitnessLevel}</Text>
                </View>
              )}
              {typeof safetyInfo === 'string' && (
                <Text style={[styles.highlightText, { color: themeColors.textSecondary }]}>{safetyInfo}</Text>
              )}
            </Section>
          )}

          {/* Reviews — hidden until the listing has any. */}
          {hasReviews && (
          <View
            onLayout={(e) => {
              reviewsSectionY.current = e.nativeEvent.layout.y;
            }}
          >
            <Section title="Reviews">
              {/* Average rating display */}
              {totalReviews > 0 && (
                <View style={styles.avgRatingContainer}>
                  <Text style={styles.avgRatingNumber}>{avgRating.toFixed(1)}</Text>
                  <View style={{ marginLeft: spacing.md }}>
                    <StarRating rating={Math.round(avgRating)} size={20} />
                    <Text style={[styles.avgRatingSubtext, { color: themeColors.textSecondary }]}>
                      Based on {totalReviews.toLocaleString('en-IN')} review
                      {totalReviews !== 1 ? 's' : ''}
                      {partnerName && reviews.length === 0 ? ` on ${partnerName}` : ''}
                    </Text>
                  </View>
                </View>
              )}

              {reviews.length > 0 ? (
                <>
                  {reviews.map((review, idx) => (
                    <ReviewCard key={review._id || idx} review={review} />
                  ))}
                  {reviews.length >= 3 && reviewMeta.total > reviews.length && (
                    <Button
                      title={`View All ${reviewMeta.total.toLocaleString('en-IN')} Reviews`}
                      onPress={() => router.push(`/activity/reviews/${id}`)}
                      variant="outline"
                      size="md"
                      fullWidth
                    />
                  )}
                </>
              ) : (
                <Text style={[styles.emptyReviews, { color: themeColors.textTertiary }]}>
                  {totalReviews > 0 && partnerName
                    ? `Individual reviews live on ${partnerName}. The rating above is their verified traveller score.`
                    : 'No reviews yet. Be the first to review!'}
                </Text>
              )}
            </Section>
          </View>
          )}

          {/* Cancellation */}
          <Section title="Cancellation">
            <View style={[styles.policyCard, cardStyle]}>
              <Ionicons name="shield-checkmark-outline" size={22} color="#1DA599" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.cancellationLabel, { color: themeColors.text }]}>{cancellation.label}</Text>
                <Text style={[styles.cancellationDesc, { color: themeColors.textSecondary }]}>{cancellationDesc}</Text>
              </View>
            </View>
          </Section>

          {/* Location */}
          {(activity.location?.address || (meetingPoint && !boardingPoints.length)) && (
            <Section title="Location">
              {activity.location?.address && (
                <View style={styles.highlightRow}>
                  <Ionicons name="map-outline" size={18} color="#1DA599" style={{ marginRight: spacing.sm }} />
                  <Text style={[styles.highlightText, { color: themeColors.textSecondary }]}>{activity.location.address}</Text>
                </View>
              )}
              {meetingPoint && !boardingPoints.length && (
                <View style={[styles.highlightRow, { marginTop: spacing.sm }]}>
                  <Ionicons name="flag-outline" size={18} color="#1DA599" style={{ marginRight: spacing.sm }} />
                  <Text style={[styles.highlightText, { color: themeColors.textSecondary }]}>
                    Meeting point: {typeof meetingPoint === 'string' ? meetingPoint : meetingPoint.description || meetingPoint.address || ''}
                  </Text>
                </View>
              )}
              {/* Open in Maps — robust alternative to an embedded MapView (which
                  doesn't render well inside a scroll on iOS). */}
              {(() => {
                const c = activity.location?.coordinates || activity.location?.geo;
                const lat = c?.lat ?? c?.latitude;
                const lng = c?.lng ?? c?.longitude;
                const q = lat && lng ? `${lat},${lng}` : activity.location?.address;
                if (!q) return null;
                return (
                  <TouchableOpacity
                    style={styles.mapsBtn}
                    onPress={() => Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(q)}`).catch(() => {})}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="navigate" size={16} color={colors.primary[600]} />
                    <Text style={styles.mapsBtnText}>Open in Maps</Text>
                  </TouchableOpacity>
                );
              })()}
            </Section>
          )}

          {/* FAQ — web parity (FAQSection) */}
          {faqs.length > 0 && (
            <Section title="FAQs">
              {faqs.map((f, idx) => {
                const open = openFaq === idx;
                return (
                  <TouchableOpacity
                    key={idx}
                    activeOpacity={0.8}
                    onPress={() => setOpenFaq(open ? null : idx)}
                    style={[styles.faqRow, { borderBottomColor: themeColors.border }]}
                  >
                    <View style={styles.faqHead}>
                      <Text style={[styles.faqQ, { color: themeColors.text }]}>{f.question}</Text>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={themeColors.textTertiary} />
                    </View>
                    {open && <Text style={[styles.faqA, { color: themeColors.textSecondary }]}>{f.answer}</Text>}
                  </TouchableOpacity>
                );
              })}
            </Section>
          )}

          {/* Similar activities — web parity (SimilarRail) */}
          {similar.length > 0 && (
            <Section title={trek ? 'More treks like this' : 'You might also like'}>
              {/* The home page's trek poster cards in its spotlight carousel, so a
                  trek's "more like this" looks like the Trek Together rail. It
                  bleeds past the section's side padding to centre on the screen. */}
              {trek ? (
                <View style={styles.similarBleed}>
                  <SimilarTrekRail items={similar} current={activity} />
                </View>
              ) : (
              <View style={styles.similarBleed}>
                <SpotlightCarousel
                  data={similar}
                  keyExtractor={(s, i) => String(s._id || i)}
                  itemWidth={SPOTLIGHT_W}
                  accent="#EA580C"
                  renderItem={(s, _i, width) => (
                    <TrekPosterCard
                      activity={s}
                      width={width}
                      onPress={() => router.push(`/activity/${s._id}` as any)}
                    />
                  )}
                />
              </View>
              )}
            </Section>
          )}
        </View>
      </Animated.ScrollView>

      {/* Sticky bottom bar: price, the picked date, one orange button */}
      <SafeAreaView edges={['bottom']} style={[styles.bottomBarSafe, { backgroundColor: themeColors.surfaceElevated, borderTopColor: themeColors.border }]}>
        <View style={styles.bottomBar}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.bottomPrice, { color: themeColors.text }]}>
              {formatCurrency(basePrice, priceCurrency)}
              <Text style={[styles.bottomPriceUnit, { color: themeColors.textTertiary }]}> / person</Text>
            </Text>
            {/* The picked departure sells the date; else when it runs, else "From". */}
            {pickedLine || runs ? (
              <Text style={styles.bottomRuns} numberOfLines={1}>{pickedLine || runs}</Text>
            ) : (
              <Text style={[styles.bottomPriceLabel, { color: themeColors.textTertiary }]}>Starting price</Text>
            )}
            {!affiliateDeepLink && <OneTravellerTotal activityId={String(activity._id)} iso={departureISO.current} base={basePrice} />}
            {!!picked && <PickedSeats activityId={String(activity._id)} iso={departureISO.current} />}
          </View>
          <TouchableOpacity
            onPress={handleBookNow}
            activeOpacity={0.85}
            style={[styles.bookBtn, { backgroundColor: bookColors(isDarkMode).bg }]}
            accessibilityRole="button"
          >
            <Text style={[styles.bookBtnText, { color: bookColors(isDarkMode).fg }]} numberOfLines={1}>
              {affiliateDeepLink
                ? partnerName
                  ? `Book on ${partnerName}`
                  : 'Book with partner'
                : 'Book now'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Fullscreen image modal */}
      <PhotoViewer
        visible={fullscreenVisible}
        images={images}
        initialIndex={fullscreenIndex}
        onClose={() => setFullscreenVisible(false)}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Animated header
  animatedHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: colors.background,
    paddingHorizontal: 60,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  animatedHeaderTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },

  // Back button
  backBtnContainer: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    zIndex: 20,
  },
  saveBtnContainer: {
    position: 'absolute',
    top: 0,
    right: spacing.lg,
    zIndex: 20,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Info section
  infoSection: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  title: {
    fontSize: fontSize['2xl'],
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  locationText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  ratingText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    color: '#B45309',
  },
  factsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  fact: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
  },
  factValue: { fontSize: 13.5, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 18 },
  factLabel: { fontSize: 11, textAlign: 'center' },
  bottomRuns: { fontSize: 12, fontFamily: fonts.semibold, color: '#B45309', marginTop: 1 },

  // Floating glass buttons over the photo
  glassBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassBtnDark: {
    backgroundColor: 'rgba(15,20,24,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },

  // Poster hero
  heroText: { position: 'absolute', left: 20, right: 20, bottom: SHEET_OVERLAP + 22, gap: 10 },
  heroTags: { flexDirection: 'row', gap: 6 },
  heroTag: { backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  heroTagText: { color: '#222222', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  posterName: {
    color: '#FFE135', fontFamily: fonts.display, fontSize: 48, lineHeight: 52, letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 3 },
  },
  // A touch smaller under the card row, so the hero stays short.
  posterNameCompact: { fontSize: 42, lineHeight: 46 },
  heroTitle: {
    color: '#fff', fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 33,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 },
  },
  heroPlace: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroPlaceText: { flex: 1, color: 'rgba(255,255,255,0.92)', fontSize: 15, fontFamily: fonts.medium },

  // Content sheet
  sheet: { marginTop: -SHEET_OVERLAP, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 20 },
  sheetHead: { paddingHorizontal: spacing.lg, gap: 14 },
  fullTitle: { fontSize: 14, lineHeight: 20, fontFamily: fonts.medium },
  operator: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  operatorAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  operatorInitials: { color: '#fff', fontSize: 15, fontWeight: '800' },
  operatorLabel: { fontSize: 12, lineHeight: 16 },
  operatorName: { fontSize: 15, lineHeight: 21, fontFamily: fonts.bold },
  newChip: { backgroundColor: 'rgba(46,196,182,0.16)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  newChipText: { fontSize: 12, fontFamily: fonts.semibold },

  // Departures
  block: { paddingTop: 32 },
  padX: { paddingHorizontal: spacing.lg },
  blockSub: { fontSize: 14, lineHeight: 20 },
  dateRow: { gap: 10, paddingHorizontal: spacing.lg, paddingTop: 14, paddingBottom: 2 },
  dateChip: { width: 76, paddingVertical: 12, borderRadius: 18, borderWidth: 1, alignItems: 'center', gap: 1 },
  dateDow: { fontSize: 12, fontFamily: fonts.semibold },
  dateDay: { fontSize: 24, lineHeight: 30, fontFamily: fonts.extrabold },
  dateMonth: { fontSize: 12, fontFamily: fonts.semibold },
  dateSeats: { fontSize: 10.5, fontFamily: fonts.bold, marginTop: 2 },
  bottomSeats: { fontSize: 11.5, fontFamily: fonts.bold, color: '#DC2626', marginTop: 1 },
  bottomTotal: { fontSize: 11.5, color: '#6B7280', marginTop: 1 },

  // Highlights as tiles
  hlGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  hlTile: { width: (SCREEN_WIDTH - spacing.lg * 2 - 10) / 2, padding: 14, borderRadius: 18, backgroundColor: 'rgba(46,196,182,0.11)', gap: 8 },
  hlText: { fontSize: 14, lineHeight: 20, fontFamily: fonts.semibold },

  // Day by day
  itinerary: { marginTop: 32, paddingHorizontal: spacing.lg, paddingVertical: 28 },
  dayRow: { flexDirection: 'row', gap: 14 },
  dayRail: { width: 36, alignItems: 'center' },
  dayDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayDotText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  dayLine: { flex: 1, width: 2, minHeight: 18 },
  dayBody: { flex: 1, paddingBottom: 20 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2 },
  dayWhen: { fontSize: 12, lineHeight: 16, fontFamily: fonts.semibold },
  dayTitle: { fontSize: 16, lineHeight: 22, fontFamily: fonts.bold },
  dayText: { fontSize: 14, lineHeight: 21, marginTop: 8 },
  dayTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  dayTag: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  dayTagText: { fontSize: 12, fontFamily: fonts.medium },

  // Price tabs
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, borderWidth: 1 },
  tab: { flex: 1, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 13, fontFamily: fonts.semibold },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  listMark: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  listText: { flex: 1, fontSize: 15, lineHeight: 22 },

  // Boarding points
  boardCard: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  boardRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  boardTime: { width: 72, paddingVertical: 6, borderRadius: 12, alignItems: 'center' },
  boardTimeText: { fontSize: 13, fontFamily: fonts.bold },
  boardName: { fontSize: 15, lineHeight: 21, fontFamily: fonts.semibold },
  boardNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 10 },
  boardNoteText: { flex: 1, fontSize: 13, lineHeight: 19 },
  boardAddr: { fontSize: 12, lineHeight: 16, marginTop: 1 },

  // Cancellation
  policyCard: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1 },

  // The one Book button, in the app's Book colour (lib/bookButton)
  bookBtn: {
    height: 52, paddingHorizontal: 26, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center', maxWidth: '55%',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3,
  },
  bookBtnText: { color: '#fff', fontSize: 16, fontFamily: fonts.semibold },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // gap (not per-badge marginLeft) so a wrapped second row gets the same
    // vertical spacing and starts flush left.
    columnGap: spacing.sm,
    rowGap: spacing.sm,
    marginBottom: spacing.md,
  },
  partnerNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
  },
  partnerNoticeText: {
    flex: 1,
    fontSize: fontSize.sm,
    lineHeight: 18,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  priceLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  priceValue: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },
  priceUnit: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },

  // Description
  descText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  readMore: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.primary[500],
    marginTop: spacing.sm,
  },

  // Highlights
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  highlightText: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  notIncludedLabel: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
    letterSpacing: 0.5,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
  },
  mapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.primary[50],
  },
  mapsBtnText: { color: colors.primary[600], fontSize: fontSize.sm, fontWeight: fontWeight.bold },
  faqRow: { paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  faqHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  faqQ: { flex: 1, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  faqA: { fontSize: fontSize.sm, lineHeight: 20, marginTop: spacing.sm },
  similarBleed: { marginHorizontal: -spacing.lg, paddingTop: spacing.sm },

  // Reviews
  avgRatingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
    backgroundColor: colors.primary[50],
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
  },
  avgRatingNumber: {
    fontSize: fontSize['4xl'],
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },
  avgRatingSubtext: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyReviews: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },

  // Cancellation
  cancellationContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  cancellationDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
    marginRight: spacing.md,
  },
  cancellationLabel: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
    marginBottom: 2,
  },
  cancellationDesc: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },

  // Sticky bottom bar
  bottomBarSafe: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadow.lg,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    gap: 12,
  },
  bottomPriceLabel: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
  },
  bottomPrice: {
    fontSize: 22,
    fontFamily: fonts.extrabold,
    color: colors.text,
  },
  bottomPriceUnit: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
  },
});

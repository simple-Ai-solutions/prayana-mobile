import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePartySize, gstNote, gstRate } from '../../lib/packageTrip';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Pressable,
  Share,
  Linking,
} from 'react-native';
import { ENV } from '../../config/env';
import { trackRecentPackage } from '../../lib/recentlyViewedPackages';
import Toast from 'react-native-toast-message';
import { Image } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Button,
  colors,
  spacing,
  fontSize,
  fontWeight,
  useTheme,
} from '@prayana/shared-ui';
import { holidayPackagesAPI, destinationAPI, makeAPICall } from '@prayana/shared-services';
import { useRequireAuth } from '../../lib/useRequireAuth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StayPicker, optionLabel } from '../../components/packages/StayPicker';
import { GroupPrices } from '../../components/packages/GroupPrices';
import { useGroupRates, useRatesAt } from '../../lib/groupRates';
import { isBlockedPhoto } from '../../data/photoBlocklist';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { packageFaq } from '../../lib/packageFaq';
import { DarshanaStrip, TransferRow, DayNote, ReviewsCard } from '../../components/packages/DetailExtras';
import { QuoteSheet, useRouteLegs } from '../../components/packages/DetailActions';
import { RouteMap, type RouteStop } from '../../components/packages/RouteMap';
import { DestinationVideos } from '../../components/destination/DestinationVideos';
import {
  upcomingDepartures, OperatorCard, MoreSheet, TripShareCard, DetailSkeleton,
} from '../../components/packages/DetailPlus';
import { pkgPrice, pkgImage } from '../../components/packages/HolidayCards';
import { useIsPackageSaved, togglePackageSaved } from '../../lib/savedPackages';
import { TripGallery, type TripGalleryItem } from '../../components/packages/TripGallery';
import { PhotoViewer } from '../../components/ui/PhotoViewer';
import { HotelSheet, type HotelInfo } from '../../components/packages/HotelSheet';
import { DayCustomise, RequestsSummary } from '../../components/packages/Customise';
import { useTripRequests, customisationPayload } from '../../lib/tripRequests';
import { toggleCompare, useComparePicks } from '../../lib/comparePackages';
import { track } from '../../lib/analytics';
import { type PackageAddOn } from '../../lib/addOnPricing';

// Packages use the theme's blue accent rather than the app-wide orange, so the
// holiday-package flow reads as its own product. Aliased once here: every
// `packageColors.primary[n]` below resolves to accent[n] via this object, which keeps
// the shade ramp (50..900) and the rest of the palette untouched.
// One accent across the app: packages used to be themed blue.
const packageColors = colors;

const { width: SCREEN_W } = Dimensions.get('window');

type ItineraryDay = {
  day?: number;
  dayNumber?: number;
  title?: string;
  description?: string;
  // Server shapes vary: activities are objects ({title,...}); meals is an object
  // ({ breakfast:{included}, lunch:{included}, dinner:{included} }) OR a string[].
  meals?: any;
  activities?: (
    | string
    | {
        name?: string;
        activity?: string;
        title?: string;
        description?: string;
        // Per-activity notes the PWA shows under each activity (ActivityCard).
        whyIncluded?: string;
        goodToKnow?: string;
        imageUrl?: string;
      }
  )[];
  imageUrl?: string;
  accommodation?: { hotelName?: string; hotelCategory?: string; roomType?: string; imageUrl?: string };
};

// A normalised activity for the itinerary list: a title, the two optional notes
// the web renders ("Why we include it" / "Good to know"), its photo, and the
// placeDetails needed to open the place-detail screen on tap.
type DayActivity = {
  title: string;
  whyIncluded?: string;
  goodToKnow?: string;
  imageUrl?: string;
  placeName?: string;
  city?: string;
  destinationSlug?: string;
};
const toActivity = (x: any): DayActivity => {
  const pd = (typeof x === 'object' ? x?.placeDetails : undefined) || {};
  return {
    title: itemLabel(x),
    whyIncluded: typeof x === 'object' ? x?.whyIncluded : undefined,
    goodToKnow: typeof x === 'object' ? x?.goodToKnow : undefined,
    imageUrl: typeof x === 'object' ? x?.imageUrl : undefined,
    placeName: pd.placeName || itemLabel(x) || undefined,
    city: pd.city || undefined,
    destinationSlug: pd.destinationSlug || undefined,
  };
};

type PkgHotel = { name: string; city?: string; imageUrl?: string; rating?: number; reviewCount?: number; address?: string };

// Coerce an activity entry (string or object) to a display string.
const itemLabel = (x: any): string =>
  typeof x === 'string' ? x : (x?.title || x?.name || x?.activity || x?.type || '');

// Meals may be a string[] or an object of {breakfast,lunch,dinner}.{included}.
function mealLabels(meals: any): string[] {
  if (Array.isArray(meals)) return meals.map(itemLabel).filter(Boolean);
  if (meals && typeof meals === 'object') {
    return ['breakfast', 'lunch', 'dinner']
      .filter((m) => meals[m]?.included)
      .map((m) => m.charAt(0).toUpperCase() + m.slice(1));
  }
  return [];
}

type PkgVariant = {
  _id?: string;
  name: string;
  displayName?: string;
  hotelCategory?: string;
  roomType?: string;
  mealPlan?: string;
  isDefault?: boolean;
  pricing?: { basePrice?: number; isOnRequest?: boolean; display?: { amount?: number } };
  // The real source of "Where you'll stay" — one entry per property per night.
  hotels?: PkgHotel[];
  description?: string;
  highlights?: string[];
  inclusions?: string[];
  exclusions?: string[];
  transportType?: string;
  minGroupSize?: number;
  maxGroupSize?: number;
};

// Festival date chips — "FEB" over "13".
const fmtFestMonth = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase() : '';
const fmtFestDay = (iso?: string) => (iso ? String(new Date(iso).getDate()) : '');

const WA_NUMBER = (ENV.enquiryWhatsapp || '919449753920').replace(/\D/g, '');

// Group a variant's hotels by city, keeping the first hotel's image for the row
// and joining every hotel name in that city — exactly what the web's
// VariantComparisonTable renders (one 28px thumb per city, max 3 cities).
function hotelsByCity(hotels?: PkgHotel[]) {
  const groups = new Map<string, PkgHotel[]>();
  for (const h of hotels || []) {
    const city = h.city || 'Stay';
    if (!groups.has(city)) groups.set(city, []);
    groups.get(city)!.push(h);
  }
  return Array.from(groups.entries()).slice(0, 3);
}

const HOTEL_LABEL: Record<string, string> = {
  budget: '3-Star', standard: '3-Star Deluxe', premium: '4-Star', luxury: '4/5-Star',
};
const MEAL_LABEL: Record<string, string> = {
  EP: 'Room only', CP: 'Breakfast', MAP: 'Breakfast + Dinner', AP: 'All meals',
};
const variantPrice = (v: PkgVariant) => v.pricing?.display?.amount ?? v.pricing?.basePrice ?? 0;

type HolidayPackage = {
  _id: string;
  slug?: string;
  title: string;
  shortDescription?: string;
  description?: string;
  destination?: { city?: string; state?: string; country?: string };
  duration?: { days: number; nights: number };
  pricing?: {
    startingFrom: number;
    currency?: string;
    mrp?: number;
    perPerson?: boolean;
  };
  category?: string | string[];
  variants?: PkgVariant[];
  rating?: { average?: number; count?: number };
  tripGallery?: TripGalleryItem[];
  images?: { url: string; alt?: string; isPrimary?: boolean; caption?: string }[];
  inclusions?: string[];
  exclusions?: string[];
  addOns?: PackageAddOn[];
  itinerary?: ItineraryDay[];
  highlights?: string[];
  isFeatured?: boolean;
  hotels?: PkgHotel[];
  cancellationPolicy?: {
    description?: string;
    type?: string;
    rules?: { daysBeforeTravel: number; refundPercent: number }[];
  };
  stats?: { viewCount?: number; totalBookings?: number };
  availability?: { advanceBookingDays?: number; availableFrom?: string; blockedDates?: string[] };
  festivalDates?: { name?: string; place?: string; startDate?: string; endDate?: string; note?: string | null }[];
  difficulty?: string;
  packageType?: string;
  primaryDestination?: string;
  destinations?: {
    name?: string; city?: string; country?: string;
    nightsHere?: number; coordinates?: { lat?: number; lng?: number };
  }[];
  // Cost-to-reach from the user's origin city, computed server-side.
  reachability?: {
    origin?: { code?: string; city?: string };
    gateway?: string;
    direct?: boolean;
    via?: string | null;
    flightEstimate?: number;
    landPrice?: number;
    allInFrom?: number;
    estimated?: boolean;
  };
};

export default function PackageDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // canGoBack() can report true while GO_BACK goes unhandled ("The action
  // 'GO_BACK' was not handled by any navigator"): it reflects the root
  // navigator rather than the stack that would service the pop, so a
  // deep-linked screen claims history it does not have. useNavigation() returns
  // the navigator that OWNS this screen, so its canGoBack() answers the only
  // question that matters: will this stack service the pop? Root-level checks
  // (router.canGoBack, useRootNavigationState) describe a different stack and
  // still let an unhandled GO_BACK through.
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  // Opened from Divya Darshana: show its strip, with the way back to the yatras
  // and the Yatra Expert line, as the web's DarshanaThemeBanner does.
  const fromDarshana = from === 'darshana';
  const navigation = useNavigation();
  const goBackToPackages = useCallback(() => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
      return;
    }
    // Nothing to go back to (opened from a link): back to where it came from.
    router.replace(fromDarshana ? '/divya-darshana' : '/packages');
  }, [navigation, router, fromDarshana]);
  const requireAuth = useRequireAuth();
  const { themeColors, isDarkMode } = useTheme();
  // Same page ground as the monuments pages: warm off-white with white cards.
  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const [stripH, setStripH] = useState(0);
  const [pkg, setPkg] = useState<HolidayPackage | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  // Full-screen photos (hero carousel or a hotel photo) and the hotel sheet.
  const [viewer, setViewer] = useState<{ images: string[]; index: number } | null>(null);
  const [hotelOpen, setHotelOpen] = useState<HotelInfo | null>(null);
  // Backfilled gallery for packages with an empty images[] — fetched from the
  // itinerary's place names via /destinations/place-images, exactly like the
  // web PackageImageGrid. Only used when the package ships no images.
  const [backfillImages, setBackfillImages] = useState<string[]>([]);
  const [similar, setSimilar] = useState<any[]>([]);
  // Travellers and departure chosen here carry into checkout.
  // The group size picked on the holidays list (1 until changed); checkout
  // opens with it and can still change it.
  const adults = usePartySize((st) => st.size);
  const setAdults = usePartySize((st) => st.setSize);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const comparePicks = useComparePicks();
  useEffect(() => { if (pkg?._id) track('package_view', { packageId: pkg._id }); }, [pkg?._id]);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  // Collapsible itinerary days — first day open, rest collapsed. Keyed by index.
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({ 0: true });
  const toggleDay = (i: number) => setOpenDays((s) => ({ ...s, [i]: !s[i] }));

  // Open the place-detail screen for a tapped itinerary place. Mirrors the web
  // ActivityCard link — but the mobile screen resolves by NAME + location, so
  // pass the human place name and its city.
  const openPlace = (a: DayActivity) => {
    if (!a.placeName) return;
    router.push({
      pathname: '/destination/[location]/[place]',
      params: { location: a.city || a.placeName, place: a.placeName },
    } as any);
  };
  const [variantName, setVariantName] = useState<string | null>(null);
  // Names repeat on some packages (two "Standard" options shown as Standard
  // and Deluxe), so the chosen option is tracked by its unique _id.
  const [variantId, setVariantId] = useState<string | null>(null);
  const pickStay = useCallback((v: PkgVariant) => {
    setVariantName(v.name);
    setVariantId(v._id || null);
    if (pkg?._id && v._id) AsyncStorage.setItem(`pkg_last_option_v1_${pkg._id}`, v._id).catch(() => {});
    track('package_option_pick', { packageId: pkg?._id, option: v.name });
  }, [pkg?._id]);
  const pickVariantByName = useCallback((n: string) => { setVariantName(n); setVariantId(null); }, []);
  const [live, setLive] = useState<any>(null); // calculate-price result
  // "Per person" or "For 2" in Choose your stay; the booking bar follows it.
  const [forParty, setForParty] = useState(false);
  // Meals and activities added in Day by day, priced by the server quote.
  const tripReq = useTripRequests();
  const customKey = JSON.stringify(
    pkg?._id && tripReq.packageId === pkg._id ? customisationPayload(tripReq) ?? null : null,
  );
  const [pricing, setPricing] = useState(false);

  const fetchPackage = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await holidayPackagesAPI.getById(id);
      const p = res?.data || res?.package || null;
      setPkg(p);
      if (p?._id) {
        const img = p.images?.[0];
        trackRecentPackage({
          id: p._id, title: p.title,
          image: normalizeImageUrl(typeof img === 'string' ? img : img?.url) || undefined,
          price: pkgPrice(p).price || undefined,
          nights: Number(p.duration?.nights) || undefined,
        });
      }
      // Default to the "Most Popular" (isDefault) variant, else the first.
      const vs: PkgVariant[] = p?.variants || [];
      let def = vs.find((v) => v.isDefault) || vs[0];
      // Back on a trip they looked at before: keep the option they last picked.
      const lastId = p?._id ? await AsyncStorage.getItem(`pkg_last_option_v1_${p._id}`).catch(() => null) : null;
      const last = lastId ? vs.find((v) => v._id === lastId) : undefined;
      if (last) def = last;
      if (def) { setVariantName(def.name); setVariantId(def._id || null); }
    } catch (err: any) {
      console.warn('[PackageDetail] fetch failed:', err?.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchPackage();
  }, [fetchPackage]);

  // The review cards themselves; the average and count come with the package.
  const [reviews, setReviews] = useState<any[]>([]);
  useEffect(() => {
    if (!pkg?._id || !((pkg.rating?.count ?? 0) > 0)) return undefined;
    let alive = true;
    makeAPICall(`/packages/${pkg._id}/reviews?limit=20`)
      .then((r: any) => alive && setReviews(Array.isArray(r?.data) ? r.data : []))
      .catch(() => {});
    return () => { alive = false; };
  }, [pkg?._id, pkg?.rating?.count]);

  const faq = useMemo(() => packageFaq(pkg), [pkg]);
  // Requested trip changes belong to this package; opening another clears them.
  const startRequests = useTripRequests((st) => st.start);
  useEffect(() => { if (pkg?._id) startRequests(pkg._id); }, [pkg?._id, startRequests]);
  const [quoteOpen, setQuoteOpen] = useState(false);
  // Paused while a finger is on the route map, so dragging the map moves the
  // map and not the page.
  const [pageScroll, setPageScroll] = useState(true);
  // Reading in another language swaps in the translated text; the original is
  // kept so "English" puts it back. Vendor, prices and ratings stay as loaded.
  const originalPkg = useRef<HolidayPackage | null>(null);
  const applyTranslation = useCallback((data: any | null) => {
    if (!data) {
      if (originalPkg.current) setPkg(originalPkg.current);
      return;
    }
    setPkg((prev) => {
      if (!prev) return prev;
      if (!originalPkg.current) originalPkg.current = prev;
      const base = originalPkg.current;
      return {
        ...base,
        ...data,
        primaryBusiness: (base as any).primaryBusiness,
        rating: base.rating,
        stats: (base as any).stats,
      } as HolidayPackage;
    });
  }, []);
  // Save to wishlist — the same store as the heart on the package cards.
  const saved = useIsPackageSaved(pkg?._id);
  const toggleSaved = useCallback(() => {
    if (!pkg?._id) return;
    const now = togglePackageSaved(pkg._id);
    Toast.show({ type: 'success', text1: now ? 'Saved to wishlist' : 'Removed from wishlist' });
  }, [pkg?._id]);
  const sharePackage = useCallback(() => {
    if (!pkg) return;
    const path = fromDarshana ? 'divya-darshana' : 'packages';
    const url = `https://prayanaai.com/${path}/${pkg.slug || pkg._id}`;
    Share.share({ message: `${pkg.title}\n${url}`, url }).catch(() => {});
  }, [pkg, fromDarshana]);

  // Live server price for the chosen variant (2 adults, undated quote).
  useEffect(() => {
    if (!pkg || !variantName) return;
    let alive = true;
    setPricing(true);
    (async () => {
      try {
        const res: any = await holidayPackagesAPI.calculatePrice({
          packageId: pkg._id, variantName, variantId: variantId || undefined, adults, children: 0, infants: 0,
          travelDate: pickedDate || undefined,
          customizations: JSON.parse(customKey) || undefined,
        });
        if (alive) setLive(res?.data || null);
      } catch {
        if (alive) setLive(null);
      } finally {
        if (alive) setPricing(false);
      }
    })();
    return () => { alive = false; };
  }, [pkg, variantName, variantId, adults, pickedDate, customKey]);

  // "You may also like" — packages sharing this one's primary destination.
  useEffect(() => {
    if (!pkg) return;
    const q = pkg.destination?.country || pkg.destination?.city || pkg.destinations?.[0]?.country;
    if (!q) return;
    let alive = true;
    holidayPackagesAPI
      .search({ q, limit: 6 })
      .then((res: any) => {
        if (!alive) return;
        const list = (res?.data || res?.packages || []).filter((s: any) => s._id !== pkg._id);
        setSimilar(list.slice(0, 5));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [pkg]);

  // Backfill the gallery when the package has no stored images — mirror the web
  // PackageImageGrid: derive place names from the itinerary (activity title +
  // destination, day destination, hotel name), fetch the first ~8 via
  // /destinations/place-images (S3 → Google Places), dedupe.
  useEffect(() => {
    if (!pkg) return;
    const hasStored = (pkg.images || []).some((i) => i?.url);
    if (hasStored) return;

    const destName =
      pkg.destination?.city || pkg.destination?.state || pkg.destination?.country || '';
    const names: string[] = [];
    for (const d of pkg.itinerary || []) {
      for (const a of d.activities || []) {
        const t = typeof a === 'string' ? a : a?.title || a?.name;
        if (t) names.push(destName ? `${t} ${destName}` : String(t));
      }
      if ((d as any).destination) names.push(`${(d as any).destination} scenic view`);
      const hotel = d.accommodation?.hotelName;
      if (hotel && hotel !== 'Overnight Bus') names.push(hotel);
    }
    const wanted = Array.from(new Set(names)).slice(0, 8);
    if (!wanted.length || !destName) return;

    let alive = true;
    (async () => {
      const urls: string[] = [];
      // Batches of 4 with a short gap, like the web enrichment.
      for (let i = 0; i < wanted.length && alive; i += 4) {
        const batch = wanted.slice(i, i + 4);
        await Promise.allSettled(
          batch.map((placeName) =>
            destinationAPI.getPlaceImages(placeName, destName, 1).then((res: any) => {
              const first = (res?.data || res?.images || [])[0];
              const url = first?.url || first?.imageUrl || (typeof first === 'string' ? first : null);
              if (url) urls.push(normalizeImageUrl(url));
            }).catch(() => {}),
          ),
        );
        if (alive && urls.length) setBackfillImages(Array.from(new Set(urls)));
        if (i + 4 < wanted.length) await new Promise((r) => setTimeout(r, 200));
      }
    })();
    return () => { alive = false; };
  }, [pkg]);

  // The compact top bar shows once the big photo has scrolled away.
  const scrollRef = useRef<ScrollView>(null);
  const heroH = useRef(260);
  const knowY = useRef(0);
  const [showBar, setShowBar] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [knowOpen, setKnowOpen] = useState<string | null>(null);
  const routeLegs = useRouteLegs(knowOpen === 'map' ? pkg?._id : undefined, (pkg?.destinations || []).length);
  const onMainScroll = useCallback((e: any) => {
    const on = e.nativeEvent.contentOffset.y > heroH.current - 64;
    setShowBar((prev) => (prev === on ? prev : on));
  }, []);

  // Trips priced by group size: the per-person price for this party, read
  // off the same quote checkout charges (website: resolvePrice).
  const chosenVariant = (pkg?.variants || []).find((v) => (variantId ? v._id === variantId : v.name === variantName)) || null;
  const groupRates = useGroupRates(pkg?.pricing?.perPerson === false ? undefined : pkg?._id, chosenVariant, pickedDate);
  const rateAt = useRatesAt(pkg?._id, pkg?.variants || [], pickedDate, adults, groupRates.slabbed);

  // The big photo turns to the next one every few seconds and loops through
  // all of them. A swipe holds it for a while; full screen stops it.
  const heroRef = useRef<ScrollView>(null);
  const heroCount = useRef(0);
  const heroIdx = useRef(0);
  const heroHeldUntil = useRef(0);
  useEffect(() => {
    if (viewer) return;
    const t = setInterval(() => {
      const n = heroCount.current;
      if (n < 2 || Date.now() < heroHeldUntil.current) return;
      const next = (heroIdx.current + 1) % n;
      heroIdx.current = next;
      heroRef.current?.scrollTo({ x: next * SCREEN_W, animated: true });
      setActiveImageIdx(next);
    }, 4000);
    return () => clearInterval(t);
  }, [viewer]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: pageBg }]} edges={['top']}>
        <DetailSkeleton />
      </SafeAreaView>
    );
  }

  if (!pkg) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: pageBg }]} edges={['top']}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text style={[styles.errorTitle, { color: themeColors.text }]}>Package not found</Text>
          <Button title="Browse packages" onPress={() => router.replace('/packages')} variant="primary" size="md" />
        </View>
      </SafeAreaView>
    );
  }

  // category can be a String[] (server model) or a plain string — never call
  // .toUpperCase() on it directly or the whole screen crashes to a blank page.
  // Keep only images that actually carry a url, primary first — an entry with
  // no url renders as a blank gradient slide otherwise. If none qualify, show a
  // single gradient placeholder slide.
  const withUrl = (pkg.images || [])
    .filter((i) => i?.url && !isBlockedPhoto(i.url, pkg._id))
    .map((i) => ({ ...i, url: normalizeImageUrl(i.url) }));
  const orderedImages = [
    ...withUrl.filter((i) => i.isPrimary),
    ...withUrl.filter((i) => !i.isPrimary),
  ];
  // Prefer stored images; else the itinerary-derived backfill; else a single
  // gradient placeholder slide.
  const images = orderedImages.length
    ? orderedImages
    : backfillImages.length
      ? backfillImages.map((url) => ({ url }))
      : [{ url: '' }];
  const dest = [pkg.destination?.city, pkg.destination?.state, pkg.destination?.country]
    .filter(Boolean)
    .join(', ');
  const days = pkg.duration?.days || 0;
  const nights = pkg.duration?.nights || Math.max(0, days - 1);
  const price = pkg.pricing?.startingFrom || 0;
  const selectedVariant = (pkg.variants || []).find((v) => (variantId ? v._id === variantId : v.name === variantName)) || null;
  // Hotel sheet: fill the nights and room from the itinerary days that name
  // this hotel, so the sheet says "2 nights · Day 1, 2" from real data.
  const openHotel = (h: PkgHotel, category?: string) => {
    const key = h.name.trim().toLowerCase();
    const stays = (pkg.itinerary || []).filter((d) => d.accommodation?.hotelName?.trim().toLowerCase() === key);
    const days = stays.map((d, i) => d.day ?? d.dayNumber ?? i + 1);
    const acc = stays[0]?.accommodation;
    const cat = category || acc?.hotelCategory;
    setHotelOpen({
      ...h,
      imageUrl: h.imageUrl ? normalizeImageUrl(h.imageUrl) : acc?.imageUrl ? normalizeImageUrl(acc.imageUrl) : undefined,
      category: cat ? HOTEL_LABEL[cat] || cat : undefined,
      roomType: acc?.roomType,
      days,
    });
  };
  // Hotels live on the VARIANT (variants[].hotels), not at the package root —
  // reading pkg.hotels meant "Where you'll stay" never rendered. Prefer the
  // chosen variant's list, fall back to the first variant that has one, then
  // the (rare) package-level array. Dedupe by name+city: the same property
  // repeats across nights.
  const reach = pkg.reachability;
  // Cheapest / dearest across bookable variants — drives the "Best value" badge,
  // the "+₹N" delta and the price-spread bar, like the web comparison table.
  const bookablePrices = (pkg.variants || [])
    .filter((v) => !v.pricing?.isOnRequest)
    .map((v) => variantPrice(v))
    .filter((n) => n > 0);
  const cheapestPrice = bookablePrices.length ? Math.min(...bookablePrices) : 0;

  // Show the chosen variant's per-person price (else the "from" price).
  const ctaPrice = selectedVariant && !selectedVariant.pricing?.isOnRequest
    ? (groupRates.rateFor(adults) || variantPrice(selectedVariant) || price)
    : price;
  const mrp = pkg.pricing?.mrp;
  const off = mrp && mrp > ctaPrice ? Math.round(((mrp - ctaPrice) / mrp) * 100) : 0;

  // ---- Values for the page layout ----
  const photoUrls = images.map((i) => i.url).filter(Boolean) as string[];
  heroCount.current = images.length;
  const openPhotos = (index: number) => {
    if (photoUrls.length) setViewer({ images: photoUrls, index: Math.min(index, photoUrls.length - 1) });
  };
  // Up to four more photos under the big one; the last shows "+N" for the rest.
  const thumbs = photoUrls.slice(1, 5);
  const morePhotos = Math.max(0, photoUrls.length - 5);

  // Category chips. "Holiday Package" is on every trip, so it says nothing.
  const tags = (Array.isArray(pkg.category) ? pkg.category : pkg.category ? [pkg.category] : [])
    .filter((c) => c && !/^holiday package$/i.test(c))
    .slice(0, 2);

  // "1N Thimphu · 1N Punakha · 2N Paro · from Bagdogra"
  const routeLine = (() => {
    const ds = [...(pkg.destinations || [])]
      .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
      .filter((d) => d.city || d.name);
    // Night counts only when they add up to the trip's nights; some operators
    // leave every stop at 1N, which would contradict the 6N chip above.
    const sum = ds.reduce((n, d) => n + (d.nightsHere ?? 0), 0);
    const exact = sum > 0 && sum === nights;
    const stops = ds
      .filter((d) => !exact || (d.nightsHere ?? 0) > 0)
      .map((d) => (exact ? `${d.nightsHere}N ${d.city || d.name}` : (d.city || d.name)!))
      .filter((c, i, arr) => arr.indexOf(c) === i);
    const start = (pkg as any).startPoint as string | undefined;
    const parts = stops.length ? stops : dest ? [dest] : [];
    if (start && !parts.some((p) => p.toLowerCase().endsWith(start.toLowerCase()))) parts.push(`from ${start}`);
    return parts.join(' · ');
  })();
  const about = (pkg.shortDescription || pkg.description || '').trim();

  // The icon row, read off the package's own inclusions list.
  const included = (() => {
    const inc = (pkg.inclusions || []).join(' \n ');
    const out: { icon: string; label: string }[] = [];
    const hasHotels = /hotel|accommodation|\bstay|resort|room|houseboat|camp|homestay/i.test(inc) ||
      (pkg.variants || []).some((v) => (v.hotels || []).length > 0 || v.hotelCategory);
    if (hasHotels) out.push({ icon: 'bed-outline', label: 'Hotels' });
    const b = /breakfast/i.test(inc); const l = /lunch/i.test(inc); const dn = /dinner/i.test(inc);
    if (b && l && dn) out.push({ icon: 'restaurant-outline', label: 'All meals' });
    else if (b && dn) out.push({ icon: 'restaurant-outline', label: 'Breakfast & dinner' });
    else if (b) out.push({ icon: 'restaurant-outline', label: 'Breakfast' });
    else if (/meal/i.test(inc)) out.push({ icon: 'restaurant-outline', label: 'Meals' });
    if (/flight|airfare|air fare/i.test(inc)) out.push({ icon: 'airplane-outline', label: 'Flights' });
    if (/transfer|transport|\bcab\b|\bcar\b|vehicle|coach|\bbus\b|pick-?up|drive/i.test(inc)) out.push({ icon: 'car-outline', label: 'Transfers' });
    if (/guide|escort|tour manager/i.test(inc)) out.push({ icon: 'person-outline', label: 'Guide' });
    if (/sightseeing/i.test(inc)) out.push({ icon: 'camera-outline', label: 'Sightseeing' });
    if (/permit|\bsdf\b|visa|entry fee|entrance|development fee/i.test(inc)) out.push({ icon: 'document-text-outline', label: 'Permits & fees' });
    if (/activit|cruise|safari|trek|rafting|show|ride/i.test(inc)) out.push({ icon: 'compass-outline', label: 'Activities' });
    return out.slice(0, 5);
  })();

  // The chosen option (or the only one) drives the hotel list.
  const stayVariant = selectedVariant || (pkg.variants || [])[0] || null;
  const stayHotels = hotelsByCity(stayVariant?.hotels);
  const stayMeals = stayVariant?.mealPlan ? MEAL_LABEL[stayVariant.mealPlan] || stayVariant.mealPlan : '';

  // Bookable departures (fixed-date trips), and helpers for the picked one.
  const deps = upcomingDepartures(pkg);
  const shortDate = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  // Every trip is bookable: a group trip without open dates books any day.
  const noDates = false;

  // The trip's stops in order, for the route map row.
  const mapStops: RouteStop[] = [...(pkg.destinations || [])]
    .filter((d: any) => d.coordinates?.lat != null && d.coordinates?.lng != null)
    .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
    .map((d: any) => ({
      name: d.name || d.city || 'Stop', city: d.city, nights: d.nightsHere,
      lat: Number(d.coordinates.lat), lng: Number(d.coordinates.lng),
    }));
  const routeCities = mapStops.map((m) => m.city || m.name).filter((c, i, arr) => c && arr.indexOf(c) === i);
  // Videos are about where the trip goes. primaryDestination is sometimes the
  // departure city ("…from Delhi"), so drop day one's starting point, as the
  // web's package page does.
  const videoPlace = (() => {
    const cities = ((pkg.destinations || []) as any[])
      .map((d) => d.city || d.name).filter(Boolean)
      .filter((c: string, i: number, arr: string[]) => arr.findIndex((x) => x.toLowerCase() === c.toLowerCase()) === i);
    const firstLeg = String((pkg.itinerary?.[0] as any)?.destination || '');
    const parts = firstLeg.split(/→|->| to /i);
    const origin = parts.length > 1 ? parts[0].trim().toLowerCase() : null;
    const away = cities.filter((c: string) => cities.length < 2 || !origin || c.toLowerCase() !== origin);
    return (away[0] || cities[0] || pkg.primaryDestination || '') as string;
  })();
  const realTripPhotos = (pkg.tripGallery || []).filter((g: any) => (g?.url || g?.imageUrl) && !isBlockedPhoto(g.url || g.imageUrl, pkg._id));

  // Good to know rows. Each one only when the package has the data.
  const rules = [...(pkg.cancellationPolicy?.rules || [])].sort((x, y) => y.daysBeforeTravel - x.daysBeforeTravel);
  const notes = [...(((pkg as any).goodToKnow || []) as any[])].sort((a, b) => (b.isImportant ? 1 : 0) - (a.isImportant ? 1 : 0));
  const startPoint = (pkg as any).startPoint as string | undefined;
  const endPoint = (pkg as any).endPoint as string | undefined;
  const know: { id: string; icon: string; title: string; sub?: string; body: React.ReactNode }[] = [];
  if ((pkg.inclusions || []).length || (pkg.exclusions || []).length) {
    const ni = (pkg.inclusions || []).length; const ne = (pkg.exclusions || []).length;
    know.push({
      id: 'included', icon: 'checkmark-circle-outline', title: "What's included",
      sub: [ni ? `${ni} included` : '', ne ? `${ne} not included` : ''].filter(Boolean).join(' · '),
      body: (
        <View style={{ gap: 8 }}>
          {(pkg.inclusions || []).map((t, i) => (
            <View key={`i${i}`} style={ns.knowLine}>
              <Ionicons name="checkmark" size={15} color="#059669" style={{ marginTop: 1 }} />
              <Text style={[ns.knowText, { color: themeColors.text }]}>{t}</Text>
            </View>
          ))}
          {ne ? <Text style={[ns.knowHead, { color: themeColors.textSecondary }]}>NOT INCLUDED</Text> : null}
          {(pkg.exclusions || []).map((t, i) => (
            <View key={`e${i}`} style={ns.knowLine}>
              <Ionicons name="close" size={15} color="#dc2626" style={{ marginTop: 1 }} />
              <Text style={[ns.knowText, { color: themeColors.textSecondary }]}>{t}</Text>
            </View>
          ))}
        </View>
      ),
    });
  }
  if (notes.length) {
    know.push({
      id: 'notes', icon: 'information-circle-outline', title: 'Before you book',
      sub: notes[0]?.title,
      body: (
        <View style={{ gap: 12 }}>
          {notes.map((g, i) => (
            <View key={g._id || i}>
              <Text style={[ns.knowText, { color: themeColors.text, fontWeight: fontWeight.bold }]}>
                {g.isImportant ? '● ' : ''}{g.title}
              </Text>
              {g.detail ? <Text style={[ns.knowText, { color: themeColors.textSecondary, marginTop: 2 }]}>{g.detail}</Text> : null}
            </View>
          ))}
        </View>
      ),
    });
  }
  if (rules.length || pkg.cancellationPolicy?.description) {
    const full = rules.find((r) => r.refundPercent >= 100 && r.daysBeforeTravel > 0);
    // With a date picked: the best refund someone booking TODAY still gets,
    // never a cut-off that has already passed.
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const cutoff = (r: { daysBeforeTravel: number }) =>
      new Date(new Date(`${pickedDate}T00:00:00`).getTime() - r.daysBeforeTravel * 86400000);
    const nowRule = pickedDate ? rules.find((r) => r.daysBeforeTravel > 0 && r.refundPercent > 0 && cutoff(r) >= today) : undefined;
    const pickedSub = !pickedDate ? null
      : nowRule
        ? nowRule.refundPercent >= 100
          ? `Free cancellation until ${shortDate(cutoff(nowRule))}`
          : `${nowRule.refundPercent}% refund if cancelled by ${shortDate(cutoff(nowRule))}`
        : 'No refund for this date once booked';
    know.push({
      id: 'cancel', icon: 'shield-checkmark-outline', title: 'Cancellation',
      sub: pickedSub
        || (full ? `Full refund up to ${full.daysBeforeTravel} days before` : pkg.cancellationPolicy?.description || undefined),
      body: (
        <View style={{ gap: 8 }}>
          {rules.map((r, i, arr) => {
            const prev = arr[i - 1]?.daysBeforeTravel;
            const band = i === 0
              ? `${r.daysBeforeTravel}+ days before travel`
              : r.daysBeforeTravel > 0
                ? `${r.daysBeforeTravel}–${prev - 1} days before travel`
                : `Under ${prev} days before travel`;
            const c = r.refundPercent >= 100 ? '#059669' : r.refundPercent > 0 ? '#d97706' : '#dc2626';
            const passed = !!pickedDate && r.daysBeforeTravel > 0 && cutoff(r) < today;
            const until = pickedDate && r.daysBeforeTravel > 0
              ? `${passed ? 'Passed · ' : 'Cancel by '}${shortDate(cutoff(r))}`
              : null;
            return (
              <View key={i} style={[styles.refundRow, passed && { opacity: 0.4 }]}>
                <View style={[styles.refundDot, { backgroundColor: c }]} />
                <Text style={[styles.refundText, { color: themeColors.textSecondary }]}>{until || band}</Text>
                <Text style={[styles.refundPct, { color: c }]}>{r.refundPercent}% refund</Text>
              </View>
            );
          })}
          {pkg.cancellationPolicy?.description ? (
            <Text style={[ns.knowText, { color: themeColors.textSecondary }]}>{pkg.cancellationPolicy.description}</Text>
          ) : null}
        </View>
      ),
    });
  }
  if ((reach && (reach.allInFrom || reach.flightEstimate)) || startPoint) {
    know.push({
      id: 'reach', icon: 'airplane-outline', title: 'Getting there',
      sub: reach?.origin?.city && reach?.gateway
        ? `${reach.origin.city} → ${reach.gateway}`
        : startPoint ? `Starts in ${startPoint}${endPoint && endPoint !== startPoint ? `, ends in ${endPoint}` : ''}` : undefined,
      body: (
        <View style={{ gap: 6 }}>
          {startPoint ? (
            <Text style={[ns.knowText, { color: themeColors.text }]}>
              The trip starts in {startPoint}{endPoint ? ` and ends in ${endPoint}` : ''}.
            </Text>
          ) : null}
          {reach?.flightEstimate ? (
            <View style={styles.refundRow}>
              <Text style={[styles.refundText, { color: themeColors.textSecondary }]}>
                Flights from {reach.origin?.city || 'your city'} (estimate)
              </Text>
              <Text style={[styles.refundPct, { color: themeColors.text }]}>₹{Number(reach.flightEstimate).toLocaleString('en-IN')}</Text>
            </View>
          ) : null}
          {reach?.allInFrom ? (
            <View style={styles.refundRow}>
              <Text style={[styles.refundText, { color: themeColors.textSecondary }]}>Trip + flights from</Text>
              <Text style={[styles.refundPct, { color: themeColors.text }]}>₹{Number(reach.allInFrom).toLocaleString('en-IN')}</Text>
            </View>
          ) : null}
          {reach?.flightEstimate || reach?.allInFrom ? (
            <Text style={[ns.knowText, { color: themeColors.textTertiary }]}>Flights are booked separately — this is an estimate.</Text>
          ) : null}
        </View>
      ),
    });
  }
  if (pkg.availability?.advanceBookingDays || (pkg.festivalDates || []).length > 0) {
    const fests = (pkg.festivalDates || []).slice(0, 5);
    know.push({
      id: 'when', icon: 'calendar-outline', title: 'When to go',
      sub: pkg.availability?.advanceBookingDays
        ? `Book at least ${pkg.availability.advanceBookingDays} days ahead`
        : `${fests.length} festival${fests.length === 1 ? '' : 's'} on this route`,
      body: (
        <View style={{ gap: 8 }}>
          {pkg.availability?.advanceBookingDays ? (
            <Text style={[ns.knowText, { color: themeColors.text }]}>
              Book at least {pkg.availability.advanceBookingDays} days ahead — hotels and permits are arranged in advance.
            </Text>
          ) : null}
          {fests.map((f, i) => (
            <View key={i} style={ns.knowLine}>
              <Text style={[ns.knowText, { color: themeColors.text, fontWeight: fontWeight.bold, width: 56 }]}>
                {fmtFestDay(f.startDate)} {fmtFestMonth(f.startDate)}
              </Text>
              <Text style={[ns.knowText, { color: themeColors.textSecondary, flex: 1 }]}>
                {f.name}{f.place ? ` · ${f.place}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ),
    });
  }
  if (faq.length) {
    know.push({
      id: 'faq', icon: 'help-circle-outline', title: 'Questions & answers',
      sub: faq[0]?.q,
      body: (
        <View style={{ gap: 12 }}>
          {faq.map((f) => (
            <View key={f.q}>
              <Text style={[ns.knowText, { color: themeColors.text, fontWeight: fontWeight.bold }]}>{f.q}</Text>
              <Text style={[ns.knowText, { color: themeColors.textSecondary, marginTop: 2 }]}>{f.a}</Text>
            </View>
          ))}
        </View>
      ),
    });
  }

  // The party's total from the same server quote checkout uses (taxes,
  // fees and the picked date included), so checkout holds no surprise.
  const partyTotal = (() => {
    const fin = Number(live?.display?.finalPrice ?? live?.finalPrice ?? 0);
    return fin > 0 && !selectedVariant?.pricing?.isOnRequest ? Math.round(fin) : 0;
  })();
  const taxLine = (() => {
    if (!partyTotal) return '';
    const who = pkg.pricing?.perPerson === false ? 'total' : `for ${adults}`;
    return `₹${partyTotal.toLocaleString('en-IN')} ${who} incl. taxes`;
  })();
  // Added meals/activities the server priced (before tax).
  // Meals can be for just some of the party, so extras are shown as one
  // amount next to the per-person price (not split per head).
  const extrasTotal = Math.round(Number(live?.customizationSurcharge) || 0);
  // The bar follows the Per person / For N switch and shows only that basis:
  // "For N" → the party's total incl. taxes (extras included);
  // "Per person" → the per-person price with each person's share of the extras.
  const barShowsTotal = partyTotal > 0 && pkg.pricing?.perPerson !== false && forParty && adults >= 2;

  // Tapping the "included" icons opens that row and brings it into view.
  const openKnow = (id: string) => {
    setKnowOpen(id);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, knowY.current - 70), animated: true });
    }, 60);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: pageBg }]} edges={['top']}>
      {fromDarshana ? (
        <View onLayout={(e) => setStripH(e.nativeEvent.layout.height)}>
          <DarshanaStrip topInset={0} onBack={goBackToPackages} />
        </View>
      ) : null}
      <ScrollView
        ref={scrollRef}
        scrollEnabled={pageScroll}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        onScroll={onMainScroll}
        scrollEventThrottle={32}
      >
        {/* Big photo: swipe for more, tap for full screen. Back, share and
            save sit on it and scroll away with it; the compact bar takes over. */}
        <View style={ns.hero} onLayout={(e) => { heroH.current = e.nativeEvent.layout.height; }}>
          <ScrollView
            ref={heroRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScrollBeginDrag={() => { heroHeldUntil.current = Date.now() + 8000; }}
            onMomentumScrollEnd={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
              heroIdx.current = i;
              setActiveImageIdx(i);
            }}
          >
            {images.map((img, idx) =>
              img.url ? (
                <Pressable
                  key={idx}
                  onPress={() => openPhotos(idx)}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Photo ${idx + 1} of ${images.length}, open full screen`}
                >
                  <Image source={{ uri: img.url }} style={ns.heroImg} contentFit="cover" transition={200} cachePolicy="memory-disk" />
                </Pressable>
              ) : (
                <LinearGradient key={idx} colors={[packageColors.primary[300], packageColors.primary[700]]} style={ns.heroImg} />
              ),
            )}
          </ScrollView>
          <View style={ns.heroTop} pointerEvents="box-none">
            {!fromDarshana ? (
              <Pressable
                onPress={goBackToPackages}
                style={({ pressed }) => [ns.roundBtn, pressed && { opacity: 0.7 }]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons name="chevron-back" size={21} color="#111827" />
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} pointerEvents="none" />
            <Pressable
              onPress={() => setMoreOpen(true)}
              style={({ pressed }) => [ns.roundBtn, pressed && { opacity: 0.7 }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Share and more options"
            >
              <Ionicons name="share-social-outline" size={19} color="#111827" />
            </Pressable>
            <Pressable
              onPress={toggleSaved}
              style={({ pressed }) => [ns.roundBtn, pressed && { opacity: 0.7 }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            >
              <Ionicons name={saved ? 'heart' : 'heart-outline'} size={20} color={saved ? '#f43f5e' : '#111827'} />
            </Pressable>
          </View>
          {photoUrls.length > 1 ? (
            <Pressable
              onPress={() => openPhotos(activeImageIdx)}
              style={[ns.photoPill, thumbs.length > 0 && { bottom: 42 }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`See all ${photoUrls.length} photos`}
            >
              <Text style={ns.photoPillText}>{activeImageIdx + 1} / {photoUrls.length} photos</Text>
            </Pressable>
          ) : null}
        </View>

        {/* More photos, overlapping the photo's bottom edge. */}
        {thumbs.length > 0 ? (
          <View style={ns.thumbRow}>
            {thumbs.map((t, i) => {
              const last = i === thumbs.length - 1 && morePhotos > 0;
              return (
                <Pressable
                  key={t}
                  onPress={() => openPhotos(i + 1)}
                  style={ns.thumb}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={last ? `See ${morePhotos} more photos` : `Photo ${i + 2}`}
                >
                  <Image source={{ uri: t }} style={ns.thumbImg} contentFit="cover" transition={200} cachePolicy="memory-disk" />
                  {last ? (
                    <View style={ns.thumbMore}>
                      <Text style={ns.thumbMoreText}>+{morePhotos}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Name, route and what the trip is. */}
        <View style={[ns.intro, thumbs.length === 0 && { paddingTop: 16 }]}>
          <View style={ns.tagRow}>
            {days > 0 ? (
              <View style={[ns.tag, { backgroundColor: themeColors.text, borderColor: themeColors.text }]}>
                <Text style={[ns.tagText, { color: themeColors.surface }]}>{nights}N · {days}D</Text>
              </View>
            ) : null}
            {tags.map((t) => (
              <View key={t} style={[ns.tag, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
                <Text style={[ns.tagText, { color: themeColors.text }]} numberOfLines={1}>{t}</Text>
              </View>
            ))}
          </View>
          <Text style={[ns.bigTitle, { color: themeColors.text }]}>{pkg.title}</Text>
          {routeLine ? (
            <Text style={[ns.routeLine, { color: themeColors.textSecondary }]}>{routeLine}</Text>
          ) : null}
          {(pkg.rating?.count ?? 0) > 0 && pkg.rating?.average ? (
            <View style={ns.ratingRow}>
              <Ionicons name="star" size={14} color="#d97706" />
              <Text style={[ns.ratingText, { color: themeColors.text }]}>{pkg.rating.average.toFixed(1)}</Text>
              <Text style={[ns.ratingCount, { color: themeColors.textSecondary }]}>
                ({pkg.rating.count} review{pkg.rating.count === 1 ? '' : 's'})
              </Text>
            </View>
          ) : null}
          {about ? (
            <Pressable onPress={about.length > 150 ? () => setAboutOpen((o) => !o) : undefined} disabled={about.length <= 150}>
              <Text style={[ns.aboutText, { color: themeColors.textSecondary }]} numberOfLines={aboutOpen ? undefined : 3}>
                {about}
              </Text>
              {about.length > 150 ? (
                <Text style={[ns.readMore, { color: themeColors.text }]}>{aboutOpen ? 'Show less' : 'Read more'}</Text>
              ) : null}
            </Pressable>
          ) : null}

          {/* What's included, at a glance. Tap for the full list. */}
          {included.length > 0 ? (
            <Pressable
              onPress={() => openKnow('included')}
              style={ns.incRow}
              accessibilityRole="button"
              accessibilityLabel={`Included: ${included.map((x) => x.label).join(', ')}. See the full list`}
            >
              {included.map((x) => (
                <View key={x.label} style={ns.incItem}>
                  <View style={[ns.incIcon, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
                    <Ionicons name={x.icon as any} size={21} color={themeColors.text} />
                  </View>
                  <Text style={[ns.incLabel, { color: themeColors.textSecondary }]} numberOfLines={2}>{x.label}</Text>
                </View>
              ))}
            </Pressable>
          ) : null}
        </View>

        {/* Dates are picked in checkout's first step, beside the traveller
            count. Here only say when there is no open departure at all. */}
        {noDates ? (
          <View style={[ns.listCard, ns.reqNote, { backgroundColor: themeColors.surface, borderColor: themeColors.border, marginTop: 22 }]}>
            <Ionicons name="calendar-outline" size={20} color={themeColors.text} />
            <View style={{ flex: 1 }}>
              <Text style={[ns.knowTitle, { color: themeColors.text }]}>Dates on request</Text>
              <Text style={[ns.knowSub, { color: themeColors.textSecondary }]}>No open departure right now — tell us when you&apos;d like to go and we&apos;ll confirm a date and price.</Text>
            </View>
          </View>
        ) : null}

        {/* Choose your stay — every option visible, compare sheet, per person / for 2. */}
        {(pkg.variants || []).length > 1 ? (
          <StayPicker
            packageId={pkg._id}
            packageTitle={pkg.title}
            variants={pkg.variants!}
            selected={selectedVariant}
            onPick={pickStay}
            adults={adults}
            date={pickedDate}
            forGroup={forParty}
            onForGroupChange={setForParty}
            rateOf={groupRates.slabbed ? rateAt : undefined}
            colors={themeColors}
            isDark={isDarkMode}
            whatsappNumber={WA_NUMBER}
          />
        ) : null}
        {groupRates.slabbed ? (
          <GroupPrices
            rows={groupRates.rows}
            adults={adults}
            gst={gstRate(selectedVariant)}
            onPick={(n) => { setAdults(n); track('package_group_size_pick', { packageId: pkg._id, size: n }); }}
            colors={themeColors}
            accent={packageColors.primary[600]}
          />
        ) : null}
                {stayHotels.length > 0 || stayMeals ? (
          <View>
            {(pkg.variants || []).length <= 1 ? (
              <Text style={[ns.h2, { color: themeColors.text }]}>Where you&apos;ll stay</Text>
            ) : null}
            <View style={[ns.listCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border, marginTop: (pkg.variants || []).length > 1 ? 10 : 0 }]}>
              {stayHotels.map(([city, hs], i) => (
                <Pressable
                  key={city}
                  onPress={() => openHotel(hs[0], stayVariant?.hotelCategory)}
                  style={({ pressed }) => [ns.hotelRow, i > 0 && { borderTopWidth: 1, borderTopColor: themeColors.border }, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Hotel in ${city}: ${hs[0].name}`}
                >
                  {hs[0].imageUrl ? (
                    <Image source={{ uri: normalizeImageUrl(hs[0].imageUrl) }} style={ns.hotelImg} contentFit="cover" transition={200} cachePolicy="memory-disk" />
                  ) : (
                    <View style={[ns.hotelImg, { backgroundColor: themeColors.background, alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="bed-outline" size={17} color={themeColors.textSecondary} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[ns.hotelCity, { color: themeColors.textSecondary }]}>{city}</Text>
                    <Text style={[ns.hotelName, { color: themeColors.text }]} numberOfLines={2}>
                      {hs.map((h) => h.name).join(' / ')}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={themeColors.textTertiary} />
                </Pressable>
              ))}
              {stayMeals ? (
                <View style={[ns.hotelRow, stayHotels.length > 0 && { borderTopWidth: 1, borderTopColor: themeColors.border }]}>
                  <View style={[ns.hotelImg, { backgroundColor: themeColors.background, alignItems: 'center', justifyContent: 'center' }]}>
                    <Ionicons name="restaurant-outline" size={17} color={themeColors.textSecondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[ns.hotelCity, { color: themeColors.textSecondary }]}>Meals</Text>
                    <Text style={[ns.hotelName, { color: themeColors.text }]}>{stayMeals}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Day by day — tap a day to open it. */}
        {pkg.itinerary && pkg.itinerary.length > 0 ? (
          <View>
            <Text style={[ns.h2, { color: themeColors.text }]}>
              Day by day{' '}
              <Text style={[ns.h2Sub, { color: themeColors.textSecondary }]}>{pkg.itinerary.length} days</Text>
            </Text>
            <View style={[ns.listCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {pkg.itinerary.map((d, di) => {
                const dayNo = d.dayNumber ?? d.day ?? di + 1;
                const acts = (d.activities || []).map(toActivity).filter((a) => a.title);
                const meals = mealLabels(d.meals);
                const open = !!openDays[di];
                const sub = acts.slice(0, 2).map((a) => a.title).join(' · ');
                const photo = [d.imageUrl, ...acts.map((a) => a.imageUrl)].find((u) => u && !isBlockedPhoto(u, pkg._id));
                return (
                  <View key={di} style={di > 0 ? { borderTopWidth: 1, borderTopColor: themeColors.border } : null}>
                    <Pressable
                      onPress={() => toggleDay(di)}
                      style={({ pressed }) => [ns.dayRow, pressed && { opacity: 0.7 }]}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      accessibilityLabel={`Day ${dayNo}: ${d.title || ''}`}
                    >
                      <View style={ns.dayNum}>
                        <Text style={[ns.dayNumK, { color: themeColors.textSecondary }]}>DAY</Text>
                        <Text style={[ns.dayNumV, { color: themeColors.text }]}>{dayNo}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[ns.dayName, { color: themeColors.text }]} numberOfLines={open ? undefined : 2}>
                          {d.title || `Day ${dayNo}`}
                        </Text>
                        {!open && sub ? (
                          <Text style={[ns.daySub, { color: themeColors.textSecondary }]} numberOfLines={1}>{sub}</Text>
                        ) : null}
                      </View>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={open ? themeColors.text : themeColors.textTertiary} />
                    </Pressable>
                    {open ? (
                      <View style={ns.dayOpen}>
                        {d.description ? (
                          <Text style={[ns.dayText, { color: themeColors.textSecondary }]}>{d.description}</Text>
                        ) : null}
                        {photo ? (
                          <Pressable onPress={() => setViewer({ images: [normalizeImageUrl(photo)], index: 0 })} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
                            <Image source={{ uri: normalizeImageUrl(photo) }} style={ns.dayPhoto} contentFit="cover" transition={200} cachePolicy="memory-disk" />
                          </Pressable>
                        ) : null}
                        {acts.length > 0 ? (
                          <View style={ns.placeWrap}>
                            {acts.map((a, ai) => (
                              <Pressable
                                key={ai}
                                onPress={a.placeName ? () => openPlace(a) : undefined}
                                disabled={!a.placeName}
                                style={({ pressed }) => [ns.placeChip, { borderColor: themeColors.border, backgroundColor: themeColors.background }, pressed && { opacity: 0.6 }]}
                                accessibilityRole={a.placeName ? 'link' : undefined}
                              >
                                <Ionicons name="location-outline" size={12} color={themeColors.textSecondary} />
                                <Text style={[ns.placeChipText, { color: themeColors.text }]} numberOfLines={1}>{a.title}</Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                        {d.accommodation?.hotelName ? (
                          <Pressable
                            onPress={() => openHotel({ name: d.accommodation!.hotelName!, imageUrl: d.accommodation!.imageUrl }, d.accommodation!.hotelCategory)}
                            style={({ pressed }) => [ns.dayLine2, pressed && { opacity: 0.6 }]}
                            accessibilityRole="button"
                          >
                            <Ionicons name="bed-outline" size={14} color={themeColors.textSecondary} />
                            <Text style={[ns.dayLineText, { color: themeColors.text }]} numberOfLines={1}>Stay: {d.accommodation.hotelName}</Text>
                            <Ionicons name="chevron-forward" size={13} color={themeColors.textTertiary} />
                          </Pressable>
                        ) : null}
                        {meals.length > 0 ? (
                          <View style={ns.dayLine2}>
                            <Ionicons name="restaurant-outline" size={14} color={themeColors.textSecondary} />
                            <Text style={[ns.dayLineText, { color: themeColors.text }]}>{meals.join(', ')}</Text>
                          </View>
                        ) : null}
                        <TransferRow transport={(d as any).transport} />
                        <DayNote text={(d as any).notes} />
                        <DayCustomise
                          day={dayNo}
                          city={(d as any).destination || pkg.primaryDestination}
                          meals={d.meals}
                          party={adults}
                          variants={(pkg.variants || []).filter((v: any) => v.isActive !== false) as any}
                          currentVariant={variantName || undefined}
                          onPickVariant={pickVariantByName}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Your route — after the days, so its pins are places the traveller
            has just read about. Drag or pinch it; tap a pin for that stop. */}
        {mapStops.length >= 2 ? (
          <View>
            <Text style={[ns.h2, { color: themeColors.text }]}>
              Your route{' '}
              <Text style={[ns.h2Sub, { color: themeColors.textSecondary }]}>{routeCities.length} stops</Text>
            </Text>
            <Text style={[ns.mapRouteLine, { color: themeColors.textSecondary }]} numberOfLines={2}>{routeCities.join(' → ')}</Text>
            <View style={[ns.mapCard, { borderColor: themeColors.border }]}>
              <RouteMap stops={mapStops} legs={routeLegs} onInteract={(on) => setPageScroll(!on)} />
            </View>
          </View>
        ) : null}

        {/* What the traveller asked to change, sent with the booking. */}
        <RequestsSummary cardStyle={styles.section} />

        {/* Good to know — one row each, tap to open. */}
        {know.length > 0 ? (
          <View onLayout={(e) => { knowY.current = e.nativeEvent.layout.y; }}>
            <Text style={[ns.h2, { color: themeColors.text }]}>Good to know</Text>
            <View style={[ns.listCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {know.map((k, i) => {
                const open = knowOpen === k.id;
                return (
                  <View key={k.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: themeColors.border } : null}>
                    <Pressable
                      onPress={() => setKnowOpen(open ? null : k.id)}
                      style={({ pressed }) => [ns.knowRow, pressed && { opacity: 0.7 }]}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                    >
                      <View style={[ns.knowIcon, { backgroundColor: themeColors.background }]}>
                        <Ionicons name={k.icon as any} size={19} color={themeColors.text} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[ns.knowTitle, { color: themeColors.text }]}>{k.title}</Text>
                        {k.sub ? (
                          <Text style={[ns.knowSub, { color: themeColors.textSecondary }]} numberOfLines={open ? undefined : 1}>{k.sub}</Text>
                        ) : null}
                      </View>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={themeColors.textTertiary} />
                    </Pressable>
                    {open ? <View style={ns.knowBody}>{k.body}</View> : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Short clips of the destination; the whole block hides when there are none. */}
        {videoPlace ? (
          <View>
            <Text style={[ns.h2, { color: themeColors.text }]}>
              See {videoPlace}{' '}
              <Text style={[ns.h2Sub, { color: themeColors.textSecondary }]}>short videos</Text>
            </Text>
            <DestinationVideos locationName={videoPlace} compact />
          </View>
        ) : null}

        {/* Photos from real travellers — only when there are some. */}
        {realTripPhotos.length > 0 ? (
          <TripGallery packageId={pkg._id} items={realTripPhotos} fallback={[]} cardStyle={styles.section} />
        ) : null}

        {/* Who runs the trip. */}
        {(pkg as any).primaryBusiness?.businessName ? (
          <View>
            <Text style={[ns.h2, { color: themeColors.text }]}>Who you&apos;ll travel with</Text>
            <OperatorCard
              pkg={pkg}
              onWhatsApp={() => Linking.openURL(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(`Hi, I have a question about "${pkg.title}"`)}`).catch(() => {})}
            />
          </View>
        ) : null}

        {/* Traveller reviews — only when there are real ones. */}
        {(pkg.rating?.count ?? 0) > 0 ? (
          <ReviewsCard rating={pkg.rating} reviews={reviews} cardStyle={styles.section} />
        ) : null}

        {/* You may also like */}
        {similar.length > 0 ? (
          <View>
            <Text style={[ns.h2, { color: themeColors.text }]}>You may also like</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 18 }}>
              {similar.map((s) => {
                const simg = pkgImage(s) || (s.images || []).find((i: any) => i?.url)?.url;
                return (
                  <TouchableOpacity
                    key={s._id}
                    style={[styles.simCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}
                    activeOpacity={0.9}
                    onPress={() => router.replace(`/packages/${encodeURIComponent(s._id)}` as any)}
                  >
                    {simg ? (
                      <Image source={{ uri: normalizeImageUrl(simg) }} style={styles.simImg} contentFit="cover" transition={200} cachePolicy="memory-disk" />
                    ) : (
                      <View style={[styles.simImg, { backgroundColor: colors.gray[100] }]} />
                    )}
                    <View style={{ padding: spacing.sm }}>
                      <Text style={[styles.simTitle, { color: themeColors.text }]} numberOfLines={2}>{s.title}</Text>
                      {s.pricing?.startingFrom ? (
                        <Text style={[styles.simPrice, { color: themeColors.text }]}>
                          ₹{Number(s.pricing.startingFrom).toLocaleString('en-IN')}
                          <Text style={styles.variantPer}> /person</Text>
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      {/* Compact bar once the photo has scrolled away: back, name, save. */}
      {showBar ? (
        <View style={[ns.miniBar, { top: insets.top + stripH, backgroundColor: pageBg, borderBottomColor: themeColors.border }]}>
          {!fromDarshana ? (
            <Pressable
              onPress={goBackToPackages}
              style={({ pressed }) => [ns.miniBtn, { borderColor: themeColors.border, backgroundColor: themeColors.surface }, pressed && { opacity: 0.7 }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={20} color={themeColors.text} />
            </Pressable>
          ) : null}
          <Text style={[ns.miniTitle, { color: themeColors.text }]} numberOfLines={1}>{pkg.title}</Text>
          <Pressable
            onPress={toggleSaved}
            style={({ pressed }) => [ns.miniBtn, { borderColor: themeColors.border, backgroundColor: themeColors.surface }, pressed && { opacity: 0.7 }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          >
            <Ionicons name={saved ? 'heart' : 'heart-outline'} size={19} color={saved ? '#f43f5e' : themeColors.text} />
          </Pressable>
        </View>
      ) : null}

      {/* Bottom bar — the chosen option's price and Book now. */}
      <View style={[ns.cta, { backgroundColor: themeColors.surface, borderTopColor: themeColors.border, paddingBottom: 12 + Math.max(insets.bottom, 8) }]}>
        <View style={{ flex: 1 }}>
          <Text style={[ns.ctaSmall, { color: themeColors.textSecondary }]} numberOfLines={1}>
            {selectedVariant && (pkg.variants || []).length > 1 ? `${optionLabel(selectedVariant, pkg.variants || [])} · ` : ''}
            {barShowsTotal ? `for ${adults} · incl. taxes` : pkg.pricing?.perPerson === false ? 'total' : 'per person'}
          </Text>
          {barShowsTotal ? (
            <>
              <Text style={[ns.ctaPrice, { color: themeColors.text }]}>₹{partyTotal.toLocaleString('en-IN')}</Text>
              {extrasTotal > 0 ? (
                <Text style={[ns.ctaSmall, { color: themeColors.textSecondary }]} numberOfLines={1}>
                  incl. ₹{extrasTotal.toLocaleString('en-IN')} meals & extras
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <View style={ns.ctaPriceRow}>
                <Text style={[ns.ctaPrice, { color: themeColors.text }]}>₹{ctaPrice.toLocaleString('en-IN')}</Text>
                {off > 0 && mrp ? (
                  <Text style={[styles.mrpStrike, { color: themeColors.textTertiary }]}>₹{mrp.toLocaleString('en-IN')}</Text>
                ) : null}
              </View>
              {pkg.pricing?.perPerson === false ? (
                taxLine ? <Text style={[ns.ctaSmall, { color: themeColors.textSecondary }]} numberOfLines={1}>{taxLine}</Text> : null
              ) : ctaPrice > 0 ? (
                <Text style={[ns.ctaSmall, { color: themeColors.textSecondary }]} numberOfLines={1}>
                  {extrasTotal > 0 ? `+ ₹${extrasTotal.toLocaleString('en-IN')} meals & extras · ${gstNote(gstRate(selectedVariant))}` : gstNote(gstRate(selectedVariant))}
                </Text>
              ) : null}
            </>
          )}
        </View>
        {/* Questions before paying: one tap to a person on WhatsApp. */}
        <TouchableOpacity
          onPress={() => Linking.openURL(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(`Hi, I have a question about "${pkg.title}"`)}`).catch(() => {})}
          style={[ns.waBtn, { borderColor: themeColors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Ask on WhatsApp"
        >
          <Ionicons name="logo-whatsapp" size={22} color="#16A34A" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[ns.bookBtn, { backgroundColor: themeColors.text }]}
          activeOpacity={0.9}
          onPress={() => {
            // An on-request option, or a fixed-date trip with no open
            // departure, has nothing to pay yet: ask for a quote.
            if (selectedVariant?.pricing?.isOnRequest || noDates) {
              track('package_quote_tap', { packageId: pkg._id });
              setQuoteOpen(true);
              return;
            }
            track('package_book_tap', { packageId: pkg._id, option: variantName, date: pickedDate });
            // Date, travellers and extras are chosen on the checkout screen.
            const params = new URLSearchParams();
            if (selectedVariant?._id || variantName) params.set('variant', selectedVariant?._id || variantName!);
            params.set('adults', String(adults));
            if (pickedDate) params.set('date', pickedDate);
            const q = params.toString() ? `?${params.toString()}` : '';
            // _id, not slug: some slugs resolve to empty duplicate documents.
            const path = `/packages/checkout/${encodeURIComponent(pkg._id)}${q}`;
            if (!requireAuth({ reason: 'Sign in to book this package. Your booking and payments are saved to your account, and your phone and email fill in your details.', redirectAfter: path })) return;
            router.push(path);
          }}
        >
          <Text style={[ns.bookBtnText, { color: themeColors.surface }]}>
            {selectedVariant?.pricing?.isOnRequest || noDates ? 'Get a quote' : 'Book now'}
          </Text>
        </TouchableOpacity>
      </View>

      <MoreSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        pkg={pkg}
        variant={selectedVariant}
        price={ctaPrice}
        onShareCard={() => { setShareCardOpen(true); track('package_share_card', { packageId: pkg._id }); }}
        onShareLink={sharePackage}
        onTranslated={applyTranslation}
        compared={comparePicks.includes(pkg._id)}
        compareCount={comparePicks.length}
        onCompare={() => {
          const r = toggleCompare(pkg._id);
          Toast.show({
            type: r === 'full' ? 'error' : 'success',
            text1: r === 'full' ? 'You can compare up to 3 trips' : r === 'added' ? 'Added to compare' : 'Removed from compare',
          });
        }}
        onOpenCompare={() => router.push({ pathname: '/packages/compare', params: { ids: comparePicks.join(',') } } as any)}
      />
      <TripShareCard
        visible={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        photo={photoUrls[0]}
        title={pkg.title}
        route={routeLine}
        nightsDays={days > 0 ? `${nights}N · ${days}D` : undefined}
        price={cheapestPrice || ctaPrice || undefined}
        dates={deps.slice(0, 3).map((d) => `${d.day} ${d.mon}`).join(' · ') || undefined}
        link={`https://prayanaai.com/${fromDarshana ? 'divya-darshana' : 'packages'}/${pkg.slug || pkg._id}`}
      />

      <QuoteSheet
        visible={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        destination={pkg.primaryDestination}
        context={{
          packageId: pkg._id,
          packageTitle: pkg.title,
          variantName: selectedVariant?.displayName || selectedVariant?.name,
          quotedPrice: selectedVariant?.pricing?.display?.amount ?? selectedVariant?.pricing?.basePrice,
        }}
      />

      <HotelSheet
        hotel={hotelOpen}
        onClose={() => setHotelOpen(null)}
        onPhoto={(uri) => { setHotelOpen(null); setViewer({ images: [uri], index: 0 }); }}
      />
      {viewer ? (
        <PhotoViewer visible images={viewer.images} initialIndex={viewer.index} onClose={() => setViewer(null)} />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Sticky section tabs. Pinned under the header (outside the ScrollView) so
  // they remain visible as the content scrolls beneath.
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  errorTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },

  section: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  simCard: { width: 190, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  simImg: { width: '100%', height: 110 },
  simTitle: { fontSize: 13, fontWeight: fontWeight.semibold, lineHeight: 17 },
  simPrice: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, marginTop: 4 },
  refundRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  refundDot: { width: 8, height: 8, borderRadius: 4 },
  refundText: { flex: 1, fontSize: 13 },
  refundPct: { fontSize: 13, fontWeight: fontWeight.bold },
  variantPer: { fontSize: 11, fontWeight: fontWeight.normal, color: '#9ca3af' },
  mrpStrike: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    textDecorationLine: 'line-through',
  },
});

// The detail page layout: big photo, stay tiles, day list, Good to know rows.

const ns = StyleSheet.create({
  hero: { height: 260, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden', backgroundColor: '#e5e7eb' },
  heroImg: { width: SCREEN_W, height: 260 },
  heroTop: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', gap: 10 },
  roundBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  photoPill: { position: 'absolute', right: 14, bottom: 14, backgroundColor: 'rgba(17,24,39,0.72)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  photoPillText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  thumbRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, marginTop: -30 },
  thumb: {
    width: 60, height: 60, borderRadius: 16, borderWidth: 3, borderColor: '#fff', overflow: 'hidden', backgroundColor: '#e5e7eb',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbMore: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(17,24,39,0.6)', alignItems: 'center', justifyContent: 'center' },
  thumbMoreText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  intro: { paddingHorizontal: 18, paddingTop: 14 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  tagText: { fontSize: 12, fontWeight: '700' },
  bigTitle: { fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.3 },
  routeLine: { fontSize: 13, lineHeight: 19, fontWeight: '500', marginTop: 6 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  ratingText: { fontSize: 13, fontWeight: '700' },
  ratingCount: { fontSize: 13 },
  aboutText: { fontSize: 14, lineHeight: 21, marginTop: 10 },
  readMore: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  incRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  incItem: { width: 64, alignItems: 'center', gap: 6 },
  incIcon: { width: 48, height: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  incLabel: { fontSize: 11.5, lineHeight: 15, fontWeight: '600', textAlign: 'center' },
  h2: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2, marginTop: 22, marginBottom: 10, paddingHorizontal: 18 },
  h2Sub: { fontSize: 13, fontWeight: '500' },
  listCard: { marginHorizontal: 18, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  mapRouteLine: { fontSize: 13, lineHeight: 18, paddingHorizontal: 18, marginTop: -4, marginBottom: 10 },
  mapCard: { marginHorizontal: 18, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  hotelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  hotelImg: { width: 40, height: 40, borderRadius: 11 },
  hotelCity: { fontSize: 11.5, fontWeight: '600' },
  hotelName: { fontSize: 14, fontWeight: '700', marginTop: 1 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 13 },
  dayNum: { width: 38, alignItems: 'center' },
  dayNumK: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.6 },
  dayNumV: { fontSize: 19, fontWeight: '800', lineHeight: 23 },
  dayName: { fontSize: 14.5, fontWeight: '700', lineHeight: 20 },
  daySub: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  dayOpen: { paddingLeft: 68, paddingRight: 16, paddingBottom: 14, gap: 10 },
  dayText: { fontSize: 13.5, lineHeight: 20 },
  dayPhoto: { width: '100%', height: 110, borderRadius: 14, backgroundColor: '#e5e7eb' },
  placeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  placeChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, maxWidth: '100%' },
  placeChipText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  dayLine2: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dayLineText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  knowRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  knowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  knowTitle: { fontSize: 14.5, fontWeight: '700' },
  knowSub: { fontSize: 12.5, fontWeight: '500', marginTop: 2 },
  reqNote: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  knowBody: { paddingLeft: 64, paddingRight: 16, paddingBottom: 14 },
  knowLine: { flexDirection: 'row', gap: 8 },
  knowText: { fontSize: 13.5, lineHeight: 19, flexShrink: 1 },
  knowHead: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginTop: 6 },
  miniBar: {
    position: 'absolute', left: 0, right: 0, zIndex: 20, elevation: 6, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1,
  },
  miniBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  miniTitle: { flex: 1, fontSize: 15.5, fontWeight: '800' },
  cta: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1,
  },
  ctaSmall: { fontSize: 12, fontWeight: '500' },
  ctaPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  ctaPrice: { fontSize: 21, fontWeight: '800', lineHeight: 26 },
  waBtn: { width: 50, height: 50, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bookBtn: { height: 50, paddingHorizontal: 26, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bookBtnText: { fontSize: 16, fontWeight: '800' },
});

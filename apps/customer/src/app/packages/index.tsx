import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput as RNTextInput,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  Modal,
  Linking,
  Keyboard,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import {
  EmptyState,
  colors,
  spacing,
  fontSize,
  fontWeight,
  borderRadius,
  shadow,
  useTheme,
  fonts,
} from '@prayana/shared-ui';
import { holidayPackagesAPI } from '@prayana/shared-services';
import Toast from 'react-native-toast-message';
import { clearCompare, toggleCompare, useComparePicks, MAX_COMPARE } from '../../lib/comparePackages';
import { PackageFilterSheet, PackageFilters } from '../../components/packages/PackageFilterSheet';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { GroupDeparturesTab } from '../../components/packages/GroupDeparturesTab';
import { DealTile, THEMES, pkgPrice, uniqueCovers } from '../../components/packages/HolidayCards';
import { RAIL_GAP, RAIL_PAD, TWO_UP_SNAP, usePairSnap } from '../../lib/railLayout';
import { goBack } from '../../lib/goBack';
import { bookColors } from '../../lib/bookButton';
import { usePartySize, MAX_PARTY } from '../../lib/packageTrip';
import { useSavedPackages, loadSavedPackages } from '../../lib/savedPackages';
import { ENV } from '../../config/env';
import { BrowseHeader, DestinationCircles, buildOffers, RowSkeleton, Chip, PackageRow, browseColors, pickDestinations } from '../../components/packages/PackagesBrowse';
import AsyncStorage from '@react-native-async-storage/async-storage';

const WA_NUMBER = (ENV.enquiryWhatsapp || '919449753920').replace(/\D/g, '');

// Packages use the theme's blue accent rather than the app-wide orange, so the
// holiday-package flow reads as its own product. Aliased once here: every
// `packageColors.primary[n]` below resolves to accent[n] via this object, which keeps
// the shade ramp (50..900) and the rest of the palette untouched.
// One accent across the app: packages used to be themed blue.
const packageColors = colors;


// The `category` param is CASE-SENSITIVE server-side: category=honeymoon returns
// 0, category=Honeymoon returns 9. The chips previously sent lowercase keys, so
// every category chip filtered to nothing. `key` is now the exact server value
// (matches /packages/facets category keys), 'all' meaning no filter.
type PackageCategory = string;

const CATEGORIES: { key: PackageCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'all', label: 'All', icon: 'sparkles-outline' },
  { key: 'Holiday Package', label: 'Holiday', icon: 'airplane-outline' },
  { key: 'Honeymoon', label: 'Honeymoon', icon: 'heart-outline' },
  { key: 'Family', label: 'Family', icon: 'people-outline' },
  { key: 'Cultural Heritage', label: 'Heritage', icon: 'business-outline' },
  { key: 'Beach', label: 'Beach', icon: 'sunny-outline' },
  { key: 'Hill Station', label: 'Hill Station', icon: 'triangle-outline' },
  { key: 'Adventure Trek', label: 'Adventure', icon: 'trail-sign-outline' },
  { key: 'Pilgrimage', label: 'Pilgrimage', icon: 'flower-outline' },
  { key: 'Group Tour', label: 'Group Tour', icon: 'bus-outline' },
  { key: 'Weekend Getaway', label: 'Weekend', icon: 'calendar-outline' },
];

// India / International scope — the /packages/search `scope` param filters
// server-side (domestic=129, international=37). Mirrors the PWA's 3-pill toggle.
type Scope = 'all' | 'domestic' | 'international';
const SCOPES: { key: Scope; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'domestic', label: 'India' },
  { key: 'international', label: 'International' },
];

// The app's orange (packages used their own blue).
const BLUE = '#f97316';

const QUICK = [
  { key: 'u10', label: 'Under ₹10,000', icon: 'pricetag', filters: { maxBudget: 10000 } },
  { key: 'u25', label: 'Under ₹25,000', icon: 'wallet', filters: { maxBudget: 25000 } },
  { key: 'wknd', label: 'Weekend · 1–3 nights', icon: 'sunny', filters: { minNights: 1, maxNights: 3 } },
  { key: 'week', label: 'Week-long', icon: 'airplane', filters: { minNights: 5 } },
] as const;
// One-tap Duration and Budget choices under the list heading.
const DURATIONS: { label: string; min?: number; max?: number }[] = [
  { label: '1–3 nights', min: 1, max: 3 },
  { label: '4–6 nights', min: 4, max: 6 },
  { label: '7–9 nights', min: 7, max: 9 },
  { label: '10+ nights', min: 10 },
];
const BUDGETS: { label: string; short: string; min?: number; max?: number }[] = [
  { label: 'Under ₹15,000', short: 'Under ₹15k', max: 15000 },
  { label: '₹15,000 – ₹30,000', short: '₹15k–30k', min: 15000, max: 30000 },
  { label: '₹30,000 – ₹50,000', short: '₹30k–50k', min: 30000, max: 50000 },
  { label: 'Above ₹50,000', short: '₹50k+', min: 50000 },
];
const inrText = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const PAGE_SIZE = 30;
const BROWSE_CACHE = 'packages.browse.v1';
const OFFERS_CACHE = 'packages.offers.v1';

// Sort options (server keys — see /packages/search sort mapping).
const SORTS: { key: string; label: string }[] = [
  { key: 'rating', label: 'Top rated' },
  { key: 'price_low', label: 'Price: low to high' },
  { key: 'price_high', label: 'Price: high to low' },
  { key: 'popular', label: 'Most booked' },
  { key: 'newest', label: 'Newest' },
];

type HolidayPackage = {
  _id: string;
  slug?: string;
  title: string;
  shortDescription?: string;
  destination?: { city?: string; state?: string; country?: string };
  duration?: { days: number; nights: number };
  pricing?: { startingFrom: number; currency?: string; mrp?: number };
  category?: PackageCategory | string;
  rating?: { average?: number; count?: number };
  images?: { url: string; alt?: string; isPrimary?: boolean }[];
  inclusions?: string[];
  isFeatured?: boolean;
};

// The API marks one image `isPrimary`, but it isn't always index 0 (the primary
// can sit later in the array). Blindly taking images[0] sometimes yields an
// entry with no `url`, so the card fell back to the gradient and looked "blank".
// Pick the primary, else the first entry that actually has a url.
function pkgImage(pkg: HolidayPackage): string | undefined {
  const imgs = pkg.images || [];
  const primary = imgs.find((i) => i?.isPrimary && i.url);
  const url = (primary || imgs.find((i) => i?.url))?.url;
  // Resolve relative/legacy-S3/corrupted urls exactly like the PWA grids do.
  return url ? normalizeImageUrl(url) : undefined;
}

export default function PackagesScreen() {
  const router = useRouter();
  const { themeColors } = useTheme();

  // The Home search's "See all N Bali packages" opens this page with ?q=bali.
  const { tab: tabParam, q: qParam } = useLocalSearchParams<{ tab?: string; q?: string }>();
  const [search, setSearch] = useState(typeof qParam === 'string' ? qParam : '');
  // What the server is asked for. Its search matches whole words only, so
  // "tha" found nothing until "thailand" was typed out. While typing, this is
  // the place the letters start (tha → Thailand); a full word goes as typed.
  const [liveQ, setLiveQ] = useState(typeof qParam === 'string' ? qParam : '');
  // The PWA splits this page into hero tabs (Packages | Group Tours |
  // Last-minute deals), rendering ONE body at a time. Group Tours was missing
  // from the app entirely — it is fed by ?hasDepartures=true, a server filter,
  // which no other mobile screen was calling.
  // Home's "Next group departures" → See all opens straight on Group tours.
  const [browseTab, setBrowseTab] = useState<'packages' | 'departures'>(tabParam === 'departures' ? 'departures' : 'packages');
  const [activeCategory, setActiveCategory] = useState<PackageCategory>('all');
  const [scope, setScope] = useState<Scope>('all');
  const [sort, setSort] = useState<string>('rating');
  const [packages, setPackages] = useState<HolidayPackage[]>([]);
  const [featured, setFeatured] = useState<HolidayPackage[]>([]);
  const [deals, setDeals] = useState<HolidayPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // The catalogue is paged (30 at a time, 180+ in all): the rest load as you
  // scroll, and the header quotes the server's total, not the page size.
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  // Facet filters (Duration / Budget / City) — mirrors the web filter accordions.
  const [facets, setFacets] = useState<any>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<PackageFilters>({});
  // "Saved · 3": the trips hearted on cards or the detail page, loaded by id.
  const savedIds = useSavedPackages((st) => st.ids);
  useEffect(() => { loadSavedPackages(); }, []);
  const [savedOnly, setSavedOnly] = useState(false);
  const savedCache = useRef(new Map<string, HolidayPackage>());
  const [savedList, setSavedList] = useState<HolidayPackage[] | null>(null);
  // Choosing a filter, place or India / International goes back to all trips.
  useEffect(() => { setSavedOnly(false); }, [filters, search, scope, sort]);
  useEffect(() => {
    if (!savedOnly) return;
    if (!savedIds.length) { setSavedOnly(false); return; }
    let alive = true;
    const show = () => alive && setSavedList(savedIds.map((id) => savedCache.current.get(id)).filter(Boolean) as HolidayPackage[]);
    const missing = savedIds.filter((id) => !savedCache.current.has(id));
    if (!missing.length) { show(); return; }
    Promise.all(missing.map((id) => holidayPackagesAPI.getById(id)
      .then((r: any) => { if (r?.data?._id) savedCache.current.set(id, r.data); })
      .catch(() => {})))
      .then(show);
    return () => { alive = false; };
  }, [savedOnly, savedIds]);
  const activeFilterCount =
    (filters.minBudget != null || filters.maxBudget != null ? 1 : 0) +
    (filters.minNights != null || filters.maxNights != null ? 1 : 0) +
    (filters.cities ? 1 : 0) +
    (filters.category ? 1 : 0);

  const load = useCallback(async () => {
    try {
      const initial = !liveQ && activeCategory === 'all' && scope === 'all' && activeFilterCount === 0;
      const [searchRes, featuredRes, dealsRes, facetsRes] = await Promise.all([
        holidayPackagesAPI.search({
          q: liveQ || undefined,
          // The filter sheet's Theme (category) wins over the chip row when set.
          category: filters.category || (activeCategory !== 'all' ? activeCategory : undefined),
          // India / International — server-side scope filter (domestic|international).
          scope: scope !== 'all' ? scope : undefined,
          sort,
          minBudget: filters.minBudget,
          maxBudget: filters.maxBudget,
          minNights: filters.minNights,
          maxNights: filters.maxNights,
          cities: filters.cities || undefined,
          limit: PAGE_SIZE,
          page: 1,
        }),
        // Only fetch featured + deals on the unfiltered initial view.
        initial ? holidayPackagesAPI.getFeatured() : Promise.resolve(null),
        initial ? holidayPackagesAPI.getValueDeals({ limit: 10 }).catch(() => null) : Promise.resolve(null),
        // Facets once (for the filter sheet bounds/cities).
        !facets ? holidayPackagesAPI.getFacets().catch(() => null) : Promise.resolve(null),
      ]);
      const list = searchRes?.data || searchRes?.packages || [];
      const count = searchRes?.pagination?.total ?? list.length;
      setPackages(list);
      setPage(1);
      setTotal(count);
      const feat = featuredRes ? featuredRes?.data || featuredRes?.packages || [] : null;
      const dl = dealsRes ? dealsRes?.data || dealsRes?.packages || [] : null;
      if (feat) setFeatured(feat);
      if (dl) setDeals(dl);
      if (initial && list.length) {
        AsyncStorage.setItem(BROWSE_CACHE, JSON.stringify({ list, count, feat: feat || [], deals: dl || [] })).catch(() => {});
      }
      if (facetsRes?.data) setFacets(facetsRes.data);
    } catch (err: any) {
      console.warn('[Packages] load failed:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [liveQ, activeCategory, scope, sort, filters, activeFilterCount, facets]);

  // India and abroad pools for the place circles, fetched once (saved for next time).
  const [pools, setPools] = useState<{ dom: HolidayPackage[]; intl: HolidayPackage[] }>({ dom: [], intl: [] });
  useEffect(() => {
    AsyncStorage.getItem(OFFERS_CACHE).then((raw) => {
      if (raw) setPools((cur) => (cur.dom.length || cur.intl.length ? cur : JSON.parse(raw)));
    }).catch(() => {});
    Promise.all([
      holidayPackagesAPI.search({ scope: 'domestic', sort: 'rating', limit: 60, page: 1 }),
      holidayPackagesAPI.search({ scope: 'international', sort: 'rating', limit: 60, page: 1 }),
    ]).then(([d, i]: any[]) => {
      const next = { dom: d?.data || d?.packages || [], intl: i?.data || i?.packages || [] };
      if (next.dom.length || next.intl.length) {
        setPools(next);
        AsyncStorage.setItem(OFFERS_CACHE, JSON.stringify(next)).catch(() => {});
      }
    }).catch(() => {});
  }, []);

  // Last visit's first page, shown at once while the fresh one loads.
  const cacheTried = useRef(false);
  useEffect(() => {
    if (cacheTried.current) return;
    cacheTried.current = true;
    AsyncStorage.getItem(BROWSE_CACHE).then((raw) => {
      if (!raw) return;
      const c = JSON.parse(raw);
      setPackages((cur) => (cur.length ? cur : c.list || []));
      setTotal((t) => t || c.count || 0);
      setFeatured((cur) => (cur.length ? cur : c.feat || []));
      setDeals((cur) => (cur.length ? cur : c.deals || []));
      setLoading(false);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    // Keep showing the cached or previous list while a filter loads; the
    // skeleton is only for a first visit with nothing to show.
    setLoading((was) => was && packages.length === 0);
    setReloading(true);
    load().finally(() => setReloading(false));
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || packages.length >= total) return;
    setLoadingMore(true);
    try {
      const res: any = await holidayPackagesAPI.search({
        q: liveQ || undefined,
        category: filters.category || (activeCategory !== 'all' ? activeCategory : undefined),
        scope: scope !== 'all' ? scope : undefined,
        sort,
        minBudget: filters.minBudget,
        maxBudget: filters.maxBudget,
        minNights: filters.minNights,
        maxNights: filters.maxNights,
        cities: filters.cities || undefined,
        limit: PAGE_SIZE,
        page: page + 1,
      });
      const more: HolidayPackage[] = res?.data || res?.packages || [];
      setPackages((prev) => {
        const seen = new Set(prev.map((x) => x._id));
        return [...prev, ...more.filter((x) => !seen.has(x._id))];
      });
      setPage((n) => n + 1);
      if (!more.length) setTotal((t) => Math.min(t, packages.length));
    } catch (err: any) {
      console.warn('[Packages] load more failed:', err?.message);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, packages.length, total, page, liveQ, filters, activeCategory, scope, sort]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  // De-duplicated so a package never appears twice in one rail.
  const heroFeatured = useMemo(() => {
    const seen = new Set<string>();
    // Until packages are marked featured on the server, lead with the
    // top-rated ones that have a photo.
    const source = featured.length ? featured : packages.filter((p) => pkgImage(p));
    return source.filter((p) => (seen.has(p._id) ? false : (seen.add(p._id), true))).slice(0, 5);
  }, [featured, packages]);
  const quickKey = QUICK.find((q) => JSON.stringify(q.filters) === JSON.stringify(filters))?.key ?? null;

  const dealList = useMemo(() => {
    const seen = new Set<string>();
    return deals.filter((p) => (seen.has(p._id) ? false : (seen.add(p._id), true)));
  }, [deals]);
  const browsing = !search.trim() && activeCategory === 'all' && scope === 'all' && activeFilterCount === 0 && sort === 'rating';
  // The rails above already show these; don't repeat them first thing below.
  // Rails ride inside the list so the first cards show on the first screen:
  // last-minute deals after card 4.
  type Row = HolidayPackage | { _id: '__deals' };
  const listRows: Row[] = useMemo(() => {
    if (savedOnly) return savedList || [];
    if (!browsing) return packages;
    const rows: Row[] = [...packages];
    if (dealList.length && rows.length >= 4) rows.splice(4, 0, { _id: '__deals' as const });
    return rows;
  }, [browsing, packages, dealList, savedOnly, savedList]);
  // One photo per card: no two trips in the list show the same picture.
  const covers = useMemo(() => uniqueCovers(listRows.filter((r: any) => r._id !== '__deals')), [listRows]);
  // Places to start from, following India / International and themes. Held
  // while a search is on, so tapping one (which searches for it) doesn't
  // shrink the row to that one place.
  // Whether a trip passes the Duration / Budget / theme choices. The circles
  // and the deal cards use it so they only offer places that have such trips.
  const fits = useCallback((p: HolidayPackage) => {
    const price = pkgPrice(p).price;
    const n = p.duration?.nights ?? Math.max(0, (p.duration?.days || 1) - 1);
    if (filters.minBudget != null && price < filters.minBudget) return false;
    if (filters.maxBudget != null && price > filters.maxBudget) return false;
    if (filters.minNights != null && n < filters.minNights) return false;
    if (filters.maxNights != null && n > filters.maxNights) return false;
    if (filters.category && p.category !== filters.category) return false;
    return true;
  }, [filters]);
  const destCache = useRef<ReturnType<typeof pickDestinations>>([]);
  const searching = !!search.trim();
  const destinations = useMemo(() => {
    if (!searching || !destCache.current.length) {
      // The India / abroad pools too, so a place's "from" price is its lowest
      // across all trips (and matches the deal cards), not just page one's.
      const extra = (scope === 'international' ? pools.intl : scope === 'domestic' ? pools.dom : [...pools.intl, ...pools.dom]).filter(fits);
      destCache.current = pickDestinations([...(browsing ? heroFeatured : []), ...packages.filter(fits), ...extra]);
    }
    return destCache.current;
  }, [searching, browsing, heroFeatured, packages, pools, scope, fits]);
  const pickedPlace = destinations.find((d) => d.name.toLowerCase() === search.trim().toLowerCase())?.name;
  // The header speaks for the whole catalogue, not the filtered list (the
  // list heading already says "9 found").
  const [catalogTotal, setCatalogTotal] = useState(0);
  useEffect(() => { if (browsing && total) setCatalogTotal(total); }, [browsing, total]);
  const fromPrice = useMemo(() => {
    const all = pools.dom.length || pools.intl.length ? [...pools.dom, ...pools.intl] : packages;
    const ps = all.map((p) => pkgPrice(p).price).filter((n) => n > 0);
    return ps.length ? Math.min(...ps) : 0;
  }, [pools, packages]);
  const open = (pkg: HolidayPackage) => router.push(`/packages/${encodeURIComponent(pkg._id)}` as any);
  const picks = useComparePicks();
  const onCompare = (pkgId: string) => {
    if (toggleCompare(pkgId) === 'full') {
      Toast.show({ type: 'info', text1: `You can compare up to ${MAX_COMPARE} packages`, text2: 'Remove one to add another.' });
    }
  };
  const dealSnap = usePairSnap(TWO_UP_SNAP);

  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const C = browseColors(isDarkMode, themeColors);
  const [sortOpen, setSortOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState<null | 'duration' | 'budget'>(null);
  // How many are going: booking starts with this many travellers.
  const party = usePartySize((st) => st.size);
  const setParty = usePartySize((st) => st.setSize);
  const [partyOpen, setPartyOpen] = useState(false);
  const durPick = DURATIONS.find((d) => d.min === filters.minNights && d.max === filters.maxNights);
  const budPick = BUDGETS.find((b) => b.min === filters.minBudget && b.max === filters.maxBudget);
  const durOn = filters.minNights != null || filters.maxNights != null;
  const budOn = filters.minBudget != null || filters.maxBudget != null;
  // "No trips under ₹15,000 for 10+ nights in India": says which choices
  // emptied the list, so people know what to loosen.
  const emptyTitle = (() => {
    const bits: string[] = [];
    if (search.trim()) bits.push(`for “${search.trim()}”`);
    if (budPick) bits.push(budPick.label.replace(/^Under/, 'under').replace(/^Above/, 'above').replace(/^₹/, 'at ₹'));
    else if (budOn) bits.push('in your budget');
    if (durPick) bits.push(`for ${durPick.label}`);
    else if (durOn) bits.push('for that length');
    if (scope === 'domestic') bits.push('in India');
    if (scope === 'international') bits.push('abroad');
    return bits.length ? `No trips ${bits.join(' ')}` : 'No trips found';
  })();
  const pickRows = pickOpen === 'duration' ? DURATIONS : BUDGETS;
  const sortLabel = SORTS.find((x) => x.key === sort)?.label || 'Sort';

  // Group Tours: its own body, under a slim header with the way back.
  const departuresTop = (
    <View style={[styles.slimTop, { paddingTop: 8 }]}>
      <Pressable onPress={() => setBrowseTab('packages')} style={[styles.roundBtn, { backgroundColor: C.card, borderColor: C.line }]} accessibilityRole="button" accessibilityLabel="Back to packages" hitSlop={6}>
        <Ionicons name="chevron-back" size={22} color={themeColors.text} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[styles.slimTitle, { color: themeColors.text }]}>Group tours</Text>
        <Text style={[styles.slimSub, { color: themeColors.textSecondary }]}>Fixed dates, travel with others</Text>
      </View>
    </View>
  );

  // Filters, sort and one-tap budgets: in the list header and, once scrolled
  // past, pinned at the top so filtering never means scrolling back up.
  // India | International, the same switch as Monuments' Indian | Foreign
  // national. Tap the chosen half again to see both.
  const sortChips = (
    <View style={[styles.seg, { backgroundColor: isDarkMode ? '#232733' : '#E9E9E3', borderColor: isDarkMode ? 'rgba(255,255,255,0.10)' : 'rgba(17,24,39,0.06)' }]} accessibilityRole="radiogroup">
      {SCOPES.filter((o) => o.key !== 'all').map((o) => {
        const on = scope === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => setScope(on ? 'all' : o.key)}
            style={[styles.segBtn, on && { backgroundColor: bookColors(isDarkMode).bg }]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.segText, { color: on ? bookColors(isDarkMode).fg : isDarkMode ? '#D1D5DB' : '#4B5563' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  // Where the filter chips under the list title sit: the switch and chips pin
  // only once that row reaches the slim top bar, so the in-page copies never
  // peek out from under a taller pinned bar (and the chips never show twice).
  const chipsY = useRef(0);
  const listRef = useRef<any>(null);
  // The bar pins exactly when the in-page switch reaches the bar's own switch,
  // so the two line up and only one is ever seen. Measured, not guessed.
  const segRowY = useRef(0);
  const barRow = useRef<{ y: number; h: number } | null>(null);
  const [pinSort, setPinSort] = useState(false);
  const [compact, setCompact] = useState(false);
  const lastY = useRef(0);
  const viewH = useRef(0);
  // Decide from the scroll position whether the slim bar (and its chips) show.
  // Runs on scroll and whenever the page above the list changes size, so the
  // bar's switch and the in-page one are never both on screen.
  // Tapping a place or a deal scrolls its results up under the top bar, so
  // people see what the tap did; again once they load, in case the page above
  // changed height.
  const listHeadY = useRef(0);
  const jumpPending = useRef(false);
  // Instant, not animated: Android sends no scroll events during an animated
  // jump the app starts, so the top bar couldn't follow it and the page's own
  // switch showed under the bar's for a moment.
  const scrollToResults = () => {
    if (!listHeadY.current) return;
    const barY = barRow.current?.y ?? insets.top + 6 + 46;
    const barH = barRow.current?.h ?? 70;
    const offset = Math.max(0, listHeadY.current - (barY + barH) - 4);
    listRef.current?.scrollToOffset({ offset, animated: false });
    updateBar(offset);
  };
  const showResults = () => { jumpPending.current = true; scrollToResults(); };

  // Place suggestions while typing ("man" → Manali): the places on the cards
  // plus every city the catalogue has trips in.
  const [searchFocus, setSearchFocus] = useState<null | 'full' | 'slim'>(null);
  const placeNames = useMemo(() => {
    const seen = new Map<string, string>();
    const add = (n?: string) => {
      const name = n?.trim();
      if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
    };
    pickDestinations([...pools.dom, ...pools.intl, ...packages], 500).forEach((d) => add(d.name));
    Object.keys(facets?.city || {}).forEach(add);
    return [...seen.values()];
  }, [pools, packages, facets]);
  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const trips: Record<string, number> = facets?.city || {};
    // Starts with it first, then a later word starting with it, then anywhere in the name.
    const rank = (name: string) => {
      const l = name.toLowerCase();
      if (l.startsWith(q)) return 0;
      if (l.split(/[\s-]+/).some((w) => w.startsWith(q))) return 1;
      return q.length >= 3 && l.includes(q) ? 2 : -1;
    };
    // Already picked one: nothing more to suggest.
    if (placeNames.some((n) => n.toLowerCase() === q)) return [];
    return placeNames
      .map((name) => ({ name, r: rank(name) }))
      .filter((x) => x.r >= 0)
      // Same kind of match: places with more trips first (Jaipur before Jawai).
      .sort((a, b) => a.r - b.r || (trips[b.name] || 0) - (trips[a.name] || 0) || a.name.localeCompare(b.name))
      .slice(0, 6)
      .map((x) => x.name);
  }, [search, placeNames, facets]);
  // Resolve the typed letters to a place, a beat after typing stops.
  useEffect(() => {
    const t = search.trim();
    const resolve = () => {
      const q = t.toLowerCase();
      if (q.length < 2 || placeNames.some((n) => n.toLowerCase() === q)) return t;
      const trips: Record<string, number> = facets?.city || {};
      // With India or International picked, guess among that side's places
      // first ("man" abroad shouldn't become Manali and show nothing).
      const side = scope === 'domestic' ? pools.dom : scope === 'international' ? pools.intl : null;
      const sideNames = side ? new Set(pickDestinations(side, 500).map((d) => d.name.toLowerCase())) : null;
      const names = sideNames && placeNames.some((n) => sideNames.has(n.toLowerCase()))
        ? placeNames.filter((n) => sideNames.has(n.toLowerCase()))
        : placeNames;
      const starts = names.filter((n) => n.toLowerCase().startsWith(q));
      const pool = starts.length ? starts : names.filter((n) => n.toLowerCase().split(/[\s-]+/).some((w) => w.startsWith(q)));
      if (!pool.length) return t;
      return [...pool].sort((a, b) => (trips[b] || 0) - (trips[a] || 0) || a.length - b.length)[0];
    };
    if (!t) { setLiveQ(''); return; }
    const id = setTimeout(() => setLiveQ(resolve()), 250);
    return () => clearTimeout(id);
  }, [search, placeNames, facets, scope, pools]);
  const pickSuggestion = (name: string) => {
    setSearch(name);
    setSearchFocus(null);
    Keyboard.dismiss();
    showResults();
  };
  const suggestBox = (where: 'full' | 'slim') => {
    if (searchFocus !== where || !suggestions.length) return null;
    const q = search.trim().toLowerCase();
    return (
      <View style={[styles.suggest, where === 'slim' && styles.suggestSlim, { backgroundColor: C.card, borderColor: C.line }]}>
        {suggestions.map((name, i) => {
          const at = name.toLowerCase().indexOf(q);
          return (
            <Pressable
              key={name}
              onPress={() => pickSuggestion(name)}
              style={({ pressed }) => [styles.suggestRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={`Search ${name}`}
            >
              <Ionicons name="location-outline" size={18} color={themeColors.textSecondary} />
              <Text style={[styles.suggestText, { color: themeColors.text }]} numberOfLines={1}>
                {at >= 0 ? (
                  <>
                    {name.slice(0, at)}
                    <Text style={{ fontFamily: fonts.extrabold }}>{name.slice(at, at + q.length)}</Text>
                    {name.slice(at + q.length)}
                  </>
                ) : name}
              </Text>
              <Ionicons name="arrow-forward" size={16} color={themeColors.textTertiary} />
            </Pressable>
          );
        })}
      </View>
    );
  };
  useEffect(() => {
    if (reloading || !jumpPending.current) return;
    jumpPending.current = false;
    // Let the new list lay out first.
    const t = setTimeout(scrollToResults, 60);
    return () => clearTimeout(t);
  }, [reloading]); // eslint-disable-line react-hooks/exhaustive-deps
  const updateBar = (y: number) => {
    lastY.current = y;
    // Bar row top on screen (slim bar is 46 high) until it's measured.
    const barY = barRow.current?.y ?? insets.top + 6 + 46;
    const barH = barRow.current?.h ?? 70;
    // In-page row has 2 of top padding, the pinned row 10.
    const small = segRowY.current > 0 && y >= segRowY.current + 2 - (barY + 10);
    const pin = small && chipsY.current > 0 && y >= chipsY.current - (barY + barH);
    setCompact(small);
    setPinSort(pin);
  };
  const themeLabel = activeCategory === 'all' ? undefined : THEMES.find((t) => t.key === activeCategory)?.label || CATEGORIES.find((c) => c.key === activeCategory)?.label;

  // Filter · Duration · Budget, under the list heading and pinned on scroll.
  const filterChips = (pinned: boolean) => (
    // Chips fill the width on most phones; on narrow ones the row scrolls instead of cutting labels.
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.filterRow, pinned && styles.filterRowPinned]}>
        {savedIds.length ? (
          <Chip label={String(savedIds.length)} icon={savedOnly ? 'heart' : 'heart-outline'} on={savedOnly} onPress={() => setSavedOnly((v) => !v)} a11yLabel={`Saved trips, ${savedIds.length}`} />
        ) : null}
        <Chip label={String(party)} icon="people-outline" caret onPress={() => setPartyOpen(true)} a11yLabel={`Travellers, ${party}. Change`} />
        <Chip grow label={activeFilterCount ? `Filter · ${activeFilterCount}` : 'Filter'} icon="options-outline" on={activeFilterCount > 0} onPress={() => setFilterOpen(true)} />
        <Chip grow label={durPick?.label || (durOn ? 'Nights · set' : 'Duration')} caret on={durOn} onPress={() => setPickOpen('duration')} />
        <Chip grow label={budPick?.short || (budOn ? 'Budget · set' : 'Budget')} caret on={budOn} onPress={() => setPickOpen('budget')} />
    </ScrollView>
  );
  // "Where to?" — full size in the header, slim in the bar that pins on scroll.
  const searchBox = (slim: boolean) => (
    <View style={[styles.search, slim && styles.searchSlim, { backgroundColor: C.card, borderColor: C.line }]}>
      <Ionicons name="search" size={slim ? 18 : 20} color={themeColors.text} />
      <RNTextInput
        style={[styles.searchField, slim && { fontSize: 14.5 }, { color: themeColors.text }]}
        placeholder={slim ? 'Where to?' : 'Where to? Bali, Kerala, Manali…'}
        placeholderTextColor={themeColors.textTertiary}
        value={search}
        onChangeText={setSearch}
        onFocus={() => setSearchFocus(slim ? 'slim' : 'full')}
        onBlur={() => setSearchFocus((f) => (f === (slim ? 'slim' : 'full') ? null : f))}
        returnKeyType="search"
        accessibilityLabel="Search packages"
      />
      {search ? (
        <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={20} color={themeColors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );

  const pickedOffer = [...buildOffers(pools.dom, 'India', 20), ...buildOffers(pools.intl, 'International', 20)].find((o) => o.query.toLowerCase() === search.trim().toLowerCase())?.label;
  const listTitle = savedOnly ? 'Saved trips' : search.trim()
    ? pickedPlace ? `${pickedPlace} holidays` : pickedOffer ? `${pickedOffer} holidays` : liveQ && liveQ.toLowerCase() !== search.trim().toLowerCase() ? `${liveQ} holidays` : 'Results'
    : themeLabel ? `${themeLabel} holidays` : scope === 'international' ? 'Holidays abroad' : scope === 'domestic' ? 'Holidays in India' : 'All holidays';

  const browseHeader = (
    <View>
      <View>
        <BrowseHeader
          subtitle={(catalogTotal || total) ? `${catalogTotal || total} trips${fromPrice ? ` · from ${inrText(fromPrice)}` : ''}` : 'Flights, stays & transfers'}
          topInset={insets.top}
          onBack={() => goBack()}
          onGroupTours={() => setBrowseTab('departures')}
          onExpert={() => Linking.openURL(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent('Hi, I need help choosing a holiday package')}`).catch(() => {})}
        />
      </View>

      {/* Search sits over the photo's bottom edge. */}
      <View style={{ marginTop: -28 }}>{searchBox(false)}</View>
      {suggestBox('full')}

      <View style={styles.sortRow} onLayout={(e) => { segRowY.current = e.nativeEvent.layout.y; updateBar(lastY.current); }}>{sortChips}</View>

      {/* Hidden when the filters leave no place to offer (placeholders show only while loading). */}
      {destinations.length || loading || !(budOn || durOn || activeFilterCount) ? (
        <>
          <View style={styles.trendHead}>
            <Text style={[styles.sectionTitleInline, { color: themeColors.text }]}>Popular places</Text>
          </View>
          <DestinationCircles
            items={destinations}
            selected={search}
            onPick={(d) => { setSearch(pickedPlace === d.name ? '' : d.name); showResults(); }}
          />
        </>
      ) : null}


      <View style={styles.listHead} onLayout={(e) => { listHeadY.current = e.nativeEvent.layout.y; }}>
        <Text style={[styles.sectionTitleInline, { color: themeColors.text }]} numberOfLines={1}>{listTitle}</Text>
        <Text style={[styles.sectionSub, { color: themeColors.textSecondary }]}>{savedOnly ? (savedList ? `${savedList.length} saved` : 'Loading…') : loading || reloading ? 'Updating…' : `${total || packages.length} found`}</Text>
      </View>
      <View onLayout={(e) => { chipsY.current = e.nativeEvent.layout.y; updateBar(lastY.current); }}>
        {filterChips(false)}
      </View>
      {loading ? (
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          <RowSkeleton /><RowSkeleton />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: C.page }]}>
      {/* White icons over the header photo; the theme's once the slim bar takes over. */}
      <StatusBar style={browseTab !== 'departures' && !compact ? 'light' : isDarkMode ? 'light' : 'dark'} />
      {browseTab === 'departures' ? (
        <View style={{ flex: 1, paddingTop: insets.top }}>
          {departuresTop}
          <GroupDeparturesTab
            onOpenPackage={(pkg, dateISO) =>
              router.push({
                pathname: `/packages/${encodeURIComponent(pkg._id)}`,
                params: dateISO ? { date: dateISO } : {},
              } as any)
            }
          />
        </View>
      ) : (
        <FlashList
          ref={listRef}
          // FlashList keeps a visible card in place when the data changes, which
          // jumps the page (silently) when a search or the saved view swaps the
          // list. New pages only ever add to the end, so it isn't needed here.
          maintainVisibleContentPosition={{ disabled: true }}
          data={loading ? [] : listRows}
          extraData={picks}
          keyExtractor={(item) => item._id}
          getItemType={(item) => (item._id === '__deals' ? item._id : 'pkg')}
          renderItem={({ item }) => item._id === '__deals' ? (
            <View style={{ paddingTop: 12, paddingBottom: 24 }}>
              <View style={[styles.sectionHead, { marginTop: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitleInline, { color: themeColors.text }]}>Leaving soon, lowest prices</Text>
                  <Text style={[styles.sectionSub, { color: themeColors.textSecondary }]}>Last-minute deals</Text>
                </View>
              </View>
              <ScrollView
                horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
                contentContainerStyle={{ paddingHorizontal: RAIL_PAD, gap: RAIL_GAP, paddingBottom: 6 }}
                ref={dealSnap.setRef}
                {...dealSnap.props}
              >
                {dealList.map((pkg) => <DealTile key={`d-${pkg._id}`} pkg={pkg} onPress={() => open(pkg)} />)}
              </ScrollView>
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
              {/* Open by _id, not slug: some slugs collide with empty duplicates. */}
              <PackageRow pkg={item} cover={covers.get(item._id)} onPress={() => open(item as HolidayPackage)} compareOn={picks.includes(item._id)} onCompare={() => onCompare(item._id)} />
            </View>
          )}
          ListHeaderComponent={browseHeader}
          onScroll={(e: any) => updateBar(e.nativeEvent.contentOffset.y)}
          onScrollEndDrag={(e: any) => updateBar(e.nativeEvent.contentOffset.y)}
          onMomentumScrollEnd={(e: any) => updateBar(e.nativeEvent.contentOffset.y)}
          onLayout={(e: any) => { viewH.current = e.nativeEvent.layout.height; }}
          // A search or filter can shorten the list; Android then moves it up
          // without any scroll event, so check the bar again here too.
          onContentSizeChange={(_w: number, h: number) => {
            const maxY = Math.max(0, h - viewH.current);
            updateBar(Math.min(lastY.current, maxY));
          }}
          scrollEventThrottle={16}
          // Tapping a suggestion works with the keyboard up; a scroll puts it away.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.loadingBox}><ActivityIndicator color={BLUE} /></View>
            ) : !loading && packages.length > 0 && packages.length >= total ? (
              <Text style={[styles.sectionSub, { color: themeColors.textTertiary, textAlign: 'center', paddingVertical: 12 }]}>
                You've seen all {packages.length} packages
              </Text>
            ) : null
          }
          ListEmptyComponent={
            loading || (savedOnly && !savedList) ? null : (
              <View style={styles.empty}>
                <Ionicons name="search-outline" size={40} color={themeColors.textTertiary} />
                <Text style={[styles.emptyTitle, { color: themeColors.text }]}>{emptyTitle}</Text>
                <Text style={[styles.emptySub, { color: themeColors.textSecondary }]}>
                  {budOn || durOn ? 'Try a bigger budget or a different trip length.' : 'Try another place or clear your choices.'}
                </Text>
                <Pressable
                  onPress={() => {
                    setSearch(''); setActiveCategory('all'); setScope('all'); setFilters({}); setSort('rating');
                    // Start again from the top: the top bar only updates on scroll.
                    listRef.current?.scrollToOffset({ offset: 0, animated: false });
                    updateBar(0);
                  }}
                  style={[styles.emptyBtn, { backgroundColor: bookColors(isDarkMode).bg }]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.emptyBtnText, { color: bookColors(isDarkMode).fg }]}>Clear filters</Text>
                </Pressable>
              </View>
            )
          }
          contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeColors.text} progressViewOffset={insets.top + 40} />}
        />
      )}

      {/* Solid strip behind the clock and battery so the page never scrolls under them. */}
      {/* Not while the header photo is on screen: it sits under the clock. */}
      {browseTab !== 'departures' && compact ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: C.page }} />
      ) : null}
      {compact && browseTab !== 'departures' ? (
        <View style={[styles.pinnedSort, { paddingTop: insets.top + 6, backgroundColor: C.page, borderBottomColor: C.line }]}>
          <View style={styles.slimBar}>
            <Pressable onPress={() => goBack()} style={[styles.roundBtn, styles.roundSlim, { backgroundColor: C.card, borderColor: C.line }]} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
              <Ionicons name="chevron-back" size={20} color={themeColors.text} />
            </Pressable>
            <View style={{ flex: 1 }}>{searchBox(true)}</View>
          </View>
          {suggestBox('slim')}
          {/* The switch sticks as soon as the bar does, so the in-page one is
              never seen half-cut under it; the chips join at their own row. */}
          <View
            style={[styles.sortRow, styles.sortRowPinned]}
            onLayout={(e) => { barRow.current = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
          >{sortChips}</View>
          {pinSort ? filterChips(true) : null}
        </View>
      ) : null}
      {picks.length > 0 && browseTab !== 'departures' ? (
        <View style={[styles.compareBar, { bottom: insets.bottom + 12, backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          <Pressable onPress={clearCompare} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear compare">
            <Ionicons name="close-circle" size={22} color={themeColors.textTertiary} />
          </Pressable>
          <Text style={[styles.compareText, { color: themeColors.text }]} numberOfLines={1}>
            {picks.length === 1 ? 'Pick one more to compare' : `${picks.length} packages picked`}
          </Text>
          <Pressable
            onPress={() => router.push({ pathname: '/packages/compare', params: { ids: picks.join(',') } } as any)}
            disabled={picks.length < 2}
            style={[styles.compareBtn, picks.length < 2 && { opacity: 0.45 }]}
            accessibilityRole="button"
          >
            <Text style={styles.compareBtnText}>Compare</Text>
          </Pressable>
        </View>
      ) : null}
      <Modal visible={pickOpen != null} transparent animationType="fade" onRequestClose={() => setPickOpen(null)}>
        <Pressable style={styles.sheetScrim} onPress={() => setPickOpen(null)} accessibilityLabel="Close">
          <Pressable style={[styles.sheet, { backgroundColor: C.card, paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.sheetGrab} />
            <Text style={[styles.sheetTitle, { color: themeColors.text }]}>{pickOpen === 'duration' ? 'How many nights?' : 'Budget per person'}</Text>
            {[{ label: pickOpen === 'duration' ? 'Any length' : 'Any budget' } as { label: string; min?: number; max?: number }, ...pickRows].map((o, k) => {
              const isDur = pickOpen === 'duration';
              const on = k === 0
                ? (isDur ? !durOn : !budOn)
                : isDur ? filters.minNights === o.min && filters.maxNights === o.max : filters.minBudget === o.min && filters.maxBudget === o.max;
              return (
                <Pressable
                  key={o.label}
                  onPress={() => {
                    setFilters((f) => (isDur ? { ...f, minNights: o.min, maxNights: o.max } : { ...f, minBudget: o.min, maxBudget: o.max }));
                    setPickOpen(null);
                  }}
                  style={[styles.sheetRow, { borderBottomColor: C.line }]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.sheetRowText, { color: themeColors.text, fontFamily: on ? fonts.extrabold : fonts.medium }]}>{o.label}</Text>
                  {on ? <Ionicons name="checkmark-circle" size={22} color={bookColors(isDarkMode).bg} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={partyOpen} transparent animationType="fade" onRequestClose={() => setPartyOpen(false)}>
        <Pressable style={styles.sheetScrim} onPress={() => setPartyOpen(false)} accessibilityLabel="Close">
          <Pressable style={[styles.sheet, { backgroundColor: C.card, paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.sheetGrab} />
            <Text style={[styles.sheetTitle, { color: themeColors.text }]}>How many are going?</Text>
            <Text style={[styles.partyHint, { color: themeColors.textSecondary }]}>Prices on the cards stay per person. Booking starts with this many, and you can change it at checkout.</Text>
            <View style={styles.partyGrid}>
              {Array.from({ length: MAX_PARTY }, (_, i) => i + 1).map((n) => {
                const on = party === n;
                const bk = bookColors(isDarkMode);
                return (
                  <Pressable
                    key={n}
                    onPress={() => { setParty(n); setPartyOpen(false); }}
                    style={[styles.partyCell, { borderColor: on ? bk.bg : C.line, backgroundColor: on ? bk.bg : 'transparent' }]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${n} ${n === 1 ? 'person' : 'people'}`}
                  >
                    <Text style={[styles.partyNum, { color: on ? bk.fg : themeColors.text }]}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={sortOpen} transparent animationType="fade" onRequestClose={() => setSortOpen(false)}>
        <Pressable style={styles.sheetScrim} onPress={() => setSortOpen(false)} accessibilityLabel="Close sort">
          <Pressable style={[styles.sheet, { backgroundColor: C.card, paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.sheetGrab} />
            <Text style={[styles.sheetTitle, { color: themeColors.text }]}>Sort by</Text>
            {SORTS.map((so) => {
              const on = sort === so.key;
              return (
                <Pressable key={so.key} onPress={() => { setSort(so.key); setSortOpen(false); }} style={[styles.sheetRow, { borderBottomColor: C.line }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Text style={[styles.sheetRowText, { color: themeColors.text, fontFamily: on ? fonts.extrabold : fonts.medium }]}>{so.label}</Text>
                  {on ? <Ionicons name="checkmark-circle" size={22} color={bookColors(isDarkMode).bg} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
      <PackageFilterSheet
        open={filterOpen}
        facets={facets}
        value={filters}
        resultCount={total || packages.length}
        onClose={() => setFilterOpen(false)}
        onApply={(f) => setFilters(f)}
        sorts={SORTS}
        sort={sort}
        onSort={setSort}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  compareBar: {
    position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderRadius: 18, paddingLeft: 14, paddingRight: 8, paddingVertical: 8,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  compareText: { flex: 1, fontSize: 14, fontWeight: '700' },
  compareBtn: { backgroundColor: BLUE, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
  compareBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },
  slimTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  roundBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  slimTitle: { fontSize: 22, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  slimSub: { fontSize: 13, fontFamily: fonts.medium, marginTop: 1 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 2, marginBottom: 12,
    borderRadius: 999, borderWidth: 1, paddingLeft: 18, paddingRight: 16, height: 54,
    shadowColor: '#0f172a', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  searchSlim: { height: 46, marginHorizontal: 0, marginTop: 0, marginBottom: 0, paddingLeft: 14, paddingRight: 14, shadowOpacity: 0, elevation: 0 },
  searchFilterSlim: { width: 38, height: 38, borderRadius: 19 },
  slimBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  roundSlim: { width: 42, height: 42, borderRadius: 21 },
  sortRowPinned: { paddingTop: 10, paddingBottom: 10 },
  chipDivider: { width: 1, height: 24, marginHorizontal: 2 },
  suggest: { marginHorizontal: 16, marginTop: -4, marginBottom: 12, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  suggestSlim: { marginTop: 8, marginBottom: 2 },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48 },
  suggestText: { flex: 1, fontSize: 15.5, fontFamily: fonts.medium },
  searchField: { flex: 1, fontSize: 15.5, fontFamily: fonts.semibold, paddingVertical: 0 },
  searchFilter: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  filterDot: { position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: '#f97316', borderWidth: 2 },
  trendHead: { paddingHorizontal: 16, marginTop: 16, marginBottom: 8 },
  filterRow: { flexGrow: 1, paddingHorizontal: 16, gap: 8, paddingBottom: 12, alignItems: 'center' },
  filterRowPinned: { paddingBottom: 10 },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 28, paddingBottom: 40, gap: 8 },
  emptyTitle: { fontSize: 18, lineHeight: 24, fontFamily: fonts.extrabold, textAlign: 'center', marginTop: 4 },
  emptySub: { fontSize: 14, lineHeight: 20, fontFamily: fonts.medium, textAlign: 'center' },
  emptyBtn: { marginTop: 10, height: 46, paddingHorizontal: 26, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontSize: 15, fontFamily: fonts.bold },
  listHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, marginTop: 16, marginBottom: 10 },
  expert: {
    position: 'absolute', right: 16, height: 52, borderRadius: 26, paddingLeft: 8, paddingRight: 18,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    shadowColor: '#0f172a', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  expertSmall: { paddingRight: 8 },
  expertIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' },
  expertText: { fontSize: 15, fontFamily: fonts.extrabold },
  sheetScrim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10 },
  sheetGrab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D4D4D4', marginBottom: 12 },
  partyHint: { fontSize: 13.5, fontFamily: fonts.medium, marginTop: -4, marginBottom: 14 },
  partyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  partyCell: { width: '17.4%', aspectRatio: 1, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  partyNum: { fontSize: 18, fontFamily: fonts.extrabold },
  sheetTitle: { fontSize: 18, fontFamily: fonts.extrabold, marginBottom: 4 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetRowText: { fontSize: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topBarTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    height: 44,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
  },

  // Hero
  hero: { paddingBottom: 18, backgroundColor: '#0b2a4a', overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  heroBack: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)' },
  heroBadgeText: { color: '#FBBF24', fontSize: 10.5, fontWeight: '900', letterSpacing: 1.4 },
  heroBody: { paddingHorizontal: 18, paddingTop: 26 },
  heroTitle: { color: '#fff', fontSize: 32, fontWeight: '900', letterSpacing: -1, lineHeight: 37 },
  heroSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13.5, marginTop: 8 },
  heroSearch: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: spacing.md,
    height: 52, marginTop: 18, marginHorizontal: 16,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  heroSearchInput: { flex: 1, fontSize: fontSize.md, color: '#111827' },

  // India / International scope
  tabStrip: {
    flexDirection: 'row', marginHorizontal: 16, marginTop: -22, borderRadius: 18, borderWidth: 1, padding: 5, gap: 5,
    shadowColor: '#0f172a', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 14 },
  tabBtnOn: { backgroundColor: BLUE },
  pinnedSort: { position: 'absolute', top: 0, left: 0, right: 0, paddingBottom: 0, borderBottomWidth: StyleSheet.hairlineWidth, elevation: 4, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  quickRow: { gap: 8, paddingHorizontal: 16, marginTop: 14 },
  quickChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  quickText: { fontSize: 13, fontWeight: '700' },
  destTile: { width: 132, height: 150, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 11, backgroundColor: '#e5e7eb' },
  destName: { color: '#fff', fontSize: 16, fontWeight: '900' },
  destFrom: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '700', marginTop: 2 },
  tabText: { fontSize: 14, fontWeight: '800' },
  scopeRow: { flexDirection: 'row', marginHorizontal: 16, marginTop: 16, borderRadius: 999, borderWidth: 1, padding: 4, gap: 4 },
  scopePill: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999 },
  scopePillOn: { backgroundColor: 'rgba(249, 115, 22,0.1)' },
  scopePillText: { fontSize: 13, fontWeight: '800' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, marginTop: 26, marginBottom: 12 },
  sectionIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sectionTitleInline: { fontSize: 20, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  sectionSub: { fontSize: 13, fontFamily: fonts.medium, marginTop: 1 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.5)' },
  dotOn: { width: 18, backgroundColor: BLUE },
  loadingBox: { paddingVertical: 40, alignItems: 'center' },

  categoryRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    alignItems: 'center', // keep chips content-height (else they stretch to tall ovals)
  },
  sortRow: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4 },
  seg: { flexDirection: 'row', borderRadius: 999, padding: 4, borderWidth: 1 },
  segBtn: { flex: 1, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14, fontFamily: fonts.bold },
  sortChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, alignSelf: 'center' },
  filterChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortChipText: { fontSize: fontSize.xs, fontWeight: fontWeight.bold },
  dealsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xl, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  // A horizontal chip rail must not grow to fill vertical space, or its chips
  // stretch into tall ovals. flexGrow:0 keeps it at content height.
  chipRail: { flexGrow: 0, flexShrink: 0 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catChipActive: {
    backgroundColor: packageColors.primary[500],
    borderColor: packageColors.primary[500],
  },
  catChipText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: colors.textSecondary,
  },
  catChipTextActive: { color: '#fff' },

  featuredSection: { paddingTop: spacing.md },
  sectionTitle: {
    fontSize: 20,
    fontFamily: fonts.extrabold,
    letterSpacing: -0.4,
    color: colors.text,
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 14,
  },

  // Featured horizontal card
  featCardWrap: { width: 280 },
  featCard: {
    height: 180,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    backgroundColor: colors.gray[200],
  },
  featImage: { ...StyleSheet.absoluteFillObject },
  featOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '70%',
  },
  featContent: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    gap: spacing.xs,
  },
  featTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: '#fff',
    marginTop: spacing.xs,
  },
  featPrice: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, color: '#fff' },
  featPriceMeta: { fontSize: fontSize.xs, fontWeight: fontWeight.normal, color: 'rgba(255,255,255,0.8)' },

  // Vertical list card
  cardWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  card: { padding: 0, overflow: 'hidden', ...shadow.sm },
  cardImageWrap: {
    position: 'relative',
    width: '100%',
    height: 180,
    backgroundColor: colors.gray[200],
  },
  cardImage: { width: '100%', height: '100%' },
  offBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    backgroundColor: colors.success,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  offText: { color: '#fff', fontSize: fontSize.xs, fontWeight: fontWeight.bold },
  featuredBadge: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: packageColors.primary[500],
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  featuredText: { color: '#fff', fontSize: fontSize.xs, fontWeight: fontWeight.bold },
  cardBody: { padding: spacing.lg, gap: 6 },
  cardTitle: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, color: colors.text, marginBottom: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaText: { fontSize: fontSize.sm, color: colors.textSecondary },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  priceLabel: { fontSize: fontSize.xs, color: colors.textTertiary },
  priceValue: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, color: packageColors.primary[600] },
  mrpText: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
    fontWeight: fontWeight.normal,
    textDecorationLine: 'line-through',
  },
  priceCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: packageColors.primary[500],
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
  },
  priceCtaText: { color: '#fff', fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});

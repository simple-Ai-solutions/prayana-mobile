import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Keyboard,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts, useTheme } from '@prayana/shared-ui';
import { makeAPICall } from '@prayana/shared-services';
import { sizedImageUrl } from '../../lib/imageUrl';
import { searchBookables, cachedBookables, warmSearch, hasBookables, EMPTY_RESULTS, type BookItem, type BookResults } from '../../lib/bookSearch';
import { resolveImageUrl } from '@prayana/shared-utils';
import { goBack } from '../../lib/goBack';

// ============================================================
// CONFIG (matching web SEARCH_CONFIG)
// ============================================================
const DEBOUNCE_MS = 200;
const MIN_QUERY_LENGTH = 2;
const MAX_SUGGESTIONS = 8;
const OSM_CACHE_DURATION = 5 * 60 * 1000; // 5 min
const DB_CACHE_DURATION = 10 * 60 * 1000; // 10 min
const RECENT_SEARCHES_KEY = 'prayana_recent_searches';

// ============================================================
// TYPES
// ============================================================
interface Suggestion {
  id: string;
  text: string;
  shortName: string;
  subtitle?: string;
  type: 'destination' | 'place' | 'recent';
  source: 'osm' | 'database' | 'recent';
  image?: string | null;
  rating?: number;
  coordinates?: { lat: number; lng: number };
  confidence?: number;
}

// ============================================================
// CLIENT-SIDE CACHE (matching web's caching approach)
// ============================================================
const osmCache = new Map<string, { data: Suggestion[]; ts: number }>();
const dbCache = new Map<string, { data: Suggestion[]; ts: number }>();

function getCached(cache: Map<string, any>, key: string, maxAge: number) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.ts < maxAge) return entry.data;
  return null;
}

// ============================================================
// OSM NOMINATIM SEARCH (matching web osmUtils.js)
// Free, no API key, returns city/region-level results
// ============================================================
async function searchOSM(query: string): Promise<Suggestion[]> {
  const cacheKey = query.toLowerCase().trim();
  const cached = getCached(osmCache, cacheKey, OSM_CACHE_DURATION);
  if (cached) return cached;

  try {
    const params = new URLSearchParams({
      q: query,
      format: 'json',
      limit: '6',
      addressdetails: '1',
      dedupe: '1',
    });
    const url = `https://nominatim.openstreetmap.org/search?${params}`;
    // Nominatim sometimes never answers; without a time limit the screen
    // said "Searching…" for ever ("bungee jumping", 2026-12-13).
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'PrayanaAI/1.0 (travel planning app)' },
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
    const data = await res.json();

    const results: Suggestion[] = data.map((item: any, idx: number) => {
      const addr = item.address || {};
      const country = addr.country || '';
      const state = addr.state || '';
      const city = item.name || addr.city || addr.town || '';
      return {
        id: `osm-${item.osm_id || idx}`,
        text: item.display_name,
        shortName: city || item.name,
        subtitle: [state, country].filter(Boolean).join(', '),
        type: 'destination' as const,
        source: 'osm' as const,
        coordinates: { lat: parseFloat(item.lat), lng: parseFloat(item.lon) },
        confidence: item.importance || 0.5,
      };
    });

    osmCache.set(cacheKey, { data: results, ts: Date.now() });
    return results;
  } catch (err: any) {
    console.warn('[Search] OSM failed:', err.message);
    return [];
  }
}

// ============================================================
// DB AUTOCOMPLETE (fast, returns places within destinations)
// ============================================================
async function searchDB(query: string): Promise<Suggestion[]> {
  const cacheKey = query.toLowerCase().trim();
  const cached = getCached(dbCache, cacheKey, DB_CACHE_DURATION);
  if (cached) return cached;

  try {
    const res = await makeAPICall(`/destinations/global-autocomplete?q=${encodeURIComponent(query)}&limit=${MAX_SUGGESTIONS}`);
    const items = res?.data || res?.suggestions || (Array.isArray(res) ? res : []);

    const results: Suggestion[] = items.map((item: any, idx: number) => ({
      id: `db-${item._id || item.text || idx}`,
      text: item.text || item.name,
      shortName: item.shortName || item.text || item.name,
      subtitle: item.location || '',
      type: 'place' as const,
      source: 'database' as const,
      image: resolveImageUrl(item.image) || null,
      rating: item.rating,
    }));

    dbCache.set(cacheKey, { data: results, ts: Date.now() });
    return results;
  } catch (err: any) {
    console.warn('[Search] DB autocomplete failed:', err.message);
    return [];
  }
}

// ============================================================
// SHOWN BEFORE TYPING
// ============================================================
// Shortcuts to what we sell, and searches that really find something.
const SHORTCUTS: { label: string; icon: keyof typeof Ionicons.glyphMap; route: string }[] = [
  { label: 'Holidays', icon: 'briefcase-outline', route: '/packages' },
  { label: 'Treks', icon: 'trail-sign-outline', route: '/experiences/trekking' },
  { label: 'Monuments', icon: 'business-outline', route: '/monuments' },
  { label: 'eSIM', icon: 'cellular-outline', route: '/esim' },
];
const PEOPLE_SEARCH = ['Kedarnath', 'Bali packages', 'Kodachadri trek', 'Taj Mahal', 'eSIM for Dubai', 'Bungee jumping'];

const ISHA = 'https://prayanaai.com/mascot/isha-wave.png';

/** ₹ with Indian grouping: 125000 → ₹1,25,000. */
export function rupees(n: number): string {
  const x = String(Math.round(n));
  const last3 = x.slice(-3);
  const rest = x.slice(0, -3);
  return '₹' + (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last3;
}

// ============================================================
// MAIN SEARCH SCREEN — black and white (2026-12-13)
// ============================================================
export default function SearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const { themeColors, isDarkMode } = useTheme();
  const inputRef = useRef<TextInput>(null);

  // One look: black on white, white on black in dark mode.
  const ink = isDarkMode ? '#FFFFFF' : '#111111';
  const onInk = isDarkMode ? '#111111' : '#FFFFFF';
  const card = isDarkMode ? '#17171A' : '#FFFFFF';
  const line = isDarkMode ? 'rgba(255,255,255,0.12)' : '#E4E4E7';
  const soft = isDarkMode ? 'rgba(255,255,255,0.06)' : '#F4F4F5';
  const muted = themeColors.textSecondary;

  const [query, setQuery] = useState(params.q || '');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [book, setBook] = useState<BookResults>(EMPTY_RESULTS);
  const [bookLoading, setBookLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastOSMTime = useRef(0);
  const reqId = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem(RECENT_SEARCHES_KEY).then((val) => {
      if (val) try { setRecentSearches(JSON.parse(val)); } catch {}
    });
    const timer = setTimeout(() => inputRef.current?.focus(), 150);
    warmSearch();
    return () => clearTimeout(timer);
  }, []);

  // ============================================================
  // SEARCH: what we sell + places, side by side; each shows as it arrives
  // ============================================================
  const performSearch = useCallback(async (searchQuery: string) => {
    const trimmed = searchQuery.trim();
    const id = ++reqId.current;
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      setBook(EMPTY_RESULTS);
      setHasSearched(false);
      setPlacesLoading(false);
      setBookLoading(false);
      return;
    }
    setHasSearched(true);

    // Seen in the last few minutes: show it now, nothing to wait for.
    const known = cachedBookables(trimmed);
    setBook(known || EMPTY_RESULTS);
    setBookLoading(!known);
    if (!known) {
      searchBookables(trimmed, (partial) => { if (id === reqId.current) setBook(partial); })
        .catch(() => {})
        .finally(() => { if (id === reqId.current) setBookLoading(false); });
    }

    // Places: each source shows when it answers (the map is often first).
    setSuggestions([]);
    setPlacesLoading(true);
    const osmList: Suggestion[] = [];
    const dbList: Suggestion[] = [];
    const showPlaces = () => {
      if (id !== reqId.current) return;
      const seen = new Set<string>();
      const merged: Suggestion[] = [];
      for (const s of [...osmList.slice(0, 2), ...dbList.slice(0, 4)]) {
        const key = s.shortName.toLowerCase();
        if (!seen.has(key)) { seen.add(key); merged.push(s); }
      }
      setSuggestions(merged);
    };
    const shouldCallOSM = Date.now() - lastOSMTime.current >= 1000; // Nominatim: 1 request a second
    const osmJob = (shouldCallOSM
      ? searchOSM(trimmed).then((r) => { lastOSMTime.current = Date.now(); return r; })
      : Promise.resolve(getCached(osmCache, trimmed.toLowerCase(), OSM_CACHE_DURATION) || [])
    ).then((r: Suggestion[]) => { osmList.push(...r); showPlaces(); }).catch(() => {});
    const dbJob = searchDB(trimmed).then((r) => { dbList.push(...r); showPlaces(); }).catch(() => {});
    await Promise.allSettled([osmJob, dbJob]);
    if (id === reqId.current) setPlacesLoading(false);
  }, []);

  useEffect(() => {
    if (params.q) {
      setQuery(params.q);
      performSearch(params.q);
    }
  }, [params.q]);

  const handleQueryChange = useCallback((text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (text.trim().length < MIN_QUERY_LENGTH) {
      performSearch('');
      return;
    }
    debounceRef.current = setTimeout(() => performSearch(text), DEBOUNCE_MS);
  }, [performSearch]);

  // ============================================================
  // NAVIGATION
  // ============================================================
  const saveRecent = useCallback(async (term: string) => {
    const t = term.trim();
    if (!t) return;
    setRecentSearches((prev) => {
      const updated = [t, ...prev.filter((s) => s.toLowerCase() !== t.toLowerCase())].slice(0, 10);
      AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const isNavigatingRef = useRef(false);
  const go = useCallback((href: any) => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    setTimeout(() => { isNavigatingRef.current = false; }, 1500);
    Keyboard.dismiss();
    if (query.trim()) saveRecent(query);
    router.push(href);
  }, [router, query, saveRecent]);

  const handlePlacePress = useCallback((s: Suggestion) => {
    const name = s.shortName || s.text;
    if (s.source === 'osm') {
      go(`/destination/${encodeURIComponent(name)}`);
    } else {
      const locationPart = s.subtitle?.split(',')[0]?.trim() || name;
      const preview = JSON.stringify({ name, rating: s.rating || null, image: s.image || '' });
      go({ pathname: '/destination/[location]/[place]', params: { location: locationPart, place: name, preview } });
    }
  }, [go]);

  const askIsha = useCallback((text: string) => {
    go({ pathname: '/chat', params: { initialMessage: text, context: 'home' } });
  }, [go]);

  // Search here, in place: chips and recent searches fill the box.
  const searchFor = useCallback((term: string) => {
    setQuery(term);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    saveRecent(term);
    performSearch(term);
  }, [performSearch, saveRecent]);

  const handleSubmit = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const t = query.trim();
    if (!t) return;
    Keyboard.dismiss();
    saveRecent(t);
    performSearch(t);
  }, [query, saveRecent, performSearch]);

  const handleClear = useCallback(() => {
    setQuery('');
    performSearch('');
    inputRef.current?.focus();
  }, [performSearch]);

  const clearRecentSearches = useCallback(async () => {
    setRecentSearches([]);
    AsyncStorage.removeItem(RECENT_SEARCHES_KEY);
  }, []);

  // ============================================================
  // PIECES
  // ============================================================
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: muted }]}>{title}</Text>
      {children}
    </View>
  );

  const ItemRow = ({ item, icon }: { item: BookItem; icon: keyof typeof Ionicons.glyphMap }) => (
    <Pressable
      onPress={() => go(item.href)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${item.price ? `, from ${rupees(item.price)}` : ''}`}
      style={({ pressed }) => [styles.itemRow, { backgroundColor: card, borderColor: line }, pressed && { opacity: 0.8 }]}
    >
      {item.image ? (
        <Image source={{ uri: sizedImageUrl(item.image, 160) }} style={styles.itemImg} contentFit="cover" transition={150} cachePolicy="memory-disk" />
      ) : (
        <View style={[styles.itemImg, styles.iconBox, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={22} color={ink} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemTitle, { color: themeColors.text }]} numberOfLines={2}>{item.title}</Text>
        {item.sub ? <Text style={[styles.itemSub, { color: muted }]} numberOfLines={1}>{item.sub}</Text> : null}
        {item.price ? <Text style={[styles.itemPrice, { color: ink }]}>from {rupees(item.price)}</Text> : null}
      </View>
    </Pressable>
  );

  const SeeAll = ({ label, href }: { label: string; href: string }) => (
    <Pressable
      onPress={() => go(href)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.seeAll, { backgroundColor: ink }, pressed && { opacity: 0.85 }]}
    >
      <Text style={[styles.seeAllText, { color: onInk }]}>{label}</Text>
      <Ionicons name="arrow-forward" size={16} color={onInk} />
    </Pressable>
  );

  const IshaCard = ({ title, onPress }: { title: string; onPress: () => void }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.isha, { backgroundColor: ink }, pressed && { opacity: 0.9 }]}
    >
      <Image source={{ uri: ISHA }} style={styles.ishaImg} contentFit="contain" cachePolicy="memory-disk" />
      <View style={{ flex: 1 }}>
        <Text style={[styles.ishaTitle, { color: onInk }]} numberOfLines={2}>{title}</Text>
        <Text style={[styles.ishaSub, { color: onInk, opacity: 0.75 }]}>She can plan it and find what fits</Text>
      </View>
      <Ionicons name="arrow-forward" size={18} color={onInk} />
    </Pressable>
  );

  const Chip = ({ label, icon, onPress }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.chip, { backgroundColor: card, borderColor: line }, pressed && { opacity: 0.7 }]}
    >
      {icon ? <Ionicons name={icon} size={14} color={muted} /> : null}
      <Text style={[styles.chipText, { color: themeColors.text }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );

  // ============================================================
  // RESULTS
  // ============================================================
  const q = query.trim();
  const stillLoading = bookLoading || placesLoading;
  const anyBook = hasBookables(book);
  const nothing = !stillLoading && !anyBook && suggestions.length === 0;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const esimCard = book.esim ? (

        <Section title="ON PRAYANA · ESIM">
          <View style={[styles.esimCard, { backgroundColor: card, borderColor: line }]}>
            <View style={styles.esimHead}>
              <View style={[styles.iconBoxSm, { backgroundColor: soft }]}><Ionicons name="cellular-outline" size={20} color={ink} /></View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: themeColors.text }]}>{book.esim.name} eSIM</Text>
                <Text style={[styles.itemSub, { color: muted }]}>Works on arrival · no physical SIM</Text>
              </View>
            </View>
            <View style={styles.planRow}>
              {book.esim.plans.map((pl) => (
                <Pressable
                  key={pl.key}
                  onPress={() => go(pl.href)}
                  accessibilityRole="button"
                  accessibilityLabel={`${pl.data}${pl.days ? `, ${pl.days} days` : ''}, ${rupees(pl.price)}`}
                  style={({ pressed }) => [styles.plan, { borderColor: line }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[styles.planData, { color: themeColors.text }]}>{pl.data}</Text>
                  {pl.days ? <Text style={[styles.itemSub, { color: muted }]}>{pl.days} days</Text> : null}
                  <Text style={[styles.planPrice, { color: ink }]}>{rupees(pl.price)}</Text>
                </Pressable>
              ))}
            </View>
            <SeeAll label={`See all ${plural(book.esim.total, 'plan', 'plans')}`} href={book.esim.href} />
          </View>
        </Section>
  ) : null;

  const results = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
      {bookLoading && !anyBook ? (
        <View style={styles.section} accessibilityLabel="Searching">
          <View style={[styles.skelLine, { backgroundColor: soft, width: 150 }]} />
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.itemRow, { backgroundColor: card, borderColor: line }]}>
              <View style={[styles.itemImg, { backgroundColor: soft }]} />
              <View style={{ flex: 1, gap: 8 }}>
                <View style={[styles.skelLine, { backgroundColor: soft, width: '85%' }]} />
                <View style={[styles.skelLine, { backgroundColor: soft, width: '40%' }]} />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {book.esimAsked ? esimCard : null}

      {book.packages.items.length ? (
        <Section title="ON PRAYANA · HOLIDAY PACKAGES">
          {book.packages.items.map((it) => <ItemRow key={it.id} item={it} icon="briefcase-outline" />)}
          {book.packages.total > book.packages.items.length ? (
            <SeeAll label={`See all ${book.packages.total} packages`} href={book.packages.seeAll} />
          ) : null}
        </Section>
      ) : null}

      {book.activities.items.length ? (
        <Section title="ON PRAYANA · TREKS & THINGS TO DO">
          {book.activities.items.map((it) => <ItemRow key={it.id} item={it} icon="trail-sign-outline" />)}
          {book.activities.total > book.activities.items.length ? (
            <SeeAll label={`See all ${book.activities.total} things to do`} href={book.activities.seeAll} />
          ) : null}
        </Section>
      ) : null}

      {book.monuments.length ? (
        <Section title="ON PRAYANA · MONUMENT TICKETS">
          {book.monuments.map((it) => <ItemRow key={it.id} item={it} icon="business-outline" />)}
        </Section>
      ) : null}

      {!book.esimAsked ? esimCard : null}

      {suggestions.length ? (
        <Section title="PLACES">
          {suggestions.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => handlePlacePress(s)}
              accessibilityRole="button"
              accessibilityLabel={s.shortName}
              style={({ pressed }) => [styles.placeRow, pressed && { opacity: 0.6 }]}
            >
              {s.image ? (
                <Image source={{ uri: s.image }} style={styles.placeImg} contentFit="cover" transition={150} cachePolicy="memory-disk" />
              ) : (
                <View style={[styles.placeImg, styles.iconBox, { backgroundColor: soft }]}>
                  <Ionicons name="location-outline" size={18} color={ink} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.placeName, { color: themeColors.text }]} numberOfLines={1}>{s.shortName}</Text>
                {s.subtitle ? <Text style={[styles.itemSub, { color: muted }]} numberOfLines={1}>{s.subtitle}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={16} color={muted} />
            </Pressable>
          ))}
        </Section>
      ) : null}

      {nothing ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: soft }]}><Ionicons name="search-outline" size={28} color={ink} /></View>
          <Text style={[styles.emptyTitle, { color: themeColors.text }]}>Nothing to book for this yet</Text>
          <Text style={[styles.emptySub, { color: muted }]}>Isha can still help you plan it.</Text>
        </View>
      ) : null}

      {q && !stillLoading ? <IshaCard title={`Ask Isha about “${q}”`} onPress={() => askIsha(q)} /> : null}

      {nothing ? (
        <Section title="OR TRY">
          <View style={styles.chipWrap}>
            {SHORTCUTS.map((s) => <Chip key={s.label} label={s.label} icon={s.icon} onPress={() => go(s.route)} />)}
          </View>
        </Section>
      ) : null}
    </ScrollView>
  );

  // ============================================================
  // BEFORE TYPING
  // ============================================================
  const start = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
      {recentSearches.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={[styles.sectionTitle, { color: muted }]}>RECENT</Text>
            <Pressable onPress={clearRecentSearches} hitSlop={10} accessibilityRole="button">
              <Text style={[styles.clear, { color: ink }]}>Clear</Text>
            </Pressable>
          </View>
          <View style={styles.chipWrap}>
            {recentSearches.slice(0, 6).map((t) => <Chip key={t} label={t} icon="time-outline" onPress={() => searchFor(t)} />)}
          </View>
        </View>
      ) : null}

      <Section title="BOOK ON PRAYANA">
        <View style={styles.grid}>
          {SHORTCUTS.map((s) => (
            <Pressable
              key={s.label}
              onPress={() => go(s.route)}
              accessibilityRole="button"
              accessibilityLabel={s.label}
              style={({ pressed }) => [styles.shortcut, { backgroundColor: card, borderColor: line }, pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.iconBoxSm, { backgroundColor: soft }]}><Ionicons name={s.icon} size={20} color={ink} /></View>
              <Text style={[styles.shortcutText, { color: themeColors.text }]}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section title="PEOPLE SEARCH FOR">
        <View style={styles.chipWrap}>
          {PEOPLE_SEARCH.map((t) => <Chip key={t} label={t} onPress={() => searchFor(t)} />)}
        </View>
      </Section>

      <IshaCard title="Not sure what to search? Ask Isha" onPress={() => askIsha('')} />
    </ScrollView>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: line, backgroundColor: card }]}>
        <View style={[styles.searchBar, { backgroundColor: card, borderColor: ink }]}>
          <Ionicons name="search-outline" size={18} color={muted} />
          <TextInput
            ref={inputRef}
            style={[styles.searchInput, { color: themeColors.text }]}
            value={query}
            onChangeText={handleQueryChange}
            onSubmitEditing={handleSubmit}
            placeholder="Packages, treks, places, eSIM…"
            placeholderTextColor={muted}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            selectionColor={ink}
            accessibilityLabel="Search"
          />
          {query.length > 0 && (
            <Pressable onPress={handleClear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={muted} />
            </Pressable>
          )}
        </View>
        <Pressable onPress={() => { Keyboard.dismiss(); goBack(); }} hitSlop={8} style={styles.cancelBtn} accessibilityRole="button">
          <Text style={[styles.cancelText, { color: ink }]}>Cancel</Text>
        </Pressable>
      </View>
      {hasSearched ? results : start}
    </SafeAreaView>
  );
}

// ============================================================
// STYLES
// ============================================================
const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  searchBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, borderWidth: 1.5, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0, fontFamily: fonts.medium },
  cancelBtn: { paddingVertical: 8 },
  cancelText: { fontSize: 15, fontFamily: fonts.bold },

  body: { padding: 16, paddingBottom: 48, gap: 18 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 11.5, letterSpacing: 0.8, fontFamily: fonts.extrabold },
  clear: { fontSize: 13, fontFamily: fonts.bold },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, maxWidth: '100%' },
  chipText: { fontSize: 13.5, fontFamily: fonts.semibold, flexShrink: 1 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcut: { width: '48.5%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, borderWidth: 1 },
  shortcutText: { fontSize: 14.5, fontFamily: fonts.bold },
  iconBoxSm: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconBox: { alignItems: 'center', justifyContent: 'center' },

  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, borderWidth: 1 },
  itemImg: { width: 64, height: 64, borderRadius: 12 },
  itemTitle: { fontSize: 14, lineHeight: 19, fontFamily: fonts.bold },
  itemSub: { fontSize: 12, marginTop: 2, fontFamily: fonts.medium },
  itemPrice: { fontSize: 13.5, marginTop: 4, fontFamily: fonts.extrabold },

  seeAll: { height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  seeAllText: { fontSize: 14, fontFamily: fonts.bold },

  esimCard: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  esimHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  planRow: { flexDirection: 'row', gap: 8 },
  plan: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  planData: { fontSize: 15, fontFamily: fonts.extrabold },
  planPrice: { fontSize: 13.5, marginTop: 6, fontFamily: fonts.extrabold },

  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  placeImg: { width: 40, height: 40, borderRadius: 12 },
  placeName: { fontSize: 14.5, fontFamily: fonts.bold },

  isha: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingRight: 14, borderRadius: 18 },
  ishaImg: { width: 44, height: 44 },
  ishaTitle: { fontSize: 14, fontFamily: fonts.extrabold },
  ishaSub: { fontSize: 12, marginTop: 2, fontFamily: fonts.medium },

  skelLine: { height: 12, borderRadius: 6 },

  empty: { alignItems: 'center', paddingTop: 20, gap: 6 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 18, fontFamily: fonts.extrabold, textAlign: 'center' },
  emptySub: { fontSize: 14, fontFamily: fonts.medium, textAlign: 'center' },
});

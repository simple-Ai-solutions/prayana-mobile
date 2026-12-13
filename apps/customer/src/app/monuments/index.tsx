// /monuments — monument entry tickets. Your next visit (with its entry QR) at the
// top, then every ASI monument we can book, searchable. The list is the web's
// catalogue (lib/popularMonuments); prices there are the usual adult entry and
// the live price shows when booking. Book searches the ONDC sellers for that
// monument (/monuments/search), as the web's monument page does.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, Pressable, Keyboard, Linking, ActivityIndicator, useWindowDimensions, type ViewToken } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
// RN's own horizontal ScrollView won't scroll inside a stuck sticky header on Android.
import { ScrollView } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { ondcAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { goBack } from '../../lib/goBack';
import { saveTickets, loadTickets } from '../../lib/ticketCache';
import { bookColors } from '../../lib/bookButton';
import { POPULAR_MONUMENTS, placeLabel, fromPrice, monumentSlug, type Monument, type Nationality } from '../../lib/popularMonuments';
import { useMonumentImages, loadMonumentImages, prefetchMonumentPhotos, monumentPhoto } from '../../lib/monumentImages';
import { MONUMENT_COORDS } from '../../lib/monumentCoords';
import { nextVisit, ticketMonument, type MonumentTicket } from '../../lib/monumentTicket';
import { MonumentTicketCard } from '../../components/monuments/MonumentTicketCard';
import { MonumentsHero } from '../../components/monuments/MonumentsHero';
import { searchMonuments, searchPlaces, type PlaceHit } from '../../lib/monumentSearch';

const RECENT_KEY = 'monuments:recent';
const SUGGEST_MAX = 5;

const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Monuments with a photo first, then those with a price; walks and food tours last.
const ORDERED: Monument[] = POPULAR_MONUMENTS
  .map((m, i) => ({ m, i }))
  .sort((a, b) => {
    const rank = (m: Monument) => (m.categories.includes('experiences') ? 3 : m.image ? 0 : fromPrice(m, 'INDIAN') != null ? 1 : 2);
    return rank(a.m) - rank(b.m) || a.i - b.i;
  })
  .map((x) => x.m);

// Default view: the famous ones (a photo or a UNESCO listing), about 20.
const POPULAR = ORDERED.filter((m) => m.image || m.facts?.unesco);

// The face of each state's bubble: its best-known monument.
const STATE_FACE: Record<string, string> = {
  'Uttar Pradesh': 'Taj Mahal', Delhi: 'Red Fort', Karnataka: 'Group of Monuments, Hampi',
  Maharashtra: 'Ellora Caves', 'Madhya Pradesh': 'Sanchi Stupa', Rajasthan: 'Chittorgarh Fort',
  Gujarat: 'Rani ki Vav', Bihar: 'Nalanda University Ruins', Odisha: 'Sun Temple, Konark',
  'Tamil Nadu': 'Mamallapuram Monuments', Telangana: 'Charminar', Assam: 'Charaideo Moidams',
  'West Bengal': 'Bishnupur Temples', Goa: 'Fort Aguada', 'Himachal Pradesh': 'Kangra Fort',
  Ladakh: 'Leh Palace', 'Jammu & Kashmir': 'Avantiswami Temple', Haryana: 'Suraj Kund',
};
// Bubble labels have room for about 11 characters.
const SHORT_STATE: Record<string, string> = {
  'Uttar Pradesh': 'UP', 'Madhya Pradesh': 'MP', 'Himachal Pradesh': 'Himachal',
  'Jammu & Kashmir': 'J & K', 'West Bengal': 'W. Bengal',
};
// The swipeable "Top picks" at the top: the best-known sites, each its own photo.
const HERO = ['Taj Mahal', 'Red Fort', 'Qutub Minar', 'Group of Monuments, Hampi', 'Ellora Caves', 'Sun Temple, Konark', "Humayun's Tomb"]
  .map((n) => POPULAR_MONUMENTS.find((m) => m.name === n))
  .filter(Boolean) as Monument[];

type Filter = {
  id: string; label: string; count?: number; pick: () => Monument[];
  icon?: keyof typeof Ionicons.glyphMap; tint?: [string, string]; face?: Monument; short?: string;
};
const byState = ORDERED.reduce<Record<string, Monument[]>>((acc, m) => { (acc[m.state] ||= []).push(m); return acc; }, {});
const MUSEUMS = ORDERED.filter((m) => m.categories.includes('museums'));
// Popular, Museums, then every state, most monuments first, then All.
const FILTERS: Filter[] = [
  { id: 'popular', label: 'Popular', icon: 'star', tint: ['#FDBA74', '#F97316'], pick: () => POPULAR },
  // Sorted by distance once we have the phone's location (see MonumentsScreen).
  { id: 'near', label: 'Near me', icon: 'navigate', tint: ['#7DD3FC', '#2563EB'], pick: () => [] },
  { id: 'all', label: 'All', count: ORDERED.length, icon: 'grid', tint: ['#C4B5FD', '#7C3AED'], pick: () => ORDERED },
  ...Object.entries(byState)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([state, ms]) => ({
      id: `state:${state}`, label: state, short: SHORT_STATE[state], count: ms.length, pick: () => ms,
      face: ms.find((m) => m.name === STATE_FACE[state]) || ms.find((m) => !m.categories.includes('experiences')) || ms[0],
    })),
  { id: 'museums', label: 'Museums', count: MUSEUMS.length, icon: 'library', tint: ['#6EE7B7', '#059669'], pick: () => MUSEUMS },
];

const FACES = FILTERS.map((f) => f.face).filter(Boolean) as Monument[];

type Item = { kind: 'top' } | { kind: 'filters' } | { kind: 'empty' } | { kind: 'near' } | { kind: 'monument'; m: Monument };

/** Straight-line distance in km. */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const kmLabel = (km: number) => (km < 1 ? 'Under 1 km away' : km < 10 ? `${km.toFixed(1)} km away` : `${Math.round(km).toLocaleString('en-IN')} km away`);

/** "Closed Fri", a UNESCO year, or nothing: one short fact next to the price. */
function factOf(m: Monument): string | null {
  if (m.closed) return `Closed ${m.closed.slice(0, 3)}`;
  if (m.facts?.unesco) return 'UNESCO site';
  if (m.categories.includes('museums')) return 'Museum';
  return null;
}

export default function MonumentsScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const { user } = useAuth();
  const uid = (user as any)?.uid;
  const signedIn = !!uid && uid !== 'guest-user';
  const bk = bookColors(isDarkMode);
  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const cardBg = isDarkMode ? themeColors.surface : '#FFFFFF';

  // Your next visit, from the same list My tickets uses. Reloaded on focus so
  // a ticket booked a moment ago shows when you come back.
  const [visit, setVisit] = useState<MonumentTicket | null>(null);
  useFocusEffect(useCallback(() => {
    if (!signedIn) { setVisit(null); return; }
    let alive = true;
    // The saved copy first (works with no signal), then the server's list
    loadTickets<MonumentTicket>(uid).then((saved) => { if (alive && saved) setVisit((v) => v || nextVisit(saved.tickets)); });
    ondcAPI.getMyTickets()
      .then((res: any) => {
        if (!alive || !Array.isArray(res?.tickets)) return;
        setVisit(nextVisit(res.tickets));
        saveTickets(uid, res.tickets);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [signedIn, uid]));

  const [q, setQ] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filter, setFilter] = useState<string>('popular');
  const [nat, setNat] = useState<Nationality>('INDIAN');
  const searching = norm(q).length > 0;

  // Suggestions under the box while typing: open on focus, shut when the
  // keyboard goes away or a suggestion is picked.
  const [suggestOpen, setSuggestOpen] = useState(false);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => setSuggestOpen(false));
    return () => sub.remove();
  }, []);
  const [recent, setRecent] = useState<Monument[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(RECENT_KEY).then((raw) => {
      const names: string[] = raw ? JSON.parse(raw) : [];
      setRecent(names.map((n) => POPULAR_MONUMENTS.find((m) => m.name === n)).filter(Boolean) as Monument[]);
    }).catch(() => {});
  }, []);
  const remember = (m: Monument) => {
    const next = [m, ...recent.filter((r) => r.name !== m.name)].slice(0, 3);
    setRecent(next);
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next.map((r) => r.name))).catch(() => {});
  };

  // Near me: the phone's location, asked for only when the chip is tapped.
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [nearState, setNearState] = useState<'idle' | 'loading' | 'denied' | 'error'>('idle');
  const locate = useCallback(async () => {
    setNearState('loading');
    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted && perm.canAskAgain !== false) perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) { setNearState('denied'); return; }
      // A rough fix is enough to rank monuments by town; give up after 10 s
      // (weak GPS indoors) and offer Try again instead of spinning forever.
      const pos =
        (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 })) ||
        (await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000)),
        ]));
      setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setNearState('idle');
    } catch {
      setNearState('error');
    }
  }, []);
  const distanceOf = useCallback((m: Monument) => {
    const c = MONUMENT_COORDS[m.name];
    return here && c ? kmBetween(here, c) : null;
  }, [here]);

  const list = useMemo(() => {
    const n = norm(q);
    // Search looks through everything, whatever chip is on.
    if (n) return searchMonuments(ORDERED, q);
    if (filter === 'near') {
      if (!here) return [];
      return ORDERED
        .filter((m) => MONUMENT_COORDS[m.name] && !m.categories.includes('experiences'))
        .map((m) => ({ m, d: kmBetween(here, MONUMENT_COORDS[m.name]) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 20)
        .map((x) => x.m);
    }
    return FILTERS.find((f) => f.id === filter)?.pick() || POPULAR;
  }, [q, filter, here]);
  const places = useMemo(() => searchPlaces(ORDERED, q).filter((p) => p.count > 1), [q]);
  const suggestions = useMemo(() => {
    if (!searching) {
      const rest = HERO.filter((m) => !recent.some((r) => r.name === m.name));
      return [...recent, ...rest].slice(0, SUGGEST_MAX);
    }
    return list.slice(0, SUGGEST_MAX - Math.min(places.length, 1));
  }, [searching, list, places, recent]);
  const label = FILTERS.find((f) => f.id === filter)?.label || '';
  const listTitle = searching
    ? `${list.length} ${list.length === 1 ? 'match' : 'matches'}`
    : filter === 'popular' ? 'Popular monuments' : filter === 'near' ? 'Closest to you' : filter === 'all' ? 'All monuments' : label;

  // Photos only for the rows on screen.
  const [shown, setShown] = useState<Monument[]>(() => POPULAR.slice(0, 8));
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setShown(viewableItems.filter((v) => (v.item as Item).kind === 'monument').map((v) => (v.item as { m: Monument }).m));
  }).current;
  const visitMonument = visit ? ticketMonument(visit) : null;
  const imageFor = useMonumentImages(useMemo(
    () => [...(visitMonument ? [visitMonument] : []), ...HERO, ...FACES, ...shown, ...suggestions],
    [visitMonument, shown, suggestions],
  ));

  // Get ahead of the scroll: once the screen has settled, look up photos for
  // the whole list, and pull the next rows' thumbnails into the cache.
  useEffect(() => {
    const t = setTimeout(() => { loadMonumentImages(list, false); }, 600);
    return () => clearTimeout(t);
  }, [list]);
  // On-screen rows first, then the next 16.
  const firstShown = Math.max(0, shown.length ? list.indexOf(shown[0]) : 0);
  const lastShown = Math.max(firstShown, shown.length ? list.indexOf(shown[shown.length - 1]) : 0);
  const ahead = useMemo(() => list.slice(firstShown, lastShown + 16), [list, firstShown, lastShown]);
  const aheadPhotos = useMonumentImages(ahead);
  const aheadKey = Object.keys(aheadPhotos).join('|');
  useEffect(() => { prefetchMonumentPhotos(ahead, ROW_PHOTO); }, [ahead, aheadKey]);

  const book = (m: Monument) => {
    Keyboard.dismiss();
    router.push({ pathname: '/monuments/search', params: { name: m.query, city: m.searchCity || m.city, nationality: nat } } as any);
  };
  const openMonument = (m: Monument) => {
    Keyboard.dismiss();
    router.push(`/monuments/${monumentSlug(m)}` as any);
  };
  const searchSellers = () => {
    if (!q.trim()) return;
    Keyboard.dismiss();
    router.push({ pathname: '/monuments/search', params: { name: q.trim(), nationality: nat } } as any);
  };
  const listRef = useRef<FlatList<Item>>(null);
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const heroH = useRef(600);
  const [pastHero, setPastHero] = useState(false);
  // Lift the box to the top so the suggestions sit above the keyboard.
  const openSuggest = () => {
    setSuggestOpen(true);
    if (!pastHero) listRef.current?.scrollToOffset({ offset: heroH.current, animated: true });
  };
  const pickSuggestion = (m: Monument) => {
    remember(m);
    setSuggestOpen(false);
    openMonument(m);
  };
  const pickPlace = (p: PlaceHit) => {
    setQ(p.name);
    setSuggestOpen(false);
    Keyboard.dismiss();
  };
  const pick = (id: string) => {
    setFilter(id);
    if (q) setQ('');
    if (id === 'near' && !here) locate();
    // Back to the top of the list, keeping the filters in view.
    if (pastHero) listRef.current?.scrollToOffset({ offset: heroH.current, animated: true });
  };

  const top = (
    <View>
      <MonumentsHero
        picks={HERO}
        photoOf={(m) => imageFor[m.name]}
        nat={nat}
        cardBg={cardBg}
        topInset={insets.top}
        onBack={() => goBack()}
        onMyTickets={() => router.push('/monuments/my-tickets' as any)}
        onOpen={openMonument}
        paused={suggestOpen}
      />
      {visit ? (
        <View style={{ marginTop: 18 }}>
          <MonumentTicketCard t={visit} photo={visitMonument ? imageFor[visitMonument.name] : undefined} cardBg={cardBg} eyebrow="Next visit" />
        </View>
      ) : null}
    </View>
  );

  // Search and the chips stay pinned while the list scrolls.
  const filters = (
    <View style={[s.sticky, { backgroundColor: pageBg, paddingTop: pastHero ? insets.top + 8 : 12 }]}>
      {/* Lifted off the page with a soft shadow; outlined in the Book colour while typing. */}
      <View style={[s.search, { backgroundColor: cardBg, borderColor: searchFocused ? bk.bg : themeColors.border, shadowOpacity: isDarkMode ? 0.4 : 0.08 }]}>
        <TextInput
          value={q}
          onChangeText={(t) => { setQ(t); if (!suggestOpen) setSuggestOpen(true); }}
          placeholder="Search monument, city or state"
          placeholderTextColor={themeColors.textTertiary}
          style={[s.searchInput, { color: themeColors.text }]}
          returnKeyType="search"
          onFocus={() => { setSearchFocused(true); openSuggest(); }}
          onBlur={() => setSearchFocused(false)}
          onSubmitEditing={() => { setSuggestOpen(false); if (!list.length) searchSellers(); else Keyboard.dismiss(); }}
          autoCorrect={false}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Clear search" style={s.clear}>
            <Ionicons name="close-circle" size={19} color={themeColors.textTertiary} />
          </Pressable>
        ) : null}
        <View style={[s.searchBtn, { backgroundColor: bk.bg }]}>
          <Ionicons name="search" size={19} color={bk.fg} />
        </View>
      </View>

      {suggestOpen ? (
        <SuggestPanel
          q={q}
          places={places}
          monuments={suggestions}
          total={list.length}
          recentCount={searching ? 0 : recent.length}
          photoOf={(m) => imageFor[m.name]}
          nat={nat}
          cardBg={cardBg}
          onMonument={pickSuggestion}
          onPlace={pickPlace}
          onSeeAll={() => { setSuggestOpen(false); Keyboard.dismiss(); }}
          onSellers={() => { setSuggestOpen(false); searchSellers(); }}
        />
      ) : null}
      {suggestOpen ? null : (<>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipsScroll} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
        {FILTERS.filter((f) => f.id !== 'popular').map((f) => {
          const on = !searching && f.id === filter;
          const photo = f.face ? imageFor[f.face.name] : undefined;
          return (
            <Pressable
              key={f.id}
              // Tap the selected bubble again to go back to Popular (the default list).
              onPress={() => pick(on ? 'popular' : f.id)}
              style={({ pressed }) => [s.bubbleWrap, { opacity: pressed ? 0.8 : 1 }]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${f.label}${f.count ? `, ${f.count} places` : ''}`}
            >
              <View style={[s.ring, { borderColor: on ? bk.bg : 'transparent' }]}>
                <View style={[s.bubble, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
                  {f.icon && f.tint ? (
                    <LinearGradient colors={f.tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.bubbleFill}>
                      <Ionicons name={f.icon} size={24} color="#fff" />
                    </LinearGradient>
                  ) : photo ? (
                    <Image source={{ uri: monumentPhoto(photo, 64) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} cachePolicy="memory-disk" />
                  ) : (
                    <Text style={[s.bubbleInitial, { color: themeColors.textSecondary }]}>{f.label.slice(0, 1)}</Text>
                  )}
                </View>
                {f.count ? (
                  <View style={[s.bubbleCount, { backgroundColor: on ? bk.bg : cardBg, borderColor: pageBg }]}>
                    <Text style={[s.bubbleCountText, { color: on ? bk.fg : themeColors.text }]}>{f.count}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                style={[s.bubbleLabel, { color: on ? themeColors.text : themeColors.textSecondary, fontFamily: on ? fonts.bold : fonts.semibold }]}
                numberOfLines={1}
              >
                {f.short || f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={s.sectionRow}>
        <Text style={[s.section, { color: themeColors.text }]} numberOfLines={1}>{listTitle}</Text>
        <View style={[s.seg, { backgroundColor: isDarkMode ? '#232733' : '#E9E9E3' }]} accessibilityRole="radiogroup">
          {(['INDIAN', 'FOREIGN'] as Nationality[]).map((n) => {
            const on = nat === n;
            return (
              <Pressable
                key={n}
                onPress={() => setNat(n)}
                style={[s.segBtn, on && { backgroundColor: bk.bg }]}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={n === 'INDIAN' ? 'Prices for Indian visitors' : 'Prices for foreign visitors'}
              >
                <Text style={[s.segText, { color: on ? bk.fg : isDarkMode ? '#D1D5DB' : '#4B5563' }]}>{n === 'INDIAN' ? 'Indian' : 'Foreign'}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      </>)}
    </View>
  );

  const data: Item[] = useMemo(() => [
    { kind: 'top' },
    { kind: 'filters' },
    // While the suggestions are open they are the results; the list waits below.
    ...(suggestOpen ? [] : list.length
      ? list.map((m) => ({ kind: 'monument' as const, m }))
      : [{ kind: !searching && filter === 'near' ? ('near' as const) : ('empty' as const) }]),
  ], [list, searching, filter, suggestOpen]);

  return (
    <View style={[s.safe, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={(it) => (it.kind === 'monument' ? it.m.name : it.kind)}
        stickyHeaderIndices={[1]}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > heroH.current - insets.top - 4;
          if (past !== pastHero) setPastHero(past);
        }}
        scrollEventThrottle={32}
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 10 }}
        onScrollToIndexFailed={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        initialNumToRender={8}
        windowSize={11}
        maxToRenderPerBatch={10}
        // Room to lift the search box to the top even when the list is short.
        ListFooterComponent={suggestOpen ? <View style={{ height: winH }} /> : null}
        renderItem={({ item }) => {
          if (item.kind === 'top') return <View onLayout={(e) => { heroH.current = e.nativeEvent.layout.height; }}>{top}</View>;
          if (item.kind === 'filters') return filters;
          if (item.kind === 'near') {
            const denied = nearState === 'denied';
            return (
              <View style={s.empty}>
                {nearState === 'loading' ? <ActivityIndicator color={themeColors.text} /> : (
                  <Ionicons name={denied ? 'location-outline' : 'navigate-outline'} size={34} color={themeColors.textTertiary} />
                )}
                <Text style={[s.emptyTitle, { color: themeColors.text }]}>
                  {nearState === 'loading' ? 'Finding monuments near you…' : denied ? 'Location is off' : 'Couldn’t find your location'}
                </Text>
                {nearState !== 'loading' ? (
                  <>
                    <Text style={[s.emptyText, { color: themeColors.textSecondary }]}>
                      {denied ? 'Allow location for Prayana to see the closest monuments. Or pick a state above.' : 'Check that location is on, then try again.'}
                    </Text>
                    <Pressable
                      onPress={denied ? () => Linking.openSettings() : locate}
                      style={[s.emptyBtn, { backgroundColor: bk.bg }]}
                      accessibilityRole="button"
                    >
                      <Text style={[s.emptyBtnText, { color: bk.fg }]}>{denied ? 'Open settings' : 'Try again'}</Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
            );
          }
          if (item.kind === 'empty') {
            return (
              <View style={s.empty}>
                <Ionicons name="business-outline" size={34} color={themeColors.textTertiary} />
                <Text style={[s.emptyTitle, { color: themeColors.text }]}>Not in our list yet</Text>
                <Text style={[s.emptyText, { color: themeColors.textSecondary }]}>
                  We can still ask the ticket sellers for “{q.trim()}”.
                </Text>
                <Pressable onPress={searchSellers} style={[s.emptyBtn, { backgroundColor: bk.bg }]} accessibilityRole="button">
                  <Text style={[s.emptyBtnText, { color: bk.fg }]}>Search sellers</Text>
                </Pressable>
              </View>
            );
          }
          const km = filter === 'near' && !searching ? distanceOf(item.m) : null;
          return <MonumentRow m={item.m} nat={nat} km={km} photo={imageFor[item.m.name]} cardBg={cardBg} onOpen={() => openMonument(item.m)} onBook={() => book(item.m)} />;
        }}
      />
      {/* The page colour behind the status bar, so nothing scrolls under the clock. */}
      <View pointerEvents="none" style={[s.statusCover, { height: insets.top, backgroundColor: pageBg }]} />
    </View>
  );
}

/** The typed part of a name in bold: "Qu" + "tub Minar". */
function Marked({ text, q, color }: { text: string; q: string; color: string }) {
  const t = q.trim().toLowerCase();
  const i = t ? text.toLowerCase().indexOf(t) : -1;
  if (i < 0) return <Text style={[s.sgName, { color, fontFamily: fonts.bold }]} numberOfLines={1}>{text}</Text>;
  return (
    <Text style={[s.sgName, { color }]} numberOfLines={1}>
      {text.slice(0, i)}
      <Text style={{ fontFamily: fonts.extrabold }}>{text.slice(i, i + t.length)}</Text>
      {text.slice(i + t.length)}
    </Text>
  );
}

const SG_PHOTO = 46;

function SuggestPanel({ q, places, monuments, total, recentCount, photoOf, nat, cardBg, onMonument, onPlace, onSeeAll, onSellers }: {
  q: string; places: PlaceHit[]; monuments: Monument[]; total: number; recentCount: number;
  photoOf: (m: Monument) => string | undefined; nat: Nationality; cardBg: string;
  onMonument: (m: Monument) => void; onPlace: (p: PlaceHit) => void; onSeeAll: () => void; onSellers: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const typed = q.trim().length > 0;
  const soft = isDarkMode ? '#1F2937' : '#F1F1EC';
  const line = isDarkMode ? '#262B33' : '#EFEFEA';
  const heading = (t: string) => <Text style={[s.sgHead, { color: themeColors.textTertiary }]}>{t}</Text>;
  const shownPlaces = typed ? places.slice(0, 1) : [];

  const monumentRow = (m: Monument, i: number) => {
    const price = fromPrice(m, nat);
    const photo = photoOf(m);
    const isRecent = !typed && i < recentCount;
    return (
      <Pressable
        key={m.name}
        onPress={() => onMonument(m)}
        style={({ pressed }) => [s.sgRow, { backgroundColor: pressed ? soft : 'transparent' }]}
        accessibilityRole="button"
        accessibilityLabel={`${m.name}, ${placeLabel(m)}`}
      >
        <View style={[s.sgPhoto, { backgroundColor: soft }]}>
          {photo ? (
            <Image source={{ uri: monumentPhoto(photo, SG_PHOTO) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={100} cachePolicy="memory-disk" recyclingKey={m.name} />
          ) : (
            <Ionicons name="business-outline" size={20} color={themeColors.textTertiary} />
          )}
        </View>
        <View style={s.sgText}>
          <Marked text={m.name} q={q} color={themeColors.text} />
          <Text style={[s.sgSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
            {isRecent ? 'Recent · ' : ''}{placeLabel(m)}
          </Text>
        </View>
        {price != null ? <Text style={[s.sgPrice, { color: themeColors.text }]}>₹{price.toLocaleString('en-IN')}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={themeColors.textTertiary} />
      </Pressable>
    );
  };

  return (
    <View style={[s.sgCard, { backgroundColor: cardBg, shadowOpacity: isDarkMode ? 0.4 : 0.08 }]}>
      {!typed ? heading(recentCount ? 'Recent and popular' : 'Popular') : null}
      {shownPlaces.map((p) => (
        <Pressable
          key={`${p.kind}:${p.name}`}
          onPress={() => onPlace(p)}
          style={({ pressed }) => [s.sgRow, { backgroundColor: pressed ? soft : 'transparent' }]}
          accessibilityRole="button"
          accessibilityLabel={`All ${p.count} monuments in ${p.name}`}
        >
          <View style={[s.sgPhoto, s.sgIcon, { backgroundColor: soft }]}>
            <Ionicons name="location" size={20} color={themeColors.text} />
          </View>
          <View style={s.sgText}>
            <Marked text={p.name} q={q} color={themeColors.text} />
            <Text style={[s.sgSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
              {p.count} monuments{p.state && p.state !== p.name ? ` · ${p.state}` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={themeColors.textTertiary} />
        </Pressable>
      ))}
      {monuments.map(monumentRow)}
      {typed && total > monuments.length ? (
        <Pressable onPress={onSeeAll} style={[s.sgFoot, { borderTopColor: line }]} accessibilityRole="button">
          <Text style={[s.sgFootText, { color: themeColors.text }]}>See all {total} results</Text>
          <Ionicons name="arrow-forward" size={16} color={themeColors.text} />
        </Pressable>
      ) : null}
      {typed && !total ? (
        <Pressable onPress={onSellers} style={s.sgRow} accessibilityRole="button">
          <View style={[s.sgPhoto, s.sgIcon, { backgroundColor: soft }]}>
            <Ionicons name="search" size={19} color={themeColors.text} />
          </View>
          <View style={s.sgText}>
            <Text style={[s.sgName, { color: themeColors.text, fontFamily: fonts.bold }]} numberOfLines={1}>Ask ticket sellers for “{q.trim()}”</Text>
            <Text style={[s.sgSub, { color: themeColors.textSecondary }]} numberOfLines={1}>Not in our list yet</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={themeColors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const ROW_PHOTO = 88;

function MonumentRow({ m, nat, km, photo, cardBg, onOpen, onBook }: { m: Monument; nat: Nationality; km?: number | null; photo?: string; cardBg: string; onOpen: () => void; onBook: () => void }) {
  const { themeColors, isDarkMode } = useTheme();
  const bk = bookColors(isDarkMode);
  const price = fromPrice(m, nat);
  // Near me: the distance takes the fact's place.
  const fact = km != null ? kmLabel(km) : factOf(m);
  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [s.row, { backgroundColor: cardBg, opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${m.name}, ${placeLabel(m)}${price != null ? `, from ₹${price}` : ''}. See details`}
    >
      <View style={[s.rowPhoto, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
        {photo ? (
          <Image source={{ uri: monumentPhoto(photo, ROW_PHOTO) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={100} cachePolicy="memory-disk" recyclingKey={m.name} />
        ) : (
          <Ionicons name="business-outline" size={26} color={themeColors.textTertiary} />
        )}
      </View>
      <View style={s.rowText}>
        <Text style={[s.rowName, { color: themeColors.text }]} numberOfLines={2}>{m.name}</Text>
        <Text style={[s.rowPlace, { color: themeColors.textSecondary }]} numberOfLines={1}>{placeLabel(m)}</Text>
        {price != null || fact ? (
          <Text style={[s.rowMeta, { color: themeColors.textSecondary }]} numberOfLines={1}>
            {price != null ? <Text style={[s.rowPrice, { color: themeColors.text }]}>₹{price.toLocaleString('en-IN')}</Text> : null}
            {price != null && fact ? ' · ' : ''}
            {fact}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={onBook}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Book ${m.name}`}
        style={({ pressed }) => [s.bookBtn, { backgroundColor: bk.bg, opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={[s.bookText, { color: bk.fg }]}>Book</Text>
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0 },
  body: { paddingHorizontal: 20, paddingBottom: 40 },


  sticky: { marginHorizontal: -20, paddingHorizontal: 20, paddingTop: 12 },
  search: { flexDirection: 'row', alignItems: 'center', height: 58, borderRadius: 29, borderWidth: 1.5,
    shadowColor: '#0F172A', shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3,
    paddingLeft: 22, paddingRight: 6,
  },
  searchInput: { flex: 1, fontSize: 15.5, paddingVertical: 0 },
  clear: { paddingHorizontal: 8 },
  searchBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },

  sgCard: {
    marginTop: 10, marginBottom: 12, borderRadius: 22, paddingVertical: 6,
    shadowColor: '#0F172A', shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  sgHead: { fontSize: 12, fontFamily: fonts.bold, letterSpacing: 0.4, textTransform: 'uppercase', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  sgRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, marginHorizontal: 4 },
  sgPhoto: { width: SG_PHOTO, height: SG_PHOTO, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  sgIcon: { borderRadius: SG_PHOTO / 2 },
  sgText: { flex: 1, minWidth: 0 },
  sgName: { fontSize: 15, fontFamily: fonts.medium },
  sgSub: { fontSize: 12.5, fontFamily: fonts.medium, marginTop: 2 },
  sgPrice: { fontSize: 13.5, fontFamily: fonts.bold },
  sgFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4, paddingTop: 12, paddingBottom: 8, borderTopWidth: StyleSheet.hairlineWidth },
  sgFootText: { fontSize: 14, fontFamily: fonts.bold },

  chipsScroll: { marginHorizontal: -20, marginTop: 12 },
  chips: { paddingHorizontal: 16, gap: 4 },
  bubbleWrap: { width: 76, alignItems: 'center' },
  ring: { width: 68, height: 68, borderRadius: 34, borderWidth: 2.5, padding: 2.5 },
  bubble: { flex: 1, borderRadius: 30, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  bubbleFill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  bubbleInitial: { fontSize: 22, fontFamily: fonts.extrabold },
  bubbleCount: {
    position: 'absolute', right: -4, bottom: -2, minWidth: 24, height: 20, borderRadius: 10, borderWidth: 2,
    paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center',
  },
  bubbleCountText: { fontSize: 10.5, fontFamily: fonts.extrabold },
  bubbleLabel: { fontSize: 12, marginTop: 5, maxWidth: 76, textAlign: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14, marginBottom: 12 },
  section: { flex: 1, fontSize: 19, fontFamily: fonts.extrabold },
  seg: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  segBtn: { paddingHorizontal: 12, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 13, fontFamily: fonts.semibold },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 14, borderRadius: 22, marginBottom: 12,
    shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  rowPhoto: { width: 88, height: 88, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 16.5, lineHeight: 21, fontFamily: fonts.bold },
  rowPlace: { fontSize: 13, marginTop: 3 },
  rowMeta: { fontSize: 13, marginTop: 4 },
  rowPrice: { fontFamily: fonts.bold },
  bookBtn: { height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bookText: { fontSize: 15, fontFamily: fonts.bold },

  empty: { alignItems: 'center', paddingVertical: 36, gap: 8 },
  emptyTitle: { fontSize: 16, fontFamily: fonts.bold },
  emptyText: { fontSize: 13.5, textAlign: 'center', maxWidth: 260 },
  emptyBtn: { marginTop: 8, height: 44, paddingHorizontal: 22, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { fontSize: 15, fontFamily: fonts.bold },
});

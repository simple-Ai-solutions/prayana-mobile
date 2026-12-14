// Divya Darshana — pilgrimage yatras, laid out for a phone: a photo header
// with search, promise chips, "Sacred circuits" tiles, group departures by
// starting city with their dates, more yatras, and a bottom bar to reach an
// expert. Everything shown comes from the live catalogue: circuits and cities
// only appear when there are yatras for them, seat counts only when seats are
// really running out, ratings only once a yatra has real reviews.
//
// No dedicated backend: the holiday-packages catalogue, category "Pilgrimage".
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Linking, Platform, Pressable, TextInput, ActivityIndicator, Keyboard } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { holidayPackagesAPI } from '@prayana/shared-services';
import { fonts } from '@prayana/shared-ui';
import { normalizeImageUrl } from '../../lib/imageUrl';
import {
  DARSHANA_CIRCUITS, circuitHay, startCityOf, shortTitle, upcomingDepartures, seatNote, priceOf,
  inclusionsOf, photosOf, photoKey, isWeakCover, inr, isGroupTour, nightsDays, MONTH, darshanaSuggestions,
  type Departure, type PackagePerk, type DarshanaSuggestion,
} from '../../lib/darshana';
import { YatraRow } from '../../components/divya-darshana/YatraRow';
import { indiaDay } from '../../lib/packageTrip';
import { ResumeBookingCard } from '../../components/home/ResumeBookingCard';
import { useRequireAuth } from '../../lib/useRequireAuth';
import { useDDPalette, type DDPalette } from '../../lib/darshanaTheme';
import { useTheme } from '@prayana/shared-ui';

// Palette (warm ink, saffron, cream): light or dark with the app's theme.
const HERO_INK = '#2A1A12';
const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';

const EXPERT_PHONE = '+919449753920';
const WA_NUMBER = '919449753920';

// The web's own promises (YatraFeatureIcons), short enough for a chip.
const PROMISES = ['Darshan assistance', 'Yatra registration', 'Tour manager', 'All meals included'];

const PERK_ICON: Record<PackagePerk, keyof typeof Ionicons.glyphMap> = {
  Camping: 'bonfire-outline', Stay: 'bed-outline', Meals: 'restaurant-outline',
  Transfers: 'bus-outline', Guide: 'person-outline', Sightseeing: 'camera-outline',
};

const readList = (r: any): any[] =>
  Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.packages) ? r.data.packages : Array.isArray(r?.packages) ? r.packages : [];
const isGroup = isGroupTour;
const img = (u?: string) => (u ? normalizeImageUrl(u) : undefined);
const openPkg = (p: { _id: string }) => router.push(`/packages/${encodeURIComponent(p._id)}?from=darshana` as any);

export default function DivyaDarshanaScreen() {
  const insets = useSafeAreaInsets();
  const C = useDDPalette();
  const s = useMemo(() => makeStyles(C), [C]);
  const { isDarkMode } = useTheme();
  const [pkgs, setPkgs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [city, setCity] = useState<string | null>(null);
  const [pastHero, setPastHero] = useState(false);
  const heroH = useRef(320);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    holidayPackagesAPI.search({ category: 'Pilgrimage', limit: 100 })
      .then((r: any) => { if (alive) setPkgs(readList(r)); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [attempt]);

  // ── Derived from the catalogue ──
  const groups = useMemo(
    () => pkgs
      .filter((p) => isGroup(p) && upcomingDepartures(p).length > 0)
      .sort((a, b) => new Date(upcomingDepartures(a)[0].startDate).getTime() - new Date(upcomingDepartures(b)[0].startDate).getTime()),
    [pkgs],
  );
  // Starting cities with a departure, most yatras first.
  const cities = useMemo(() => {
    const n: Record<string, number> = {};
    groups.forEach((p) => { const c = startCityOf(p); if (c) n[c] = (n[c] || 0) + 1; });
    return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [groups]);
  const pickedCity = city && cities.includes(city) ? city : cities[0] || null;
  const shownGroups = useMemo(
    () => (cities.length > 1 ? groups.filter((p) => startCityOf(p) === pickedCity) : groups).slice(0, 3),
    [groups, cities, pickedCity],
  );
  // One yatra from each circuit (Char Dham first), so the short list is varied.
  const more = useMemo(
    () => {
      const pool = pkgs.filter((p) => !groups.includes(p) && photosOf(p).length);
      const order = ['chardham', 'ayodhya', 'braj', 'jyotirlinga', 'buddhist', 'kashi'];
      const picked: any[] = [];
      order.forEach((k) => {
        const re = DARSHANA_CIRCUITS.find((c) => c.key === k)?.re;
        const p = re && pool.find((x) => !picked.includes(x) && re.test(circuitHay(x)));
        if (p) picked.push(p);
      });
      return [...picked, ...pool.filter((p) => !picked.includes(p))].slice(0, 4);
    },
    [pkgs, groups],
  );

  // Every photo on the page is used once: header, circuit tiles, then cards.
  const { hero, tiles, cardPhoto } = useMemo(() => {
    const used = new Set<string>();
    const take = (list: any[]) => {
      // Any yatra's good photo before anyone's grey one
      for (const weakOk of [false, true]) {
        for (const p of list) for (const u of photosOf(p)) {
          if (used.has(photoKey(u)) || (!weakOk && isWeakCover(u))) continue;
          used.add(photoKey(u));
          return u;
        }
      }
      return undefined;
    };
    // The header first: dawn on the Kashi ghats, else any ghat, else a Kashi yatra's photo.
    const all = [...new Set(pkgs.flatMap((p) => photosOf(p)))];
    const heroPick = [/subah-e-banaras/i, /assi-ghat/i, /ghat/i].map((re) => all.find((u) => re.test(u))).find(Boolean);
    const kashi = pkgs.filter((p) => /varanasi|kashi/i.test(circuitHay(p)));
    const hero = heroPick || take(kashi);
    if (hero) used.add(photoKey(hero));
    const cardPhoto: Record<string, string | undefined> = {};
    [...groups.slice(0, 12), ...more].forEach((p) => { cardPhoto[p._id] = take([p]); });
    const tiles = DARSHANA_CIRCUITS
      .map((c) => {
        const match = pkgs.filter((p) => c.re.test(circuitHay(p)));
        return { ...c, count: match.length, photo: take(match) };
      })
      .filter((t) => t.count > 0);
    return { hero, tiles, cardPhoto };
  }, [pkgs, groups, more]);

  // Live suggestions from the loaded yatras: circuits, temples/towns, yatras.
  const suggestions = useMemo(() => darshanaSuggestions(pkgs, q), [pkgs, q]);
  const pickSuggestion = (sg: DarshanaSuggestion) => {
    Keyboard.dismiss();
    setQ('');
    if (sg.kind === 'yatra') openPkg(sg.pkg);
    else if (sg.kind === 'circuit') router.push({ pathname: '/divya-darshana/packages', params: { filter: sg.key } } as any);
    else router.push({ pathname: '/divya-darshana/packages', params: { q: sg.label } } as any);
  };

  const search = () => {
    const s = q.trim();
    if (!s) return;
    Keyboard.dismiss();
    router.push({ pathname: '/divya-darshana/packages', params: { q: s } } as any);
  };
  const callExpert = () => Linking.openURL(`tel:${EXPERT_PHONE}`).catch(() => {});
  const planForParents = () =>
    Linking.openURL(`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent('Namaste! I would like to plan a comfortable yatra for my parents.')}`).catch(callExpert);

  const BAR_H = 64;

  return (
    <View style={[s.safe, { backgroundColor: C.CREAM }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={pastHero && !isDarkMode ? 'dark' : 'light'} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > heroH.current - insets.top - 30;
          if (past !== pastHero) setPastHero(past);
        }}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingBottom: BAR_H + insets.bottom + 32 }}
      >
        {/* ── Header photo ── */}
        <View onLayout={(e) => { heroH.current = e.nativeEvent.layout.height; }} style={s.hero}>
          {hero ? <Image source={{ uri: img(hero) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" /> : null}
          <LinearGradient colors={['rgba(42,26,18,0.55)', 'rgba(42,26,18,0.15)', 'rgba(42,26,18,0.85)']} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
          <View style={[s.heroTop, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} style={s.back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
              <Ionicons name="chevron-back" size={22} color={HERO_INK} />
            </Pressable>
            <Pressable onPress={() => router.push('/bookings' as any)} style={s.myYatras} accessibilityRole="button">
              <Ionicons name="ticket-outline" size={15} color="#fff" />
              <Text style={s.myYatrasText}>My yatras</Text>
            </Pressable>
          </View>
          <View style={s.heroText}>
            <View style={s.badge}>
              <View style={s.badgeDot} />
              <Text style={s.badgeText}>Divya Darshana by Prayana</Text>
            </View>
            <Text style={s.heroTitle}>Sacred yatras,{'\n'}cared for</Text>
          </View>
        </View>

        {/* ── Search, over the photo's edge ── */}
        <View style={s.searchWrap}>
          <View style={s.search}>
            <Ionicons name="search" size={19} color={C.MUTED} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search temples, yatras or cities"
              placeholderTextColor={C.PLACEHOLDER}
              style={s.searchInput}
              returnKeyType="search"
              onSubmitEditing={search}
              autoCorrect={false}
              autoComplete="off"
            />
            {q ? (
              <Pressable onPress={search} style={s.searchGo} accessibilityLabel="Search" hitSlop={6}>
                <Ionicons name="arrow-forward" size={17} color={C.ON_BOOK} />
              </Pressable>
            ) : null}
          </View>
          {suggestions.length ? (
            <View style={s.suggest}>
              {suggestions.map((sg, i) => (
                <Pressable
                  key={`${sg.kind}-${sg.label}-${i}`}
                  onPress={() => pickSuggestion(sg)}
                  style={({ pressed }) => [s.suggestRow, i > 0 && s.suggestLine, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name={sg.kind === 'yatra' ? 'flower-outline' : sg.kind === 'circuit' ? 'git-network-outline' : 'location-outline'}
                    size={17}
                    color={C.MUTED}
                  />
                  <Text style={s.suggestText} numberOfLines={1}>{sg.label}</Text>
                  <Text style={s.suggestMeta}>
                    {sg.kind === 'yatra' ? 'Yatra' : `${sg.count} ${sg.count === 1 ? 'yatra' : 'yatras'}`}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {/* An unfinished checkout: one tap back to it (in-app only, never a message). */}
        <ResumeBookingCard />

        {/* ── Promises ── */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.promises}>
          {PROMISES.map((p) => (
            <View key={p} style={s.promise}>
              <View style={s.tick}><Ionicons name="checkmark" size={12} color={C.SAFFRON} /></View>
              <Text style={s.promiseText}>{p}</Text>
            </View>
          ))}
        </ScrollView>

        {loading ? (
          <ActivityIndicator color={C.SAFFRON} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* ── Sacred circuits ── */}
            {tiles.length ? (
              <>
                <Text style={s.h2}>Sacred circuits</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tiles}>
                  {tiles.map((t) => (
                    <Pressable
                      key={t.key}
                      onPress={() => router.push({ pathname: '/divya-darshana/packages', params: { filter: t.key } } as any)}
                      style={({ pressed }) => [s.tile, { opacity: pressed ? 0.9 : 1 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.label}, ${t.count} ${t.count === 1 ? 'yatra' : 'yatras'}`}
                    >
                      {t.photo ? <Image source={{ uri: img(t.photo) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" /> : null}
                      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
                      <View style={s.tileFoot}>
                        <Text style={s.tileName} numberOfLines={1}>{t.label}</Text>
                        <Text style={s.tileCount}>{t.count} {t.count === 1 ? 'yatra' : 'yatras'}</Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}

            {/* ── Group departures ── */}
            {groups.length ? (
              <>
                <View style={s.h2Row}>
                  <Text style={[s.h2, { marginTop: 0, marginBottom: 0 }]}>Group departures</Text>
                  <Pressable onPress={() => router.push({ pathname: '/divya-darshana/packages', params: { filter: 'grouptour' } } as any)} hitSlop={8}>
                    <Text style={s.seeAll}>See all</Text>
                  </Pressable>
                </View>
                <Text style={s.sub}>Fixed dates, one price, a coordinator all the way.</Text>
                {cities.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cities}>
                    <Text style={s.fromLabel}>From</Text>
                    {cities.map((c) => {
                      const on = c === pickedCity;
                      return (
                        <Pressable key={c} onPress={() => setCity(c)} style={[s.city, on && s.cityOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                          <Text style={[s.cityText, on && { color: C.ON_SOLID }]}>{c}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
                <View style={{ gap: 14, paddingHorizontal: 20 }}>
                  {shownGroups.map((p) => <DepartureCard key={p._id} pkg={p} photo={cardPhoto[p._id]} />)}
                </View>
              </>
            ) : null}

            {/* ── More yatras ── */}
            {more.length ? (
              <>
                <View style={[s.h2Row, { marginTop: 28 }]}>
                  <Text style={[s.h2, { marginTop: 0, marginBottom: 0 }]}>More yatras</Text>
                  <Pressable onPress={() => router.push('/divya-darshana/packages' as any)} hitSlop={8}>
                    <Text style={s.seeAll}>See all {pkgs.length}</Text>
                  </Pressable>
                </View>
                <Text style={s.sub}>Your own dates, with or without a group.</Text>
                <View style={{ gap: 10, paddingHorizontal: 20 }}>
                  {more.map((p) => <YatraRow key={p._id} pkg={p} photo={cardPhoto[p._id]} onPress={() => openPkg(p)} />)}
                </View>
              </>
            ) : null}

            {!groups.length && !more.length ? (
              <View style={s.empty}>
                <Ionicons name="flower-outline" size={34} color={C.SAFFRON} />
                <Text style={s.emptyText}>Couldn’t load yatras. Check your connection and try again, or ask our yatra expert.</Text>
                <Pressable onPress={() => setAttempt((n) => n + 1)} style={s.retry} accessibilityRole="button">
                  <Text style={s.retryText}>Try again</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Page colour behind the status bar once the photo has scrolled away. */}
      {pastHero ? <View pointerEvents="none" style={[s.statusCover, { height: insets.top }]} /> : null}

      {/* ── Bottom bar ── */}
      <View style={[s.barWrap, { paddingBottom: insets.bottom + 10 }]} pointerEvents="box-none">
        <View style={[s.bar, { height: BAR_H }]}>
          <Pressable onPress={callExpert} style={({ pressed }) => [s.barBtn, s.barGhost, { opacity: pressed ? 0.85 : 1 }]} accessibilityRole="button">
            <Ionicons name="call-outline" size={17} color={C.INK} />
            <Text style={[s.barText, { color: C.INK }]}>Talk to an expert</Text>
          </Pressable>
          <Pressable onPress={planForParents} style={({ pressed }) => [s.barBtn, s.barMain, { opacity: pressed ? 0.85 : 1 }]} accessibilityRole="button" accessibilityHint="Opens WhatsApp with our yatra expert">
            <Ionicons name="sparkles" size={16} color={C.ON_BOOK} />
            <Text style={[s.barText, { color: C.ON_BOOK }]}>Plan for parents</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// A group yatra: photo, length, title, what's included, its next dates, and
// the price for the date picked.
function DepartureCard({ pkg, photo }: { pkg: any; photo?: string }) {
  const C = useDDPalette();
  const s = useMemo(() => makeStyles(C), [C]);
  const deps = useMemo(() => upcomingDepartures(pkg), [pkg]);
  const [sel, setSel] = useState(0);
  const dep: Departure | undefined = deps[sel];
  const price = priceOf(dep, pkg);
  const note = dep ? seatNote(dep) : null;
  const perks = inclusionsOf(pkg).slice(0, 3);
  const rating = pkg.rating?.count > 0 ? pkg.rating.average : null;
  const SHOW = 3; // three dates and "+N" fit one row on a phone
  const requireAuth = useRequireAuth();
  // Reserve goes straight to checkout with this date already picked: the card
  // has shown the date and its price, so the customer just confirms travellers.
  const reserve = () => {
    if (!dep) return openPkg(pkg);
    const path = `/packages/checkout/${encodeURIComponent(pkg._id)}?date=${indiaDay(dep.startDate)}&adults=1`;
    if (!requireAuth({ reason: 'Sign in to reserve this yatra. Your booking and payments are saved to your account.', redirectAfter: path })) return;
    router.push(path as any);
  };
  const day = (d: Departure) => { const t = new Date(d.startDate); return `${t.getDate()} ${MONTH[t.getMonth()]}`; };

  return (
    <View style={s.card}>
      <Pressable onPress={() => openPkg(pkg)} style={s.cardTop} accessibilityRole="button" accessibilityLabel={`Open ${shortTitle(pkg.title)}`}>
        <View style={s.cardImg}>
          {photo ? <Image source={{ uri: img(photo) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" /> : null}
          {note ? (
            <View style={[s.seatTag, note.tone === 'gone' && { backgroundColor: '#57534E' }]}>
              <Text style={s.seatText}>{note.text.toUpperCase()}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={s.metaRow}>
            {nightsDays(pkg) ? <View style={s.dur}><Text style={s.durText}>{nightsDays(pkg)}</Text></View> : null}
            {rating ? (
              <View style={s.rating}>
                <Ionicons name="star" size={12} color={C.RUST} />
                <Text style={s.ratingText}>{rating.toFixed(1)}</Text>
              </View>
            ) : null}
          </View>
          <Text style={s.cardTitle} numberOfLines={2}>{shortTitle(pkg.title)}</Text>
          {perks.length ? (
            <View style={s.perks}>
              {perks.map((k) => (
                <View key={k} style={s.perk}>
                  <Ionicons name={PERK_ICON[k]} size={13} color={C.MUTED} />
                  <Text style={s.perkText}>{k}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>

      <View style={s.dash} />

      <View style={s.datesRow}>
        {deps.slice(0, SHOW).map((d, i) => {
          const on = i === sel;
          return (
            <Pressable key={d._id || d.startDate} onPress={() => setSel(i)} style={[s.date, on && s.dateOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.dateText, on && { color: C.ON_SOLID }]}>{day(d)}</Text>
            </Pressable>
          );
        })}
        {deps.length > SHOW ? (
          <Pressable onPress={() => openPkg(pkg)} style={[s.date, s.dateMore]} accessibilityRole="button">
            <Text style={[s.dateText, { color: C.RUST }]}>+{deps.length - SHOW}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={s.buyRow}>
        <View style={{ flex: 1 }}>
          {price ? <Text style={s.price}>{inr(price)}</Text> : null}
          <Text style={s.per}>per person{dep ? ` · ${day(dep)}` : ''}</Text>
        </View>
        <Pressable onPress={reserve} style={({ pressed }) => [s.reserve, { opacity: pressed ? 0.88 : 1 }]} accessibilityRole="button" accessibilityLabel={dep ? `Reserve ${shortTitle(pkg.title)} on ${day(dep)}` : 'Reserve'}>
          <Text style={s.reserveText}>Reserve</Text>
        </Pressable>
      </View>
    </View>
  );
}

const SHADOW = { shadowColor: '#5A3A22', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 };

const makeStyles = (C: DDPalette) => StyleSheet.create({
  safe: { flex: 1 },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: C.CREAM },

  // Header
  hero: { height: 300, backgroundColor: HERO_INK, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden', justifyContent: 'space-between' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...SHADOW },
  myYatras: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: 'rgba(42,26,18,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  myYatrasText: { color: '#fff', fontSize: 13.5, fontFamily: fonts.bold },
  heroText: { paddingHorizontal: 20, paddingBottom: 48, gap: 10 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(42,26,18,0.6)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.SAFFRON },
  badgeText: { color: '#FDE7D3', fontSize: 12, fontFamily: fonts.semibold },
  heroTitle: { color: '#fff', fontSize: 31, lineHeight: 36, fontFamily: SERIF, fontWeight: '700' },

  // Search
  searchWrap: { marginTop: -28, paddingHorizontal: 20 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, borderRadius: 28, backgroundColor: C.CARD, paddingLeft: 18, paddingRight: 8, borderWidth: 1, borderColor: C.SAND, ...SHADOW },
  searchInput: { flex: 1, fontSize: 15.5, color: C.INK, fontFamily: fonts.medium, paddingVertical: 0 },
  suggest: { marginTop: 8, borderRadius: 18, backgroundColor: C.CARD, borderWidth: 1, borderColor: C.SAND, paddingHorizontal: 16, ...SHADOW },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  suggestLine: { borderTopWidth: 1, borderTopColor: C.SAND },
  suggestText: { flex: 1, fontSize: 15, color: C.INK, fontFamily: fonts.medium },
  suggestMeta: { fontSize: 12.5, color: C.MUTED, fontFamily: fonts.medium },
  searchGo: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.BOOK, alignItems: 'center', justifyContent: 'center' },

  // Promises
  promises: { gap: 8, paddingHorizontal: 20, paddingTop: 14 },
  promise: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.CARD, borderWidth: 1, borderColor: C.SAND },
  tick: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.PEACH, alignItems: 'center', justifyContent: 'center' },
  promiseText: { fontSize: 13, color: C.SOFT_TEXT, fontFamily: fonts.semibold },

  // Section headings
  h2: { fontSize: 20, color: C.INK, fontFamily: fonts.extrabold, paddingHorizontal: 20, marginTop: 24, marginBottom: 12 },
  h2Row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 0, paddingRight: 20, marginTop: 26 },
  seeAll: { fontSize: 14, color: C.RUST, fontFamily: fonts.bold, paddingHorizontal: 0 },
  sub: { fontSize: 13, color: C.MUTED, fontFamily: fonts.medium, paddingHorizontal: 20, marginTop: 3, marginBottom: 12 },

  // Circuit tiles
  tiles: { gap: 10, paddingHorizontal: 20 },
  tile: { width: 96, height: 120, borderRadius: 22, overflow: 'hidden', backgroundColor: C.SAND },
  tileFoot: { position: 'absolute', left: 8, right: 8, bottom: 9, alignItems: 'center' },
  tileName: { color: '#fff', fontSize: 13.5, fontFamily: fonts.extrabold },
  tileCount: { color: 'rgba(255,255,255,0.85)', fontSize: 10.5, fontFamily: fonts.semibold, marginTop: 1 },

  // Cities
  cities: { gap: 8, paddingHorizontal: 20, alignItems: 'center', marginBottom: 14 },
  fromLabel: { fontSize: 13, color: C.MUTED, fontFamily: fonts.semibold, marginRight: 2 },
  city: { height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: C.CARD, borderWidth: 1, borderColor: C.SAND, justifyContent: 'center' },
  cityOn: { backgroundColor: C.SOLID, borderColor: C.SOLID },
  cityText: { fontSize: 14, color: C.INK, fontFamily: fonts.bold },

  // Departure card
  card: { backgroundColor: C.CARD, borderRadius: 22, padding: 14, borderWidth: 1, borderColor: C.SAND, ...SHADOW },
  cardTop: { flexDirection: 'row', gap: 12 },
  cardImg: { width: 96, height: 112, borderRadius: 16, overflow: 'hidden', backgroundColor: C.SAND, justifyContent: 'flex-end' },
  seatTag: { backgroundColor: 'rgba(180,68,27,0.92)', paddingVertical: 4, alignItems: 'center' },
  seatText: { color: '#fff', fontSize: 9.5, fontFamily: fonts.extrabold, letterSpacing: 0.4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dur: { backgroundColor: C.PEACH, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  durText: { fontSize: 11.5, color: C.RUST, fontFamily: fonts.extrabold },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 13, color: C.INK, fontFamily: fonts.bold },
  cardTitle: { fontSize: 16, lineHeight: 21, color: C.INK, fontFamily: fonts.extrabold },
  perks: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  perkText: { fontSize: 12, color: C.MUTED, fontFamily: fonts.semibold },
  dash: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.SAND, marginVertical: 12 },
  datesRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  date: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.SAND, backgroundColor: C.CARD, justifyContent: 'center' },
  dateOn: { backgroundColor: C.SOLID, borderColor: C.SOLID },
  dateMore: { borderStyle: 'dashed', borderColor: C.DASH },
  dateText: { fontSize: 13, color: C.INK, fontFamily: fonts.bold },
  buyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 },
  price: { fontSize: 20, color: C.INK, fontFamily: fonts.extrabold },
  per: { fontSize: 12, color: C.MUTED, fontFamily: fonts.medium },
  reserve: { height: 46, paddingHorizontal: 22, borderRadius: 14, backgroundColor: C.BOOK, justifyContent: 'center' },
  reserveText: { color: C.ON_BOOK, fontSize: 15.5, fontFamily: fonts.extrabold },


  empty: { alignItems: 'center', gap: 10, padding: 32 },
  emptyText: { fontSize: 14, color: C.MUTED, textAlign: 'center', fontFamily: fonts.medium },
  retry: { marginTop: 4, height: 44, paddingHorizontal: 24, borderRadius: 22, backgroundColor: C.SOLID, justifyContent: 'center' },
  retryText: { color: C.ON_SOLID, fontSize: 14.5, fontFamily: fonts.bold },

  // Bottom bar
  barWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14 },
  bar: { flexDirection: 'row', gap: 8, padding: 7, borderRadius: 32, backgroundColor: C.BAR, borderWidth: 1, borderColor: C.SAND, ...SHADOW, shadowOpacity: 0.18 },
  barBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 26 },
  barGhost: { backgroundColor: C.BAR_SOFT },
  barMain: { backgroundColor: C.BOOK },
  barText: { color: '#fff', fontSize: 14.5, fontFamily: fonts.bold },
});

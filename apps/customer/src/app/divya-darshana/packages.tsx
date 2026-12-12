// Divya Darshana — All Yatras. Every Pilgrimage package, loaded once
// (holidayPackagesAPI.search({ category: 'Pilgrimage', limit: 100 })) and
// filtered on the phone by circuit, length and an optional search from the
// Divya Darshana home. One row per yatra (components/divya-darshana/YatraRow),
// in the home's look. Each yatra keeps one cover photo that no other yatra
// uses (assignCovers), so a filter never brings a repeated picture back.
// Rows open the existing /packages/[id]. No new backend.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Pressable, FlatList, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { holidayPackagesAPI } from '@prayana/shared-services';
import {
  DARSHANA_CIRCUITS, assignCovers, circuitHay, fromPriceOf, isGroupTour, upcomingDepartures,
} from '../../lib/darshana';
import { useTheme } from '@prayana/shared-ui';
import { useDDPalette, type DDPalette } from '../../lib/darshanaTheme';
import { YatraRow } from '../../components/divya-darshana/YatraRow';

const CIRCUITS: { key: string; label: string; re?: RegExp }[] = [
  { key: 'all', label: 'All' },
  { key: 'grouptour', label: 'Group dates' },
  ...DARSHANA_CIRCUITS,
];

const DURATIONS: { key: string; label: string; test: (n: number) => boolean }[] = [
  { key: 'any', label: 'Any length', test: () => true },
  { key: 'short', label: 'Up to 3 nights', test: (n) => n <= 3 },
  { key: 'mid', label: '4–6 nights', test: (n) => n >= 4 && n <= 6 },
  { key: 'long', label: '7+ nights', test: (n) => n >= 7 },
];

const SORTS = [
  { key: 'price', label: 'Lowest price' },
  { key: 'soonest', label: 'Soonest dates' },
  { key: 'priceDesc', label: 'Highest price' },
] as const;
type SortKey = (typeof SORTS)[number]['key'];

const readList = (r: any): any[] =>
  Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.packages) ? r.data.packages : Array.isArray(r?.packages) ? r.packages : [];
const tagsOf = (p: any) => (Array.isArray(p.tags) ? p.tags.join(',') : String(p.tags || '')).toLowerCase();
const hasDates = (p: any) => isGroupTour(p) && upcomingDepartures(p).length > 0;
const firstDate = (p: any) => new Date(upcomingDepartures(p)[0]?.startDate || 0).getTime();
const priceKey = (p: any) => fromPriceOf(p) ?? Number.MAX_SAFE_INTEGER;
const nightsOf = (p: any) => p.duration?.nights ?? (p.duration?.days ? p.duration.days - 1 : 0);
// Open by _id, not slug — some slugs resolve to empty duplicate documents.
const openPkg = (p: any) => router.push(`/packages/${encodeURIComponent(p._id)}?from=darshana` as any);

function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  const C = useDDPalette();
  const s = useMemo(() => makeStyles(C), [C]);
  return (
    <Pressable onPress={onPress} style={[s.chip, active && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      {icon ? <Ionicons name={icon} size={13} color={active ? C.ON_SOLID : C.INK} /> : null}
      <Text style={[s.chipText, active && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export default function DivyaDarshanaPackagesScreen() {
  const params = useLocalSearchParams<{ filter?: string; q?: string }>();
  const C = useDDPalette();
  const s = useMemo(() => makeStyles(C), [C]);
  const { isDarkMode } = useTheme();
  const [query, setQuery] = useState(String(params.q || '').trim());
  const [all, setAll] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [circuit, setCircuit] = useState<string>(CIRCUITS.some((c) => c.key === params.filter) ? String(params.filter) : 'all');
  const [duration, setDuration] = useState('any');
  const [sort, setSort] = useState<SortKey>('price');
  const listRef = useRef<FlatList<any>>(null);
  // A new filter or order starts from the top, not where the last list was.
  useEffect(() => { listRef.current?.scrollToOffset({ offset: 0, animated: false }); }, [circuit, duration, query, sort]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    holidayPackagesAPI.search({ category: 'Pilgrimage', limit: 100 })
      .then((r: any) => { if (alive) setAll(readList(r)); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [attempt]);

  // Covers for the whole catalogue at once; yatras with dates pick first.
  const covers = useMemo(
    () => assignCovers([...all].sort((a, b) => Number(hasDates(b)) - Number(hasDates(a)) || priceKey(a) - priceKey(b))),
    [all],
  );

  const filtered = useMemo(() => {
    const durTest = DURATIONS.find((d) => d.key === duration)?.test || (() => true);
    let list = all.filter((p) => durTest(nightsOf(p)));
    if (query) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter((p) => { const h = `${circuitHay(p)} ${tagsOf(p)}`.toLowerCase(); return words.every((w) => h.includes(w)); });
    }
    if (circuit === 'grouptour') list = list.filter(hasDates);
    else if (circuit !== 'all') {
      const re = CIRCUITS.find((c) => c.key === circuit)?.re;
      if (re) list = list.filter((p) => re.test(circuitHay(p)));
    }
    const byPrice = (a: any, b: any) => priceKey(a) - priceKey(b);
    if (sort === 'priceDesc') return list.slice().sort((a, b) => byPrice(b, a));
    if (sort === 'soonest') {
      return list.slice().sort((a, b) =>
        Number(hasDates(b)) - Number(hasDates(a)) || (hasDates(a) ? firstDate(a) - firstDate(b) : 0) || byPrice(a, b));
    }
    return list.slice().sort(byPrice);
  }, [all, circuit, duration, query, sort]);

  // Only circuits with yatras in stock get a chip.
  const circuits = useMemo(
    () => CIRCUITS.filter((c) => c.key === 'all' || (c.key === 'grouptour' ? all.some(hasDates) : all.some((p) => c.re!.test(circuitHay(p))))),
    [all],
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/divya-darshana'));
  const filtersOn = circuit !== 'all' || duration !== 'any' || !!query;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={s.top}>
        <Pressable onPress={goBack} style={s.back} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={C.INK} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>All yatras</Text>
          <Text style={s.kicker}>Divya Darshana by Prayana</Text>
        </View>
      </View>

      <View style={s.filters}>
        {query ? (
          <View style={s.queryRow}>
            <Pressable onPress={() => setQuery('')} style={s.queryChip} accessibilityRole="button" accessibilityLabel={`Clear search ${query}`}>
              <Ionicons name="search" size={13} color={C.RUST} />
              <Text style={s.queryText}>“{query}”</Text>
              <Ionicons name="close" size={15} color={C.RUST} />
            </Pressable>
          </View>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {circuits.map((c) => (
            <Chip key={c.key} label={c.label} active={circuit === c.key} onPress={() => setCircuit(c.key)} icon={c.key === 'grouptour' ? 'people' : undefined} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {DURATIONS.map((d) => (
            <Chip key={d.key} label={d.label} active={duration === d.key} onPress={() => setDuration(d.key)} />
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={C.SAFFRON} /></View>
      ) : (
        <FlatList
          ref={listRef}
          data={filtered}
          keyExtractor={(p) => p._id}
          renderItem={({ item }) => <YatraRow pkg={item} photo={covers[item._id]} onPress={() => openPkg(item)} />}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          initialNumToRender={6}
          ListHeaderComponent={
            filtered.length ? (
              <View style={s.countRow}>
                <Text style={s.count}>{filtered.length} yatra{filtered.length === 1 ? '' : 's'}</Text>
                <View style={s.sorts}>
                  {SORTS.map((o) => (
                    <Pressable key={o.key} onPress={() => setSort(o.key)} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: sort === o.key }}>
                      <Text style={[s.sort, sort === o.key && s.sortOn]}>{o.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={s.center}>
              <Ionicons name="flower-outline" size={36} color={C.SAFFRON} />
              <Text style={s.emptyText}>
                {!all.length
                  ? 'Couldn’t load yatras. Check your connection and try again.'
                  : query ? `No yatras match “${query}”. Clear the search or try another place.` : 'No yatras match these filters.'}
              </Text>
              {!all.length ? (
                <Pressable onPress={() => setAttempt((n) => n + 1)} style={s.btn} accessibilityRole="button"><Text style={s.btnText}>Try again</Text></Pressable>
              ) : filtersOn ? (
                <Pressable onPress={() => { setCircuit('all'); setDuration('any'); setQuery(''); }} style={s.btn} accessibilityRole="button"><Text style={s.btnText}>Show all yatras</Text></Pressable>
              ) : null}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const makeStyles = (C: DDPalette) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.CREAM },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.CARD, borderWidth: 1, borderColor: C.SAND, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, color: C.INK, fontFamily: fonts.extrabold },
  kicker: { fontSize: 12, color: C.MUTED, fontFamily: fonts.semibold, marginTop: 1 },

  filters: { gap: 8, paddingBottom: 6 },
  queryRow: { flexDirection: 'row', paddingHorizontal: 16 },
  queryChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.PEACH, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  queryText: { fontSize: 13, color: C.RUST, fontFamily: fonts.bold },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.CARD, borderWidth: 1, borderColor: C.SAND, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: C.SOLID, borderColor: C.SOLID },
  chipText: { fontSize: 13, color: C.INK, fontFamily: fonts.semibold },
  chipTextOn: { color: C.ON_SOLID, fontFamily: fonts.bold },

  list: { paddingHorizontal: 16, paddingBottom: 40, flexGrow: 1 },
  countRow: { paddingTop: 8, paddingBottom: 12, gap: 6 },
  count: { fontSize: 14, color: C.INK, fontFamily: fonts.bold },
  sorts: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  sort: { fontSize: 13, color: C.MUTED, fontFamily: fonts.semibold, paddingVertical: 2 },
  sortOn: { color: C.RUST, fontFamily: fonts.extrabold, textDecorationLine: 'underline' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 12, paddingHorizontal: 24 },
  emptyText: { fontSize: 14, color: C.MUTED, textAlign: 'center', fontFamily: fonts.medium },
  btn: { height: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: C.SOLID, justifyContent: 'center' },
  btnText: { color: C.ON_SOLID, fontSize: 14.5, fontFamily: fonts.bold },
});

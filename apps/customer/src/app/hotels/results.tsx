// Hotels for a search: our partner hotels and, when TBO's hotels are on and the
// place has a TBO city, TBO's too, in one list by the same sort and filters
// (lib/hotels mixHotels).
//
// Partner hotels come whole in one answer. TBO's search starts on the server
// and fills in as hotels answer; this screen asks for progress every second and
// a half and shows the first page of matches meanwhile. Filters, sort and pages
// of TBO's hotels are the server's work, so a change asks for page 1 again.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import {
  activeFilters, emptyFilters, errorCode, errorText, filterParams, fmtRange, guestsLabel, mixHotels, needsFacilities, nightsBetween, ownPasses, parseQuery, placeName, queryKey, queryParams, roomsParam, sortsFor, startPlaces,
  type HotelFilters, type HotelQuery, type ListItem, type OwnHotel, type TboHotel,
} from '../../lib/hotels';
import { saveRecent, useHotelsConfig } from '../../lib/hotelsConfig';
import { Skeleton } from '../../components/ui/Skeleton';
import { Card, Chip, HotelTopBar, PrimaryButton, Problem, Sheet, TestBanner, TextLink, useHotelColors } from '../../components/hotels/HotelBits';
import { HotelCard, itemKey } from '../../components/hotels/HotelCard';
import { FilterSheet } from '../../components/hotels/FilterSheet';
import { PlacePicker, type PickedPlace } from '../../components/hotels/PlacePicker';
import { FieldRow, StayFields } from '../../components/hotels/StayFields';

const POLL_MS = 1500;
// The server reads every hotel's facilities after a search; a filter that needs
// them waits about four minutes at most.
const FACILITY_POLLS = 160;

type Run = { searchId: string; status: string };
type Page = { total: number; pageSize: number; status: string };

export default function HotelResultsScreen() {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams() as Record<string, string>;
  const q = useMemo(() => parseQuery(params), [JSON.stringify(params)]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = queryKey(q);
  const nights = nightsBetween(q.checkIn, q.checkOut);
  const { ready, tboOn: tboSells, sandbox } = useHotelsConfig();

  const [filters, setFilters] = useState<HotelFilters>(() => emptyFilters(q.near));
  const [sheet, setSheet] = useState<'filter' | 'edit' | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => { setFilters((f) => ({ ...f, sort: q.near ? 'distance' : 'recommended' })); }, [q.near]);

  // ---- which TBO city ----
  // A place by name only (a link, a typed name): its TBO city by exact name.
  const [city, setCity] = useState<{ key: string; code: string } | null>(null);
  const code = q.cityCode || (city?.key === key ? city.code : '');
  const cityKnown = !!q.cityCode || city?.key === key;
  useEffect(() => {
    if (!tboSells || q.cityCode || !q.cityName) return undefined;
    let alive = true;
    const want = placeName(q.cityName).toLowerCase();
    hotelBookingAPI
      .cities(want)
      .then((r: any) => {
        const same = (r?.data || []).filter((x: any) => placeName(x.name).toLowerCase() === want);
        const hit = same.find((x: any) => x.countryCode === 'IN') || (same.length === 1 ? same[0] : null);
        if (alive) setCity({ key, code: hit?.code || '' });
      })
      .catch(() => { if (alive) setCity({ key, code: '' }); });
    return () => { alive = false; };
  }, [tboSells, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const tboOn = tboSells && !!code;
  const tboDeciding = !ready || (tboSells && !cityKnown);

  // ---- partner hotels ----
  const ownKey = `${key}|${filters.lift}|${filters.elderly}|${filters.veg}|${reload}`;
  const [own, setOwn] = useState<{ key: string; list: OwnHotel[]; failed: boolean } | null>(null);
  const ownReady = own?.key === ownKey;
  useEffect(() => {
    let alive = true;
    hotelBookingAPI
      .ownHotels({
        place: placeName(q.cityName), checkIn: q.checkIn, checkOut: q.checkOut, rooms: roomsParam(q.rooms), near: q.near || undefined, limit: 60,
        lift: filters.lift ? '1' : undefined, elderly: filters.elderly ? '1' : undefined, veg: filters.veg ? '1' : undefined,
      })
      .then((r: any) => { if (alive) setOwn({ key: ownKey, list: r?.data || [], failed: false }); })
      .catch(() => { if (alive) setOwn({ key: ownKey, list: [], failed: true }); });
    return () => { alive = false; };
  }, [ownKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- TBO's hotels ----
  const [run, setRun] = useState<Run | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [tbo, setTbo] = useState<TboHotel[]>([]);
  const [progress, setProgress] = useState(0);
  const [checking, setChecking] = useState(false);
  const [listError, setListError] = useState<{ code: string; text: string } | null>(null);
  const [more, setMore] = useState(false);
  const loadingMore = useRef(false);

  useEffect(() => {
    setRun(null); setPage(null); setTbo([]); setStartError(null); setListError(null); setProgress(0);
    if (!tboOn) return undefined;
    let alive = true;
    hotelBookingAPI
      .search({ cityCode: code, checkIn: q.checkIn, checkOut: q.checkOut, rooms: roomsParam(q.rooms), nationality: 'IN' })
      .then((r: any) => { if (alive) setRun({ searchId: r.data.searchId, status: r.data.status }); })
      .catch((e: any) => { if (alive) setStartError(errorText(e, "We couldn't start the search.")); });
    return () => { alive = false; };
  }, [tboOn, code, key, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const searchId = run?.searchId;
  const filterKey = JSON.stringify(filterParams(filters, 1, q.near));
  useEffect(() => {
    if (!searchId) return undefined;
    let alive = true;
    let timer: any = null;
    let waits = 0;
    const needs = needsFacilities(filters);
    setChecking(false);
    const load = async () => {
      try {
        const d = ((await hotelBookingAPI.results(searchId, filterParams(filters, 1, q.near))) as any).data;
        if (!alive) return;
        setTbo(d.hotels || []);
        setPage({ total: d.total || 0, pageSize: d.pageSize || 20, status: d.status });
        setRun((x) => (x ? { ...x, status: d.status } : x));
        setProgress(d.progress?.total ? (d.progress.done + d.progress.failed) / d.progress.total : 0);
        setListError(null);
        const waiting = needs && d.status === 'done' && (!d.facilities || d.facilities.status === 'checking') && waits++ < FACILITY_POLLS;
        setChecking(waiting);
        if (d.status === 'searching' || waiting) timer = setTimeout(load, POLL_MS);
      } catch (e) {
        if (alive) setListError({ code: errorCode(e), text: errorText(e, "We couldn't load more hotels.") });
      }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [searchId, filterKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const searching = tboOn && !startError && (!run || run.status === 'searching');
  const moreToCome = !!page && tbo.length < page.total;
  const loadMore = useCallback(async () => {
    if (!searchId || !page || !moreToCome || searching || checking || loadingMore.current) return;
    loadingMore.current = true;
    setMore(true);
    const asked = filterKey;
    try {
      const d = ((await hotelBookingAPI.results(searchId, filterParams(filters, Math.floor(tbo.length / page.pageSize) + 1, q.near))) as any).data;
      if (asked === latestFilter.current) {
        setTbo((list) => {
          const seen = new Set(list.map((h) => h.code));
          return [...list, ...(d.hotels || []).filter((h: TboHotel) => !seen.has(h.code))];
        });
      }
    } catch (e) {
      setListError({ code: errorCode(e), text: errorText(e, "We couldn't load more hotels.") });
    } finally {
      loadingMore.current = false;
      setMore(false);
    }
  }, [searchId, page, moreToCome, searching, checking, filters, filterKey, tbo.length, q.near]);
  const latestFilter = useRef(filterKey);
  latestFilter.current = filterKey;

  // A new sort or filter starts from the top of the list.
  const listRef = useRef<FlatList<ListItem>>(null);
  useEffect(() => { listRef.current?.scrollToOffset({ offset: 0, animated: false }); }, [filterKey]);

  // ---- the one list ----
  const ownList = own?.list || [];
  const ownShown = useMemo(() => (ownReady ? ownList.filter((h) => ownPasses(h, filters)) : []), [ownReady, ownList, filters]);
  const complete = !tboOn || !!startError || !!listError || (!!page && !searching && !moreToCome);
  const items = useMemo(() => mixHotels(tbo, ownShown, filters.sort, { complete }), [tbo, ownShown, filters.sort, complete]);
  const unpriced = ownReady ? ownList.filter((h) => !(Number(h.price?.total) > 0)).length : 0;
  const total = ownShown.length + (page?.total || 0);
  const waiting = !ownReady || tboDeciding || (tboOn && !startError && !page);
  const settled = !waiting && !searching && !checking;
  const on = activeFilters(filters);

  const open = useCallback((it: ListItem) => {
    if (it.kind === 'own') {
      router.push({ pathname: '/hotels/partner/[id]', params: { id: it.hotel.id, in: q.checkIn, out: q.checkOut, rooms: roomsParam(q.rooms) } } as any);
    } else {
      router.push({ pathname: '/hotels/hotel/[code]', params: { ...queryParams({ ...q, cityCode: code }), code: it.hotel.code, search: searchId, title: it.hotel.name, photo: it.hotel.image || '' } } as any);
    }
  }, [q, code, searchId]);

  const again = (next: HotelQuery) => {
    saveRecent(next);
    // The same screen with a new search, so the filters stay on.
    router.setParams({ city: '', place: '', near: '', ...queryParams(next) } as any);
  };

  const title = q.place ? `Near ${q.place}` : placeName(q.cityName) || 'Hotels';
  const sort = sortsFor(q.near).find((x) => x.key === filters.sort);

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar
        title={title}
        sub={`${fmtRange(q.checkIn, q.checkOut)} · ${guestsLabel(q.rooms)}`}
        right={<TextLink title="Edit" onPress={() => setSheet('edit')} />}
      />
      <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          <Chip icon="options-outline" label={on ? `Filters · ${on}` : 'Sort and filter'} on={on > 0} onPress={() => setSheet('filter')} />
          <Chip label="Breakfast" on={filters.breakfast} onPress={() => setFilters((f) => ({ ...f, breakfast: !f.breakfast }))} />
          {tboOn ? <Chip label="Free cancellation" on={filters.refundable} onPress={() => setFilters((f) => ({ ...f, refundable: !f.refundable }))} /> : null}
          <Chip label="Up to ₹2,000" on={filters.price === '0-2000'} onPress={() => setFilters((f) => ({ ...f, price: f.price === '0-2000' ? '' : '0-2000' }))} />
          <Chip label="Lift" on={filters.lift} onPress={() => setFilters((f) => ({ ...f, lift: !f.lift }))} />
          <Chip label="Veg food" on={filters.veg} onPress={() => setFilters((f) => ({ ...f, veg: !f.veg }))} />
        </ScrollView>
      </View>

      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={itemKey}
        renderItem={({ item }) => <HotelCard item={item} nights={nights} rooms={q.rooms.length} place={q.place} breakfast={filters.breakfast} onPress={open} />}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28 }}
        ItemSeparatorComponent={Gap}
        onEndReached={loadMore}
        onEndReachedThreshold={0.8}
        initialNumToRender={5}
        windowSize={9}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => setReload((n) => n + 1)} tintColor={c.textSecondary} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 14 }}>
            {tboOn && sandbox ? <TestBanner /> : null}
            {items.length ? (
              <Text style={{ fontSize: 13.5, color: c.muted }} accessibilityLiveRegion="polite">
                <Text style={{ fontFamily: fonts.bold, color: c.text }}>{total} {total === 1 ? 'hotel' : 'hotels'}</Text>
                {searching ? ' so far' : ''}{sort ? ` · ${sort.label}` : ''}
              </Text>
            ) : null}
            {tboOn && (searching || checking) ? (
              <View style={{ gap: 7 }} accessibilityLiveRegion="polite">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={c.textSecondary} />
                  <Text style={{ fontSize: 13, color: c.textSecondary }}>{checking ? 'Checking what each hotel has…' : 'Asking hotels for your dates…'}</Text>
                </View>
                {searching ? <View style={[s.track, { backgroundColor: c.soft }]}><View style={[s.bar, { backgroundColor: c.text, width: `${Math.max(4, Math.round(progress * 100))}%` }]} /></View> : null}
              </View>
            ) : null}
            {startError || listError ? (
              <Card style={{ gap: 10, padding: 14 }}>
                <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.text }}>
                  {listError?.code === 'SEARCH_GONE' ? 'These prices have timed out. Search again for current ones.' : startError || listError?.text}
                </Text>
                <TextLink title="Search again" icon="refresh" onPress={() => setReload((n) => n + 1)} />
              </Card>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !settled && !items.length ? (
            <View style={{ gap: 14 }} accessibilityLabel="Looking for hotels">
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                  <Skeleton height={186} radius={0} />
                  <View style={{ padding: 14, gap: 9 }}><Skeleton width="70%" height={17} /><Skeleton width="45%" /><Skeleton width="35%" height={20} /></View>
                </View>
              ))}
            </View>
          ) : own?.failed && !tboOn ? (
            <Problem icon="cloud-offline-outline" title="We couldn't load hotels" text="Check your connection and try again.">
              <PrimaryButton title="Try again" onPress={() => setReload((n) => n + 1)} />
            </Problem>
          ) : on ? (
            <Problem icon="funnel-outline" title="No hotels match" text="Nothing here has everything you picked. Try fewer filters.">
              <PrimaryButton title="Clear filters" onPress={() => setFilters(emptyFilters(q.near))} />
            </Problem>
          ) : (
            <NoHotels name={placeName(q.cityName)} unpriced={unpriced} tboOn={tboSells} onEdit={() => setSheet('edit')} onPlace={(p) => again({ ...q, cityCode: p.code, cityName: p.name, place: null, near: null })} />
          )
        }
        ListFooterComponent={more ? <ActivityIndicator style={{ marginTop: 18 }} color={c.textSecondary} /> : null}
      />

      <FilterSheet visible={sheet === 'filter'} value={filters} near={q.near} tboOn={tboOn} onClose={() => setSheet(null)} onApply={setFilters} />
      <EditSheet visible={sheet === 'edit'} q={q} tboOn={tboSells} onClose={() => setSheet(null)} onSearch={again} />
    </View>
  );
}

const Gap = () => <View style={{ height: 14 }} />;

function NoHotels({ name, unpriced, tboOn, onEdit, onPlace }: { name: string; unpriced: number; tboOn: boolean; onEdit: () => void; onPlace: (p: { code: string; name: string }) => void }) {
  const others = startPlaces(tboOn).filter((p) => placeName(p.name).toLowerCase() !== name.toLowerCase()).slice(0, 8);
  return (
    <Problem
      icon="bed-outline"
      title={unpriced ? 'No rooms for these dates or guests' : `No hotels in ${name || 'this place'} yet`}
      text={unpriced ? 'Try other dates, or fewer guests in each room.' : "We're adding hotels place by place. We have rooms in these:"}
    >
      {unpriced ? <PrimaryButton title="Change dates or guests" onPress={onEdit} /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          {others.map((p) => <Chip key={p.name} label={p.label || p.name} onPress={() => onPlace(p)} />)}
        </View>
      )}
    </Problem>
  );
}

function EditSheet({ visible, q, tboOn, onClose, onSearch }: { visible: boolean; q: HotelQuery; tboOn: boolean; onClose: () => void; onSearch: (q: HotelQuery) => void }) {
  const [draft, setDraft] = useState(q);
  const [picking, setPicking] = useState(false);
  useEffect(() => { if (visible) setDraft(q); }, [visible, q]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Change your search" footer={<PrimaryButton title="Search" icon="search" onPress={() => { onClose(); onSearch(draft); }} />}>
      <FieldRow icon="search" label="Where" value={draft.place || placeName(draft.cityName)} onPress={() => setPicking(true)} />
      <StayFields stay={draft} rooms={draft.rooms} onStay={(st) => setDraft((d) => ({ ...d, ...st }))} onRooms={(rooms) => setDraft((d) => ({ ...d, rooms }))} />
      <PlacePicker visible={picking} tboOn={tboOn} onClose={() => setPicking(false)} onPick={(p: PickedPlace) => setDraft((d) => ({ ...d, ...p }))} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  chips: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  bar: { height: 3, borderRadius: 2 },
});

// Hotels: where, when and who, then search. Below it, searches made before on
// this phone, places to start from, partner hotels with this weekend's real
// prices, and how booking works. Replaces the "coming soon" page.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import {
  addDays, comingWeekend, fmtRange, guestsLabel, oneRoom, placeName, queryKey, queryParams, roomsParam, startPlaces, todayIST, type HotelQuery, type ListItem, type OwnHotel, type StartPlace,
} from '../../lib/hotels';
import { readRecent, saveRecent, useHotelsConfig } from '../../lib/hotelsConfig';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { PressableScale } from '../../components/ui/PressableScale';
import { Skeleton } from '../../components/ui/Skeleton';
import { Card, Chip, HotelPhoto, HotelTopBar, PrimaryButton, SectionTitle, TestBanner, useHotelColors, type IconName } from '../../components/hotels/HotelBits';
import { HotelMiniCard, itemKey } from '../../components/hotels/HotelCard';
import { PlacePicker, type PickedPlace } from '../../components/hotels/PlacePicker';
import { FieldRow, StayFields } from '../../components/hotels/StayFields';

// Where the weekend row starts; each has several partner hotels.
const WEEKEND = ['Manali', 'Shimla', 'Dalhousie', 'Dharamshala', 'Port Blair', 'Havelock'];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'bed-outline', title: 'Pick a hotel', text: 'The price is for your dates and guests, with taxes in it.' },
  { icon: 'chatbubbles-outline', title: 'Partner hotels: send a request', text: 'Nothing to pay. Our team checks the room with the hotel, usually within a few hours.' },
  { icon: 'card-outline', title: 'Pay to confirm', text: 'We send you a secure payment link. The room is yours once it is paid.' },
];

export default function HotelsHomeScreen() {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { tboOn, sandbox } = useHotelsConfig();
  const today = todayIST();

  const [where, setWhere] = useState<PickedPlace | null>(null);
  const [stay, setStay] = useState({ checkIn: addDays(today, 7), checkOut: addDays(today, 9) });
  const [rooms, setRooms] = useState(oneRoom);
  const [picking, setPicking] = useState(false);
  const [recent, setRecent] = useState<HotelQuery[]>([]);

  useFocusEffect(useCallback(() => {
    let alive = true;
    readRecent().then((r) => { if (alive) setRecent(r); });
    return () => { alive = false; };
  }, []));

  const go = (q: HotelQuery) => {
    saveRecent(q);
    router.push({ pathname: '/hotels/results', params: queryParams(q) } as any);
  };
  const search = () => {
    if (!where) { setPicking(true); return; }
    go({ ...where, ...stay, rooms });
  };
  const openPlace = (p: StartPlace) => go({ cityCode: p.code, cityName: p.name, place: null, near: null, ...stay, rooms });

  // Three across: whole rows only.
  const offered = startPlaces(tboOn);
  const places = offered.slice(0, offered.length - (offered.length % 3));
  const tileW = Math.floor((width - 32 - 20) / 3);

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar title="Hotels" fallback="/(tabs)" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12 }}>
          {tboOn && sandbox ? <TestBanner /> : null}
          <Card style={{ paddingTop: 6 }}>
            <FieldRow icon="search" label="Where" value={where?.place || (where ? placeName(where.cityName) : null)} placeholder="City, area, landmark or hotel" onPress={() => setPicking(true)} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginLeft: 33 }} />
            <StayFields stay={stay} rooms={rooms} onStay={setStay} onRooms={setRooms} />
            <PrimaryButton title="Search hotels" icon="search" onPress={search} style={{ marginTop: 8 }} />
          </Card>
        </View>

        {recent.length > 0 ? (
          <View style={s.block}>
            <View style={s.pad}><SectionTitle>Your recent searches</SectionTitle></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
              {recent.map((r) => (
                <Pressable key={queryKey(r)} onPress={() => go(r)} accessibilityRole="button" style={[s.recent, { backgroundColor: c.card, borderColor: c.line }]}>
                  <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text }} numberOfLines={1}>{r.place || placeName(r.cityName)}</Text>
                  <Text style={{ fontSize: 12.5, color: c.muted, marginTop: 3 }} numberOfLines={1}>{fmtRange(r.checkIn, r.checkOut)} · {guestsLabel(r.rooms)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={[s.block, s.pad]}>
          <SectionTitle sub={`For ${fmtRange(stay.checkIn, stay.checkOut)} and ${guestsLabel(rooms)}, as set above`}>Where to?</SectionTitle>
          <View style={s.grid}>
            {places.map((p) => (
              <PressableScale key={p.name} onPress={() => openPlace(p)} wrapperStyle={{ width: tileW }} accessibilityRole="button" accessibilityLabel={`Hotels in ${p.label || p.name}, ${p.note}`}>
                <HotelPhoto uri={p.photo.startsWith('http') ? p.photo : normalizeImageUrl(p.photo)} style={{ width: tileW, height: Math.round(tileW * 0.92), borderRadius: 16 }} />
                <Text style={{ fontSize: 14, fontFamily: fonts.bold, color: c.text, marginTop: 7 }} numberOfLines={1}>{p.label || p.name}</Text>
                <Text style={{ fontSize: 12, color: c.muted }} numberOfLines={1}>{p.note}</Text>
              </PressableScale>
            ))}
          </View>
        </View>

        <WeekendRow />

        <View style={[s.block, s.pad]}>
          <SectionTitle>How booking works</SectionTitle>
          <Card style={{ marginTop: 12, gap: 16 }}>
            {STEPS.map((x) => (
              <View key={x.title} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[s.step, { backgroundColor: c.soft }]}><Ionicons name={x.icon} size={19} color={c.text} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text }}>{x.title}</Text>
                  <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, marginTop: 2 }}>{x.text}</Text>
                </View>
              </View>
            ))}
          </Card>
        </View>
      </ScrollView>
      <PlacePicker visible={picking} tboOn={tboOn} onClose={() => setPicking(false)} onPick={setWhere} />
    </View>
  );
}

/** Partner hotels with a price for the coming weekend, a place at a time. */
function WeekendRow() {
  const c = useHotelColors();
  const weekend = useMemo(() => comingWeekend(), []);
  const [place, setPlace] = useState(WEEKEND[0]);
  const [byPlace, setByPlace] = useState<Record<string, ListItem[]>>({});
  const items = byPlace[place];

  useEffect(() => {
    if (items) return undefined;
    let alive = true;
    const put = (list: ListItem[]) => { if (alive) setByPlace((m) => ({ ...m, [place]: list })); };
    hotelBookingAPI
      .ownHotels({ place, ...weekend, rooms: '2', limit: 24 })
      .then((r: any) => put(((r?.data || []) as OwnHotel[]).filter((h) => Number(h.price?.total) > 0).slice(0, 10).map((hotel) => ({ kind: 'own', hotel }))))
      .catch(() => put([]));
    return () => { alive = false; };
  }, [place, items, weekend]);

  const open = useCallback((it: ListItem) => {
    if (it.kind === 'own') router.push({ pathname: '/hotels/partner/[id]', params: { id: it.hotel.id, in: weekend.checkIn, out: weekend.checkOut, rooms: roomsParam(oneRoom()) } } as any);
  }, [weekend]);

  return (
    <View style={s.block}>
      <View style={s.pad}>
        <SectionTitle sub={`${fmtRange(weekend.checkIn, weekend.checkOut)}, two adults, one room`}>Partner hotels this weekend</SectionTitle>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.rail, { paddingBottom: 12 }]}>
        {WEEKEND.map((p) => <Chip key={p} label={p} on={p === place} onPress={() => setPlace(p)} />)}
      </ScrollView>
      {!items ? (
        <View style={[s.rail, { flexDirection: 'row' }]}>
          {[0, 1].map((i) => (
            <View key={i} style={{ width: 220 }}><Skeleton height={148} radius={16} /><Skeleton width="80%" style={{ marginTop: 10 }} /><Skeleton width="50%" height={12} style={{ marginTop: 8 }} /></View>
          ))}
        </View>
      ) : items.length ? (
        <FlatList horizontal data={items} keyExtractor={itemKey} showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} renderItem={({ item }) => <HotelMiniCard item={item} onPress={open} />} />
      ) : (
        <Text style={[s.pad, { fontSize: 13.5, lineHeight: 19, color: c.muted }]}>No partner rates in {place} for this weekend. Try another place, or search your own dates above.</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  block: { marginTop: 28 },
  pad: { paddingHorizontal: 16 },
  rail: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 16, marginTop: 14 },
  recent: { width: 216, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  step: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

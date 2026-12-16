// A hotel booked at once (TBO): photos, every room type with its rates for the
// stay, then what it has, where it is and its rules. Prices come from a live
// search that lapses after a while; when it has, or when the stay changes, this
// screen runs the search again and waits for the hotel's new prices.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import { distanceLabel, errorCode, errorText, fmtRange, groupOptions, guestsLabel, inr, nightsBetween, nightsLabel, parseQuery, placeName, queryParams, roomsParam, type HotelOption, type HotelQuery, type RoomGroup } from '../../../lib/hotels';
import { useHotelsConfig } from '../../../lib/hotelsConfig';
import { track } from '../../../lib/analytics';
import { PhotoViewer } from '../../../components/ui/PhotoViewer';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Card, GoogleRating, HotelPhoto, HotelTopBar, PrimaryButton, Problem, SectionTitle, Stars, TestBanner, TextLink, useHotelColors } from '../../../components/hotels/HotelBits';
import { Gallery } from '../../../components/hotels/Gallery';
import { Bullets, Fold, RateFacts, money } from '../../../components/hotels/StayBits';
import { StayFields } from '../../../components/hotels/StayFields';

const POLL_MS = 1500;
const MAX_POLLS = 60;
const RATES_SHOWN = 2;

/** TBO writes a room's area as "380 ft". */
const sqft = (size?: string | null) => size?.replace(/^(\d+) ft$/, '$1 sq ft');

export default function TboHotelScreen() {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams() as Record<string, string>;
  const code = String(params.code || '');
  const { sandbox } = useHotelsConfig();
  const [q, setQ] = useState<HotelQuery>(() => parseQuery(params));
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [busy, setBusy] = useState(true);
  const [renewing, setRenewing] = useState(false);
  const run = useRef(0);

  // Read the hotel from the search; run the search again when it has lapsed, or
  // when there isn't one for this stay yet.
  const load = useCallback(async (query: HotelQuery, searchId: string | null) => {
    const mine = ++run.current;
    const stale = () => mine !== run.current;
    setBusy(true);
    setError(null);
    try {
      if (searchId) {
        try {
          const r: any = await hotelBookingAPI.hotel(searchId, code);
          if (!stale()) setData(r.data);
          return;
        } catch (e) {
          if (errorCode(e) !== 'SEARCH_GONE' || !query.cityCode) throw e;
        }
      }
      if (stale()) return;
      setRenewing(true);
      const started: any = await hotelBookingAPI.search({ cityCode: query.cityCode, checkIn: query.checkIn, checkOut: query.checkOut, rooms: roomsParam(query.rooms), nationality: 'IN' });
      const id = started.data.searchId;
      for (let i = 0; i < MAX_POLLS && !stale(); i++) {
        const r: any = await hotelBookingAPI.results(id);
        if (r.data.status !== 'searching') break;
        await new Promise((ok) => setTimeout(ok, POLL_MS));
      }
      if (stale()) return;
      const r: any = await hotelBookingAPI.hotel(id, code);
      if (!stale()) setData(r.data);
    } catch (e) {
      if (!stale()) setError({ code: errorCode(e), text: errorText(e, "We couldn't load this hotel.") });
    } finally {
      if (!stale()) { setBusy(false); setRenewing(false); }
    }
  }, [code]);

  useEffect(() => {
    load(q, params.search || null);
    track('hotel_view', { hotelId: code, kind: 'instant' });
    return () => { run.current += 1; };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeStay = (patch: Partial<HotelQuery>) => {
    const next = { ...q, ...patch };
    setQ(next);
    load(next, null);
  };

  const groups = useMemo(() => groupOptions(data?.options), [data]);
  const hotel = data?.hotel;
  const name = hotel?.name || params.title || 'Hotel';
  const nights = nightsBetween(q.checkIn, q.checkOut);
  const toResults = () => router.dismissTo({ pathname: '/hotels/results', params: queryParams(q) } as any);

  const book = (o: HotelOption) => {
    router.push({
      pathname: '/hotels/checkout',
      params: { ...queryParams(q), search: data.search.searchId, hotel: code, option: o.id },
    } as any);
  };

  if (error && (!hotel || error.code === 'HOTEL_GONE')) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <HotelTopBar title={name} />
        {error.code === 'HOTEL_GONE' ? (
          <Problem icon="bed-outline" title="No rooms left for these dates" text={`This hotel has nothing to sell for ${fmtRange(q.checkIn, q.checkOut)}. Other hotels may still have rooms.`}>
            <PrimaryButton title="See other hotels" onPress={toResults} />
          </Problem>
        ) : error.code === 'SEARCH_GONE' || error.code === 'HOTELS_OFF' ? (
          <Problem icon="time-outline" title="These prices have timed out" text="Search again to see current rooms and prices.">
            <PrimaryButton title="Search hotels" onPress={() => router.dismissTo('/hotels' as any)} />
          </Problem>
        ) : (
          <Problem icon="cloud-offline-outline" title="We couldn't load this hotel" text={error.text}>
            <PrimaryButton title="Try again" onPress={() => load(q, data?.search?.searchId || params.search || null)} />
          </Problem>
        )}
      </View>
    );
  }

  if (!hotel) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <HotelTopBar title={name} />
        {params.photo ? <HotelPhoto uri={params.photo} style={{ width: '100%', height: 270 }} /> : <Skeleton height={270} radius={0} />}
        <View style={{ padding: 16, gap: 12 }}>
          {renewing ? <Renewing /> : null}
          <Skeleton width="70%" height={24} /><Skeleton width="50%" /><Skeleton height={130} radius={18} /><Skeleton height={200} radius={18} />
        </View>
      </View>
    );
  }

  const o = hotel.overview || {};
  const about = [o.location, o.rooms, o.dining, o.amenities].filter((x: any) => typeof x === 'string' && x);
  const facilities: { key: string; label: string; items: string[] }[] = hotel.facilityGroups?.length ? hotel.facilityGroups : hotel.facilities?.length ? [{ key: 'all', label: 'Facilities', items: hotel.facilities }] : [];
  const fees = [...(hotel.fees?.mandatory || [])];
  const optional = [...(hotel.fees?.optional || [])];
  const feeLine = (f: any) => `${f.label}: ${money(f.amount, f.currency)}${f.per ? ` ${f.per}` : ''}`;
  const mapUrl = hotel.lat && hotel.lng ? `https://www.google.com/maps/search/?api=1&query=${hotel.lat},${hotel.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([hotel.name, hotel.address].filter(Boolean).join(', '))}`;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar title={hotel.name} sub={placeName(hotel.cityName || q.cityName)} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <Gallery images={hotel.images?.length ? hotel.images : hotel.image ? [hotel.image] : []} name={hotel.name} />
        <View style={{ padding: 16, gap: 24 }}>
          <View>
            <Stars n={hotel.stars} size={13} />
            <Text style={[s.name, { color: c.text }]} accessibilityRole="header">{hotel.name}</Text>
            <View style={{ marginTop: 8 }}><GoogleRating google={hotel.google} long /></View>
            <Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary, marginTop: 8 }}>{[hotel.area, hotel.distances?.[0]?.text].filter(Boolean).join(' · ') || hotel.address}</Text>
            <View style={{ marginTop: 8, alignSelf: 'flex-start' }}><TextLink title="View on map" icon="map-outline" onPress={() => Linking.openURL(mapUrl).catch(() => {})} /></View>
          </View>
          {sandbox ? <TestBanner /> : null}

          <Card style={{ paddingVertical: 4 }}>
            {q.cityCode ? (
              <StayFields stay={q} rooms={q.rooms} onStay={changeStay} onRooms={(rooms) => changeStay({ rooms })} />
            ) : (
              <Text style={{ fontSize: 14, lineHeight: 21, color: c.textSecondary, paddingVertical: 10 }}>{fmtRange(q.checkIn, q.checkOut)} · {guestsLabel(q.rooms)}</Text>
            )}
          </Card>

          <View>
            <SectionTitle sub={`For ${nightsLabel(nights)}, ${guestsLabel(q.rooms)}. Taxes and fees are included.`}>Choose your room</SectionTitle>
            {renewing ? <View style={{ marginTop: 12 }}><Renewing /></View> : null}
            {error && !renewing ? (
              <Card style={{ marginTop: 12, gap: 8 }}>
                <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.text }}>{error.text}</Text>
                <TextLink title="Try again" icon="refresh" onPress={() => load(q, null)} />
              </Card>
            ) : null}
            <View style={{ gap: 14, marginTop: 12, opacity: busy || error ? 0.45 : 1 }} pointerEvents={busy || error ? 'none' : 'auto'}>
              {groups.map((g) => <RoomCard key={g.name} group={g} nights={nights} rooms={q.rooms.length} onBook={book} />)}
            </View>
          </View>

          {about.length || o.headline ? (
            <View>
              <SectionTitle>About this hotel</SectionTitle>
              {o.headline ? <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text, marginTop: 8 }}>{o.headline}</Text> : null}
              <LongText paragraphs={about} />
              {o.renovations ? <View style={{ backgroundColor: c.warnBg, borderRadius: 12, padding: 12, marginTop: 12 }}><Text style={{ fontSize: 13, lineHeight: 18, color: c.warn }}>{o.renovations}</Text></View> : null}
            </View>
          ) : null}

          {facilities.length ? (
            <View>
              <SectionTitle>What it has</SectionTitle>
              <Card style={{ marginTop: 10, paddingVertical: 6 }}>
                {facilities.map((g, i) => (
                  <View key={g.key} style={i ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : undefined}>
                    <Fold title={g.label} open={i === 0}><Bullets lines={g.items} limit={8} /></Fold>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}

          {hotel.nearby?.length ? (
            <View>
              <SectionTitle>Around it</SectionTitle>
              <Card style={{ marginTop: 10, gap: 9 }}>
                {hotel.nearby.slice(0, 8).map((n: any, i: number) => (
                  <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                    <Text style={{ flex: 1, fontSize: 14, color: c.text }} numberOfLines={1}>{n.name}</Text>
                    <Text style={{ fontSize: 13.5, color: c.muted }}>{distanceLabel(n.km)}</Text>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}

          <View>
            <SectionTitle>Good to know</SectionTitle>
            <Card style={{ marginTop: 10, gap: 12 }}>
              {hotel.checkInTime || hotel.checkOutTime ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}><Text style={{ fontSize: 12.5, color: c.muted }}>Check-in from</Text><Text style={s.time}><Text style={{ color: c.text }}>{hotel.checkInTime || 'Ask the hotel'}</Text></Text></View>
                  <View style={{ flex: 1 }}><Text style={{ fontSize: 12.5, color: c.muted }}>Check-out by</Text><Text style={s.time}><Text style={{ color: c.text }}>{hotel.checkOutTime || 'Ask the hotel'}</Text></Text></View>
                </View>
              ) : null}
              {fees.length ? <View><Text style={[s.small, { color: c.text }]}>The hotel may charge</Text><Bullets lines={fees.map(feeLine)} limit={5} /></View> : null}
              {optional.length ? <View><Text style={[s.small, { color: c.text }]}>Extras at the hotel</Text><Bullets lines={optional.map(feeLine)} limit={5} /></View> : null}
              {hotel.rules?.length ? <View><Text style={[s.small, { color: c.text }]}>Hotel rules</Text><Bullets lines={hotel.rules} limit={4} /></View> : null}
              {hotel.address ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textSecondary }}>{hotel.address}</Text> : null}
            </Card>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Renewing() {
  const c = useHotelColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={c.textSecondary} />
      <Text style={{ fontSize: 13.5, color: c.textSecondary }}>Getting current rooms and prices. This can take up to a minute…</Text>
    </View>
  );
}

function LongText({ paragraphs }: { paragraphs: string[] }) {
  const c = useHotelColors();
  const [all, setAll] = useState(false);
  if (!paragraphs.length) return null;
  return (
    <View style={{ marginTop: 8, gap: 8 }}>
      {(all ? paragraphs : paragraphs.slice(0, 1)).map((t, i) => <Text key={i} style={{ fontSize: 14, lineHeight: 21, color: c.textSecondary }}>{t}</Text>)}
      {paragraphs.length > 1 ? <Pressable onPress={() => setAll((x) => !x)} hitSlop={8} accessibilityRole="button"><Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: c.text }}>{all ? 'Show less' : 'Read more'}</Text></Pressable> : null}
    </View>
  );
}

/** A room type: its photos, bed and view, and its rates, cheapest first. */
function RoomCard({ group, nights, rooms, onBook }: { group: RoomGroup; nights: number; rooms: number; onBook: (o: HotelOption) => void }) {
  const c = useHotelColors();
  const [all, setAll] = useState(false);
  const [photos, setPhotos] = useState(false);
  const info = group.roomInfo;
  const pics = group.room?.photos || [];
  const shown = all ? group.options : group.options.slice(0, RATES_SHOWN);
  const facts = [info?.bed, sqft(group.room?.size), info?.view].filter(Boolean).join(' · ');
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      {pics.length ? (
        <Pressable onPress={() => setPhotos(true)} accessibilityRole="imagebutton" accessibilityLabel={`Photos of ${group.title}`}>
          <HotelPhoto uri={pics[0]} style={{ width: '100%', height: 160 }} />
          {pics.length > 1 ? <View style={s.pics}><Ionicons name="images-outline" size={13} color="#fff" /><Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{pics.length}</Text></View> : null}
        </Pressable>
      ) : null}
      <View style={{ padding: 15 }}>
        <Text style={{ fontSize: 17, lineHeight: 22, fontFamily: fonts.extrabold, letterSpacing: -0.3, color: c.text }}>{group.title}</Text>
        {facts ? <Text style={{ fontSize: 13, color: c.muted, marginTop: 3 }}>{facts}</Text> : null}
        {info?.amenities?.length ? <Text style={{ fontSize: 13, lineHeight: 18, color: c.textSecondary, marginTop: 6 }} numberOfLines={2}>{info.amenities.join(' · ')}</Text> : null}
      </View>
      {shown.map((o) => (
        <View key={o.id} style={{ padding: 15, gap: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          <RateFacts option={o} limit={3} />
          {o.cancelText?.length ? <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.muted }}>{o.cancelText.join(' ')}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontFamily: fonts.extrabold, letterSpacing: -0.4, color: c.text }}>{inr(o.price.perNight)}<Text style={{ fontSize: 12, fontFamily: fonts.medium, letterSpacing: 0, color: c.muted }}> /night</Text></Text>
              <Text style={{ fontSize: 12.5, color: c.muted }}>{inr(o.price.total)} for {nightsLabel(nights)}{rooms > 1 ? `, ${rooms} rooms` : ''}</Text>
            </View>
            <PrimaryButton title={rooms > 1 ? `Book ${rooms} rooms` : 'Book'} onPress={() => onBook(o)} style={{ minHeight: 44 }} />
          </View>
          {o.payAtHotel?.length ? <Text style={{ fontSize: 12.5, color: c.warn }}>Plus {o.payAtHotel.map((x) => money(x.price, x.currency)).join(' + ')} paid at the hotel</Text> : null}
        </View>
      ))}
      {group.options.length > RATES_SHOWN ? (
        <Pressable onPress={() => setAll((x) => !x)} accessibilityRole="button" style={[s.more, { borderTopColor: c.line }]}>
          <Text style={{ fontSize: 14, fontFamily: fonts.bold, color: c.text }}>{all ? 'Show fewer rates' : `${group.options.length - RATES_SHOWN} more rate${group.options.length - RATES_SHOWN === 1 ? '' : 's'} for this room`}</Text>
        </Pressable>
      ) : null}
      {pics.length ? <PhotoViewer visible={photos} images={pics} onClose={() => setPhotos(false)} /> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  name: { fontSize: 26, lineHeight: 32, fontFamily: fonts.extrabold, letterSpacing: -0.6, marginTop: 6 },
  time: { fontSize: 15, fontFamily: fonts.bold, marginTop: 1 },
  small: { fontSize: 13.5, fontFamily: fonts.bold, marginBottom: 6 },
  pics: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  more: { alignItems: 'center', justifyContent: 'center', minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth },
});

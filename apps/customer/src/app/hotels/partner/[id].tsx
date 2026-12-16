// One of our partner hotels: every room type and meal plan priced for the
// guest's dates and party, taxes in. Booking is a request: no payment now; our
// desk confirms the room with the hotel and sends a payment link. When the same
// hotel can also be booked at once through TBO, that's offered above.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import {
  MEAL_LABEL, PLAN_MEAL, errorText, fmtDay, guestsLabel, inr, nightsBetween, nightsLabel, parseRooms, placeName, queryParams, roomsParam, usableStay, type OwnHotel,
} from '../../../lib/hotels';
import { useHotelPhotos } from '../../../lib/hotelPhotos';
import { track } from '../../../lib/analytics';
import { Skeleton } from '../../../components/ui/Skeleton';
import { CheckoutBar } from '../../../components/booking/CheckoutBar';
import { Card, Fact, GoogleRating, HotelTopBar, PartnerBadge, PilgrimFacts, PrimaryButton, Problem, SectionTitle, Stars, TextLink, useHotelColors, type IconName } from '../../../components/hotels/HotelBits';
import { Gallery } from '../../../components/hotels/Gallery';
import { RequestSheet, type Choice, type RequestResult } from '../../../components/hotels/RequestSheet';
import { StayFields } from '../../../components/hotels/StayFields';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'chatbubble-ellipses-outline', title: 'Send a request', text: 'Pick your room and meals. Nothing to pay now.' },
  { icon: 'call-outline', title: 'We check with the hotel', text: 'Usually within a few hours. Then we call or message you.' },
  { icon: 'card-outline', title: 'Pay to confirm', text: 'You get a secure payment link. Your booking is confirmed once it is paid.' },
];

export default function PartnerHotelScreen() {
  const c = useHotelColors();
  const p = useLocalSearchParams<{ id: string; in?: string; out?: string; rooms?: string }>();
  const id = String(p.id || '');
  const { user } = useAuth();
  const uid = (user as any)?.uid || '';
  const [stay, setStay] = useState(() => usableStay(p.in, p.out));
  const [rooms, setRooms] = useState(() => parseRooms(p.rooms || '2'));
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const stayKey = `${stay.checkIn}|${stay.checkOut}|${roomsParam(rooms)}`;

  const [data, setData] = useState<{ hotel: OwnHotel; instant?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ gone: boolean; text: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState<{ result: RequestResult; choice: Choice } | null>(null);
  const [offer, setOffer] = useState<{ key: string; d: any } | null>(null);
  const hotel = data?.hotel;
  const photos = useHotelPhotos(hotel?.photoQuery, 8);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    hotelBookingAPI
      .ownHotel(id, { checkIn: stay.checkIn, checkOut: stay.checkOut, rooms: roomsParam(rooms) })
      .then((r: any) => { if (alive) setData(r?.data || null); })
      .catch((e: any) => { if (alive) setError({ gone: e?.status === 404 || e?.status === 400, text: errorText(e, "We couldn't load this hotel.") }); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, stayKey, reload]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (id) track('hotel_view', { hotelId: id, kind: 'partner' }); }, [id]);

  // The same hotel bookable at once? Asked for each stay (and each account: in
  // test mode the server offers it to our testers only).
  const canBeInstant = !!data?.instant;
  const offerKey = `${id}|${stayKey}|${uid}`;
  useEffect(() => {
    if (!canBeInstant) return undefined;
    let alive = true;
    hotelBookingAPI
      .ownHotelInstant(id, { checkIn: stay.checkIn, checkOut: stay.checkOut, rooms: roomsParam(rooms) })
      .then((r: any) => { if (alive) setOffer({ key: offerKey, d: r?.data?.available ? r.data : null }); })
      .catch(() => { if (alive) setOffer({ key: offerKey, d: null }); });
    return () => { alive = false; };
  }, [offerKey, canBeInstant]); // eslint-disable-line react-hooks/exhaustive-deps
  const instant = canBeInstant && offer?.key === offerKey ? offer.d : null;
  const checkingInstant = canBeInstant && offer?.key !== offerKey;

  // Keep the picked room if it's still priced for the new stay; else the cheapest.
  const options = useMemo<Choice[]>(
    () => (hotel?.rooms || []).flatMap((r) => r.options.filter((o) => Number(o.total) > 0).map((o) => ({ ...o, total: o.total as number, roomName: r.name }))),
    [hotel],
  );
  useEffect(() => {
    setChoice((cur) => options.find((o) => cur && o.roomName === cur.roomName && o.mealPlan === cur.mealPlan) || [...options].sort((a, b) => a.total - b.total)[0] || null);
  }, [options]);

  if (sent && hotel) return <Sent hotel={hotel} sent={sent} stay={stay} guests={guestsLabel(rooms)} />;

  if (!hotel) {
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <HotelTopBar title="Hotel" />
        {error ? (
          error.gone ? (
            <Problem title="This hotel isn't on offer any more" text="It may have been taken off our list.">
              <PrimaryButton title="See other hotels" onPress={() => router.replace('/hotels' as any)} />
            </Problem>
          ) : (
            <Problem icon="cloud-offline-outline" title="We couldn't load this hotel" text={error.text}>
              <PrimaryButton title="Try again" onPress={() => setReload((n) => n + 1)} />
            </Problem>
          )
        ) : (
          <View>
            <Skeleton height={270} radius={0} />
            <View style={{ padding: 16, gap: 12 }}><Skeleton width="70%" height={24} /><Skeleton width="50%" /><Skeleton height={130} radius={18} /><Skeleton height={180} radius={18} /></View>
          </View>
        )}
      </View>
    );
  }

  const where = [hotel.area, hotel.city].filter(Boolean).join(', ');
  const mapUrl = hotel.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([hotel.name, where].filter(Boolean).join(', '))}`;
  const lowest = options.length ? Math.min(...options.map((o) => o.total)) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar title={hotel.name} sub={placeName(hotel.city)} />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <Gallery images={photos} name={hotel.name} />
        <View style={{ padding: 16, gap: 22 }}>
          <View>
            <View style={s.badges}>
              <PartnerBadge />
              <Stars n={hotel.starRating} size={13} />
            </View>
            <Text style={[s.name, { color: c.text }]} accessibilityRole="header">{hotel.name}</Text>
            <View style={{ marginTop: 8 }}><GoogleRating google={hotel.google} long /></View>
            <Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary, marginTop: 8 }}>{hotel.address || where}</Text>
            <View style={{ marginTop: 8, alignSelf: 'flex-start' }}><TextLink title="View on map" icon="map-outline" onPress={() => Linking.openURL(mapUrl).catch(() => {})} /></View>
            {hotel.pilgrim ? (
              <View style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><PilgrimFacts a={hotel.pilgrim} /></View>
                {hotel.pilgrim.note ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textSecondary, marginTop: 8 }}>{hotel.pilgrim.note}</Text> : null}
              </View>
            ) : null}
          </View>

          <Card style={{ paddingVertical: 4 }}>
            <StayFields stay={stay} rooms={rooms} onStay={setStay} onRooms={setRooms} />
          </Card>

          {checkingInstant ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={c.textSecondary} />
              <Text style={{ fontSize: 13, color: c.textSecondary }}>Checking whether you can book this hotel at once…</Text>
            </View>
          ) : null}
          {instant ? (
            <Card style={{ backgroundColor: c.goodBg, borderColor: 'transparent', gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="flash" size={17} color={c.good} />
                <Text style={{ fontSize: 16, fontFamily: fonts.extrabold, color: c.text }}>Book at once</Text>
                {lowest != null && instant.price.total < lowest ? <Fact text="Lowest price" tone="good" /> : null}
              </View>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textSecondary }}>
                Rooms are open for your dates. Pay now and it&apos;s confirmed straight away.{'\n'}
                {[instant.roomName, MEAL_LABEL[instant.meal], instant.refundable ? 'Free cancellation' : null].filter(Boolean).join(' · ')}
              </Text>
              {instant.testRates ? <Text style={{ fontSize: 12.5, color: c.warn }}>Test prices: hotel booking is in testing, so this isn&apos;t a real booking yet.</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <View>
                  <Text style={{ fontSize: 20, fontFamily: fonts.extrabold, color: c.text }}>{inr(instant.price.total)}</Text>
                  <Text style={{ fontSize: 12, color: c.muted }}>from, for {nightsLabel(nights)}, incl. taxes</Text>
                </View>
                <PrimaryButton
                  title="See rooms"
                  onPress={() => router.push({
                    pathname: '/hotels/hotel/[code]',
                    params: { ...queryParams({ cityCode: instant.query?.cityCode || '', cityName: instant.query?.cityName || hotel.city || '', ...stay, rooms }), code: instant.code, search: instant.searchId, title: hotel.name },
                  } as any)}
                />
              </View>
            </Card>
          ) : null}

          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <SectionTitle sub={`For ${nightsLabel(nights)}, ${guestsLabel(rooms)}. Taxes are included.`}>{instant ? 'Or ask for our partner rate' : 'Choose your room and meals'}</SectionTitle>
              {loading ? <ActivityIndicator size="small" color={c.textSecondary} /> : null}
            </View>
            {error ? <Text style={{ fontSize: 13.5, color: c.bad, marginTop: 8 }}>{error.text}</Text> : null}
            <View style={{ gap: 12, marginTop: 12, opacity: loading ? 0.5 : 1 }} pointerEvents={loading ? 'none' : 'auto'}>
              {(hotel.rooms || []).map((room) => {
                const priced = room.options.filter((o) => Number(o.total) > 0);
                return (
                  <Card key={room.name} style={{ padding: 0, overflow: 'hidden' }}>
                    <View style={[s.roomHead, { backgroundColor: c.soft }]}>
                      <Text style={{ flex: 1, fontSize: 15.5, fontFamily: fonts.bold, color: c.text }}>{room.name}</Text>
                      {room.maxOccupancy ? <Text style={{ fontSize: 12.5, color: c.muted }}>Up to {room.maxOccupancy} guests</Text> : null}
                    </View>
                    {priced.length ? priced.map((o, i) => {
                      const on = choice?.roomName === room.name && choice?.mealPlan === o.mealPlan;
                      const same = instant?.byMeal?.[PLAN_MEAL[o.mealPlan]];
                      return (
                        <Pressable
                          key={o.mealPlan}
                          onPress={() => { Haptics.selectionAsync().catch(() => {}); setChoice({ ...o, total: o.total as number, roomName: room.name }); }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={`${room.name}, ${o.label}, ${inr(o.total)} for ${nightsLabel(nights)}`}
                          style={[s.option, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }, on && { backgroundColor: c.bk.tint }]}
                        >
                          <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={21} color={on ? c.text : c.textTertiary} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14.5, fontFamily: fonts.semibold, color: c.text }}>{o.label}</Text>
                            {same && (o.total as number) < same.total ? <View style={{ flexDirection: 'row', marginTop: 4 }}><Fact text="Lowest price" tone="good" /></View> : null}
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={{ fontSize: 16.5, fontFamily: fonts.extrabold, color: c.text }}>{inr(o.total)}</Text>
                            <Text style={{ fontSize: 12, color: c.muted }}>{inr(o.perNight)} a night</Text>
                          </View>
                        </Pressable>
                      );
                    }) : (
                      <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted, padding: 15 }}>No price for these dates or guests. Try other dates, or fewer guests in each room.</Text>
                    )}
                  </Card>
                );
              })}
            </View>
          </View>

          <View>
            <SectionTitle>How it works</SectionTitle>
            <Card style={{ marginTop: 12, gap: 15 }}>
              {STEPS.map((x) => (
                <View key={x.title} style={{ flexDirection: 'row', gap: 12 }}>
                  <Ionicons name={x.icon} size={20} color={c.text} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14.5, fontFamily: fonts.bold, color: c.text }}>{x.title}</Text>
                    <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, marginTop: 1 }}>{x.text}</Text>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        </View>
      </ScrollView>
      <CheckoutBar
        amount={choice ? inr(choice.total) : null}
        line={choice ? `${choice.roomName} · ${choice.label}` : 'No price for these dates'}
        hint={choice ? `${nightsLabel(nights)}, incl. taxes` : 'Try other dates or guests'}
        title="Request"
        icon={null}
        onPress={() => setAsking(true)}
        disabled={!choice || loading}
        barBg={c.card}
      />
      <RequestSheet
        visible={asking}
        hotel={hotel}
        choice={choice}
        stay={stay}
        rooms={rooms}
        onClose={() => setAsking(false)}
        onDone={(result) => {
          setAsking(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setSent({ result, choice: choice! });
        }}
      />
    </View>
  );
}

function Sent({ hotel, sent, stay, guests }: { hotel: OwnHotel; sent: { result: RequestResult; choice: Choice }; stay: { checkIn: string; checkOut: string }; guests: string }) {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const { result, choice } = sent;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.page }} contentContainerStyle={{ paddingTop: insets.top + 48, paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
      <View style={{ alignItems: 'center' }}>
        <View style={[s.tick, { backgroundColor: c.goodBg }]}><Ionicons name="checkmark" size={36} color={c.good} /></View>
        <Text style={[s.name, { color: c.text, textAlign: 'center', marginTop: 16 }]} accessibilityRole="header">{result.existing ? 'We already have your request' : 'Request sent'}</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: c.textSecondary, textAlign: 'center', marginTop: 8 }}>
          We&apos;re checking your room with {hotel.name} and will reach you on {result.phone}, usually within a few hours.
        </Text>
      </View>
      <Card style={{ marginTop: 26, gap: 12 }}>
        <Pressable
          onPress={() => { Clipboard.setStringAsync(result.reference).catch(() => {}); Toast.show({ type: 'success', text1: 'Reference copied' }); }}
          accessibilityRole="button"
          accessibilityLabel={`Your reference ${result.reference}. Copy`}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <View>
            <Text style={{ fontSize: 12.5, color: c.muted }}>Your reference</Text>
            <Text style={{ fontSize: 19, fontFamily: fonts.extrabold, color: c.text, marginTop: 1 }}>{result.reference}</Text>
          </View>
          <Ionicons name="copy-outline" size={20} color={c.textSecondary} />
        </Pressable>
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
        <Text style={{ fontSize: 14.5, lineHeight: 21, color: c.textSecondary }}>
          {choice.roomName} · {choice.label}{'\n'}{fmtDay(stay.checkIn)} – {fmtDay(stay.checkOut)}{'\n'}{guests}
        </Text>
        <Text style={{ fontSize: 16, fontFamily: fonts.bold, color: c.text }}>{inr(result.total)} <Text style={{ fontSize: 12.5, fontFamily: fonts.medium, color: c.muted }}>incl. taxes, to pay once we confirm</Text></Text>
      </Card>
      <PrimaryButton title="Back to hotels" onPress={() => router.dismissTo('/hotels' as any)} style={{ marginTop: 24 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  badges: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 26, lineHeight: 32, fontFamily: fonts.extrabold, letterSpacing: -0.6, marginTop: 10 },
  roomHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, paddingVertical: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 15, paddingVertical: 14 },
  tick: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
});

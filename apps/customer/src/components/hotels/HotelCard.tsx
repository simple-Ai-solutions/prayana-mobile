// One hotel in a list: the photo, what kind of place it is, where, and the
// price for the stay with everything in it. Partner hotels (booked on request)
// and TBO hotels (booked at once) share the card; the line above the price
// says which, so nobody expects a room the hotel hasn't confirmed.
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { MEAL_LABEL, PLAN_LABEL, distanceLabel, fmtShort, inr, nightsLabel, type ListItem } from '../../lib/hotels';
import { PressableScale } from '../ui/PressableScale';
import { Fact, GoogleRating, HotelPhoto, OwnHotelPhoto, PartnerBadge, PilgrimFacts, Stars, useHotelColors } from './HotelBits';

export const itemKey = (it: ListItem) => (it.kind === 'own' ? `own-${it.hotel.id}` : `tbo-${it.hotel.code}`);

export const HotelCard = memo(function HotelCard({ item, nights, rooms, place, breakfast = false, onPress }: {
  item: ListItem; nights: number; rooms: number;
  /** The spot distances are measured from. */
  place?: string | null;
  /** Breakfast was asked for: the price is the hotel's cheapest, so say when it comes without. */
  breakfast?: boolean;
  onPress: (item: ListItem) => void;
}) {
  const c = useHotelColors();
  const own = item.kind === 'own' ? item.hotel : null;
  const tbo = item.kind === 'tbo' ? item.hotel : null;
  const price = item.hotel.price;
  const stars = own ? own.starRating : tbo!.stars;
  const away = distanceLabel(item.hotel.distanceKm);
  const where = own ? [own.area, own.city].filter(Boolean).filter((x, i, a) => i === 0 || !String(a[0]).includes(String(x))).join(', ') : [tbo!.area, tbo!.nearby].filter(Boolean).join(' · ') || tbo!.address;
  const meal = own ? (price?.mealPlan && price.mealPlan !== 'EP' ? PLAN_LABEL[price.mealPlan] : null) : tbo!.cheapestMeal && tbo!.cheapestMeal !== 'room' ? MEAL_LABEL[tbo!.cheapestMeal] : null;
  const freeUntil = tbo?.cheapestRefundable ? fmtShort(tbo.freeCancelUntil) : '';

  return (
    <PressableScale
      onPress={() => onPress(item)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${item.hotel.name}${stars ? `, ${stars} stars` : ''}${price ? `, ${inr(price.perNight)} a night` : ''}`}
      style={[s.card, { backgroundColor: c.card, borderColor: c.line }]}
    >
      {own ? <OwnHotelPhoto query={own.photoQuery} style={s.photo} /> : <HotelPhoto uri={tbo!.image} style={s.photo} />}
      {own ? <View style={s.onPhoto}><PartnerBadge /></View> : null}
      <View style={s.body}>
        <View style={s.topLine}>
          <Stars n={stars} />
          <GoogleRating google={item.hotel.google} />
        </View>
        <Text style={[s.name, { color: c.text }]} numberOfLines={2}>{item.hotel.name}</Text>
        {away || where ? (
          <View style={s.where}>
            <Ionicons name="location-outline" size={13} color={c.muted} />
            <Text style={{ flex: 1, fontSize: 13, color: c.muted }} numberOfLines={1}>{[away ? `${away} from ${place || 'your spot'}` : '', where].filter(Boolean).join(' · ')}</Text>
          </View>
        ) : null}
        <View style={s.facts}>
          {meal ? <Fact icon="restaurant-outline" text={meal} /> : breakfast ? <Fact icon="restaurant-outline" text="Breakfast costs more" tone="warn" /> : null}
          {tbo && !tbo.cheapestRefundable ? <Fact text={tbo.refundable ? 'Refundable rates too' : 'Non-refundable'} /> : null}
          {tbo?.cheapestRefundable ? <Fact icon="checkmark" text={freeUntil ? `Free cancellation till ${freeUntil}` : 'Refundable'} tone="good" /> : null}
          <PilgrimFacts a={own ? own.pilgrim : tbo!.amenities} />
        </View>
        <View style={[s.foot, { borderTopColor: c.line }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: c.muted }}>{own ? 'Book on request' : 'Confirmed at once'}</Text>
            <Text style={{ fontSize: 12, color: c.muted, marginTop: 2 }}>
              {price ? `${inr(price.total)} for ${nightsLabel(nights)}${rooms > 1 ? `, ${rooms} rooms` : ''}` : 'Ask us for the price'}
            </Text>
          </View>
          {price ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[s.price, { color: c.text }]}>{inr(price.perNight)}<Text style={{ fontSize: 12, fontFamily: fonts.medium, color: c.muted }}> /night</Text></Text>
              <Text style={{ fontSize: 11, color: c.muted }}>incl. taxes</Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
});

/** The narrow card for a sideways row on the hotels home page. */
export const HotelMiniCard = memo(function HotelMiniCard({ item, onPress }: { item: ListItem; onPress: (item: ListItem) => void }) {
  const c = useHotelColors();
  const own = item.kind === 'own' ? item.hotel : null;
  const tbo = item.kind === 'tbo' ? item.hotel : null;
  return (
    <PressableScale onPress={() => onPress(item)} wrapperStyle={{ width: 220 }} accessibilityRole="button" accessibilityLabel={`${item.hotel.name}, ${inr(item.hotel.price?.perNight)} a night`}>
      {own ? <OwnHotelPhoto query={own.photoQuery} style={s.mini} /> : <HotelPhoto uri={tbo!.image} style={s.mini} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
        <Stars n={own ? own.starRating : tbo!.stars} size={10} />
        <GoogleRating google={item.hotel.google} />
      </View>
      <Text style={{ fontSize: 14.5, fontFamily: fonts.bold, color: c.text, marginTop: 3 }} numberOfLines={1}>{item.hotel.name}</Text>
      {item.hotel.price ? (
        <Text style={{ fontSize: 13, color: c.muted, marginTop: 2 }}>
          <Text style={{ fontFamily: fonts.bold, color: c.text }}>{inr(item.hotel.price.perNight)}</Text> a night, incl. taxes
        </Text>
      ) : null}
    </PressableScale>
  );
});

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  photo: { width: '100%', height: 186 },
  onPhoto: { position: 'absolute', top: 12, left: 12 },
  body: { padding: 14 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 18 },
  name: { fontSize: 17, lineHeight: 22, fontFamily: fonts.extrabold, letterSpacing: -0.3, marginTop: 5 },
  where: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 12, paddingTop: 11 },
  price: { fontSize: 20, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  mini: { width: 220, height: 148, borderRadius: 16 },
});

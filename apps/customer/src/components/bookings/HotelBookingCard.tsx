// One hotel booking in My Bookings: the hotel, the dates, where it stands and
// what was paid. Opens the booking page, which has the confirmation number, the
// cancellation and help.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { fmtDay, fmtRange, guestsLabel, inr, nightsLabel, todayIST, type HotelBooking } from '../../lib/hotels';
import { Card, HotelPhoto, OwnHotelPhoto, useHotelColors } from '../hotels/HotelBits';

export { filterHotelBookings, type HotelBooking } from '../../lib/hotels';

export function HotelBookingCard({ booking: b }: { booking: HotelBooking }) {
  const c = useHotelColors();
  const h = b.hotel || {};
  const stay = b.stay || {};
  const over = !!stay.checkOut && stay.checkOut < todayIST();
  const tones = {
    good: { fg: c.good, bg: c.goodBg }, warn: { fg: c.warn, bg: c.warnBg }, bad: { fg: c.bad, bg: c.badBg }, plain: { fg: c.textSecondary, bg: c.soft },
  };
  const [label, tone]: [string, keyof typeof tones] = b.payLater?.due ? ['Payment due', 'warn'] : (({
    confirmed: over ? ['Stay over', 'plain'] : ['Confirmed', 'good'],
    booking: ['Confirming', 'warn'],
    payment_pending: ['Not paid yet', 'warn'],
    cancelling: ['Cancelling', 'warn'],
    cancelled: ['Cancelled', 'plain'],
    failed: ['Not confirmed', 'bad'],
    expired: ['Not paid', 'plain'],
  } as Record<string, [string, keyof typeof tones]>)[b.status] || ['In progress', 'plain']);
  const dates = fmtRange(stay.checkIn, stay.checkOut) || fmtDay(stay.checkIn);

  return (
    <Pressable
      onPress={() => router.push(`/hotels/booking/${b.id}` as any)}
      accessibilityRole="button"
      accessibilityLabel={`${h.name || 'Hotel'}, ${dates}, ${label}`}
    >
      <Card style={{ flexDirection: 'row', gap: 14, padding: 12 }}>
        {h.image || b.supplier !== 'own'
          ? <HotelPhoto uri={h.image} style={s.photo} iconSize={24} />
          : <OwnHotelPhoto query={[h.name, h.address].filter(Boolean).join(', ')} style={s.photo} iconSize={24} />}
        <View style={{ flex: 1, gap: 4 }}>
          <View style={[s.pill, { backgroundColor: tones[tone].bg }]}><Text style={{ fontSize: 11.5, fontFamily: fonts.bold, color: tones[tone].fg }}>{label}</Text></View>
          <Text style={{ fontSize: 16, lineHeight: 21, fontFamily: fonts.bold, color: c.text }} numberOfLines={2}>{h.name || 'Hotel'}</Text>
          {dates ? (
            <View style={s.line}><Ionicons name="calendar-outline" size={13} color={c.muted} /><Text style={[s.small, { color: c.textSecondary }]}>{[dates, stay.nights ? nightsLabel(stay.nights) : ''].filter(Boolean).join(' · ')}</Text></View>
          ) : null}
          {stay.rooms?.length ? (
            <View style={s.line}><Ionicons name="people-outline" size={13} color={c.muted} /><Text style={[s.small, { color: c.textSecondary }]}>{guestsLabel(stay.rooms)}</Text></View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={{ fontSize: 16, fontFamily: fonts.extrabold, color: c.text }}>{inr(b.pricing?.total)}</Text>
            {b.reference ? <Text style={{ fontSize: 12, color: c.muted }}>{b.reference}</Text> : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const s = StyleSheet.create({
  photo: { width: 92, alignSelf: 'stretch', minHeight: 110, borderRadius: 12 },
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  small: { flex: 1, fontSize: 13, lineHeight: 18 },
});

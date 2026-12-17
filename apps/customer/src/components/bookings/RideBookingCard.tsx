// One vehicle booking in My Bookings: what, when, where it stands and what it
// cost. Opens its own page, which has the shop's number, the invoice and
// cancelling.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card, borderRadius, fontSize, fontWeight, spacing, useTheme } from '@prayana/shared-ui';
import {
  canPayRide,
  rideDates,
  ridePhoto,
  rideStatus,
  rideTitle,
  rideTotal,
  rupees,
  type RideBooking,
  type RideTone,
} from '../../lib/vehicles';

export const RIDE_BADGE: Record<RideTone, 'success' | 'warning' | 'error' | 'default'> = {
  good: 'success', warn: 'warning', bad: 'error', plain: 'default',
};

export function RideBookingCard({ booking: b }: { booking: RideBooking }) {
  const { themeColors, brand } = useTheme();
  const now = new Date();
  const status = rideStatus(b, now);
  const photo = ridePhoto(b);
  const dates = rideDates(b);
  const shop = b.vehicleSnapshot?.businessName;
  const total = rideTotal(b);
  const unpaid = canPayRide(b, now);
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => router.push(`/bookings/ride/${b._id}` as any)}
      accessibilityRole="button"
      accessibilityLabel={[rideTitle(b), dates, status.label].filter(Boolean).join(', ')}
    >
      <Card style={s.card}>
        {photo ? (
          <Image source={{ uri: photo }} style={s.photo} contentFit="cover" />
        ) : (
          <View style={[s.photo, s.noPhoto, { backgroundColor: themeColors.surfaceElevated }]}>
            <Ionicons name="car-outline" size={28} color={themeColors.textTertiary} />
          </View>
        )}
        <View style={s.body}>
          <View style={{ alignSelf: 'flex-start' }}>
            <Badge label={status.label} variant={RIDE_BADGE[status.tone]} size="sm" />
          </View>
          <Text style={[s.title, { color: themeColors.text }]} numberOfLines={2}>{rideTitle(b)}</Text>
          {dates ? <Text style={[s.small, { color: themeColors.textSecondary }]}>{dates}</Text> : null}
          {shop ? <Text style={[s.small, { color: themeColors.textSecondary }]} numberOfLines={1}>{shop}</Text> : null}
          <View style={s.foot}>
            {total ? <Text style={[s.price, { color: themeColors.text }]}>{rupees(total)}</Text> : <View />}
            {unpaid ? <Text style={[s.small, { color: brand[600], fontWeight: fontWeight.bold }]}>Pay now</Text> : null}
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  photo: { width: 92, alignSelf: 'stretch', minHeight: 104, borderRadius: borderRadius.lg },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 4 },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  small: { fontSize: fontSize.sm },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  price: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});

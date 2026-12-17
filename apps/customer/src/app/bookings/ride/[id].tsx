// One vehicle booking: where it stands, where and when to collect, the shop's
// number, the bill, and paying, cancelling or the invoice.
//
// ?checking=1 comes from the payment: the money has left but the server hadn't
// confirmed it yet. Pay stays hidden then, so nobody pays twice.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import { Badge, Button, Card, borderRadius, colors, fontSize, fontWeight, spacing, useTheme } from '@prayana/shared-ui';
import { transportAPI } from '@prayana/shared-services';
import { RIDE_BADGE } from '../../../components/bookings/RideBookingCard';
import { InfoLine, RentalBill } from '../../../components/transport/RentalBits';
import { goBack } from '../../../lib/goBack';
import { useRidePayment } from '../../../lib/useRidePayment';
import {
  canCancelRide,
  canPayRide,
  cancelRule,
  clock,
  ridePhoto,
  rideStatus,
  rideTitle,
  rideTotal,
  rupees,
  shortDay,
  type RideBooking,
} from '../../../lib/vehicles';

const LIVE = ['confirmed', 'driver_assigned', 'vehicle_ready', 'in_progress'];

export default function RideBookingScreen() {
  const router = useRouter();
  const { id, checking } = useLocalSearchParams<{ id: string; checking?: string }>();
  const { themeColors } = useTheme();
  const [b, setB] = useState<RideBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [waiting, setWaiting] = useState(checking === '1');
  const [busy, setBusy] = useState<'cancel' | 'invoice' | null>(null);
  const { pay, busy: paying } = useRidePayment();

  const load = useCallback(async (): Promise<RideBooking | null> => {
    try {
      const res: any = await transportAPI.getBookingById(id);
      const data = res?.data || null;
      if (data) setB(data);
      return data;
    } catch {
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  // Waiting to hear about a payment: look again for about a minute
  const tries = useRef(0);
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(async () => {
      tries.current += 1;
      const now = await load();
      const settled = now && !['pending', 'payment_pending'].includes(now.status);
      if (settled || tries.current >= 12) {
        clearInterval(t);
        if (settled) setWaiting(false);
      }
    }, 5000);
    return () => clearInterval(t);
  }, [waiting, load]);

  const payNow = async () => {
    if (!b) return;
    const r = await pay({
      bookingId: b._id,
      description: rideTitle(b),
      contact: { name: b.customerName, email: b.customerEmail, phone: b.customerPhone },
    });
    if (r.status === 'paid') Toast.show({ type: 'success', text1: 'Booked and paid' });
    if (r.status === 'failed') Toast.show({ type: 'error', text1: "Payment didn't go through", text2: r.message });
    if (r.status === 'expired') Toast.show({ type: 'error', text1: 'This booking has expired', text2: 'Please book the vehicle again.' });
    if (r.status === 'unsure') {
      Toast.show({ type: 'info', text1: 'Checking your payment', text2: r.message });
      tries.current = 0;
      setWaiting(true);
    }
    load();
  };

  const cancel = () => {
    if (!b) return;
    const paid = b.payment?.status === 'paid';
    const rule = cancelRule(b.vehicleSnapshot?.cancellationPolicy);
    Alert.alert('Cancel this booking?', paid ? rule || 'Any refund follows the shop’s cancellation rules.' : 'You have not paid, so nothing is charged.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: async () => {
          setBusy('cancel');
          try {
            await transportAPI.cancelBooking(b._id, { reason: 'Customer cancelled in the app' });
            Toast.show({ type: 'success', text1: 'Booking cancelled' });
          } catch (e: any) {
            Toast.show({ type: 'error', text1: "Couldn't cancel it", text2: e?.message });
          } finally {
            setBusy(null);
            load();
          }
        },
      },
    ]);
  };

  const invoice = async () => {
    if (!b) return;
    setBusy('invoice');
    try {
      const to = `${FileSystem.cacheDirectory}Invoice-${b.bookingReference || b._id}.pdf`;
      const r = await FileSystem.downloadAsync(transportAPI.invoiceUrl(b._id), to, { headers: (await transportAPI.invoiceHeaders()) as any });
      if (r.status !== 200) throw new Error('Please try again in a little while.');
      await Sharing.shareAsync(r.uri, { mimeType: 'application/pdf', dialogTitle: 'Invoice', UTI: 'com.adobe.pdf' });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: "Couldn't get the invoice", text2: e?.message });
    } finally {
      setBusy(null);
    }
  };

  const page = [s.page, { backgroundColor: themeColors.backgroundSecondary }];
  const text = { color: themeColors.text };
  const muted = { color: themeColors.textSecondary };
  const header = (
    <View style={[s.top, { backgroundColor: themeColors.background, borderBottomColor: themeColors.border }]}>
      <TouchableOpacity onPress={() => goBack('/bookings?category=rides')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={26} color={themeColors.text} />
      </TouchableOpacity>
      <Text style={[s.topTitle, text]}>Vehicle booking</Text>
      <View style={{ width: 26 }} />
    </View>
  );

  if (loading || !b) {
    return (
      <SafeAreaView style={page} edges={['top']}>
        {header}
        <View style={s.center}>
          {loading ? (
            <ActivityIndicator size="large" color={colors.primary[500]} />
          ) : (
            <>
              <Ionicons name="cloud-offline-outline" size={44} color={themeColors.textSecondary} />
              <Text style={[s.h2, text]}>Couldn&apos;t open this booking</Text>
              <Button title="Try again" onPress={() => { setLoading(true); load(); }} variant="primary" size="md" />
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const now = new Date();
  const status = rideStatus(b, now);
  const paid = b.payment?.status === 'paid';
  const unpaid = canPayRide(b, now) && !waiting;
  const live = LIVE.includes(b.status);
  const t = b.tripDetails || {};
  const phone = String(b.business?.contact?.phone || '').replace(/[^\d+]/g, '');
  const whatsapp = phone.replace(/^\+/, '').replace(/^(\d{10})$/, '91$1');
  const photo = ridePhoto(b);
  const driver = b.selfDriveDetails?.driver;
  const deposit = Number(b.pricing?.securityDeposit) || 0;
  const depositNote = ({
    refunded: `Your ${rupees(deposit)} deposit was returned.`,
    partially_refunded: `Part of your ${rupees(deposit)} deposit was returned.`,
    forfeited: `The shop kept your ${rupees(deposit)} deposit for damage.`,
  } as Record<string, string>)[b.pricing?.depositStatus || ''];
  const slug = b.vehicleListing?.slug;
  const gone = status.label === 'Expired' || b.status === 'cancelled';
  const placeOf = (p?: { name?: string; address?: string } | null) =>
    [p?.name, p?.address].filter(Boolean).join(', ') || 'The shop will confirm the place';

  return (
    <SafeAreaView style={page} edges={['top']}>
      {header}
      <ScrollView
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary[500]} />}
      >
        <Card style={s.card}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            {photo ? <Image source={{ uri: photo }} style={s.photo} contentFit="cover" /> : null}
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ alignSelf: 'flex-start' }}><Badge label={waiting ? 'Checking payment' : status.label} variant={waiting ? 'warning' : RIDE_BADGE[status.tone]} size="sm" /></View>
              <Text style={[s.h2, text]}>{rideTitle(b)}</Text>
              <Text style={[s.small, muted]}>{[b.vehicleSnapshot?.businessName, b.bookingReference].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          {waiting ? (
            <Text style={[s.small, muted]}>Your payment is being confirmed. This usually takes a minute. Please don&apos;t pay again.</Text>
          ) : unpaid && b.paymentDeadlineAt ? (
            <Text style={[s.small, muted]}>
              Pay by {new Date(b.paymentDeadlineAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} to keep this vehicle.
            </Text>
          ) : status.label === 'Expired' ? (
            <Text style={[s.small, muted]}>
              It wasn&apos;t paid within 15 minutes, so the vehicle was released.{' '}
              {b.payment?.paidAt ? 'Your payment is being refunded.' : 'Nothing was charged.'}
            </Text>
          ) : null}
          {unpaid ? (
            <Button title={`Pay ${rupees(rideTotal(b))}`} onPress={payNow} loading={paying} disabled={paying} variant="primary" size="lg" fullWidth />
          ) : null}
          {gone && slug ? (
            <Button title="Book it again" onPress={() => router.push(`/transport/${encodeURIComponent(slug)}` as any)} variant="outline" size="md" fullWidth />
          ) : null}
        </Card>

        {live && phone ? (
          <Card style={s.card}>
            <InfoLine icon="storefront-outline" title={b.business?.businessName || 'Your rental shop'} text="Call to agree the exact pickup spot." />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}><Button title="Call" onPress={() => Linking.openURL(`tel:${phone}`).catch(() => {})} variant="primary" size="md" fullWidth /></View>
              <View style={{ flex: 1 }}><Button title="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${whatsapp}`).catch(() => {})} variant="outline" size="md" fullWidth /></View>
            </View>
          </Card>
        ) : null}

        <Card style={s.card}>
          <InfoLine icon="calendar-outline" title={`Collect ${shortDay(t.pickupDate)}, ${clock(t.pickupTime)}`} text={placeOf(t.pickupLocation)} />
          <InfoLine icon="flag-outline" title={`Return ${shortDay(t.dropDate)}, ${clock(t.dropTime)}`} text={placeOf(t.dropLocation)} />
          {driver?.name ? (
            <InfoLine icon="person-outline" title={`${driver.name}${driver.age ? `, ${driver.age}` : ''} drives`} text="Bring the original driving licence and a government ID." />
          ) : null}
        </Card>

        <Card style={s.card}>
          <RentalBill
            price={b.pricing}
            total={rideTotal(b)}
            totalLabel={paid ? 'Paid' : 'Total'}
            deposit={gone ? 0 : deposit}
            depositNote={depositNote}
          />
          {paid ? (
            <Button title="Tax invoice" onPress={invoice} loading={busy === 'invoice'} disabled={!!busy} variant="outline" size="md" fullWidth />
          ) : null}
        </Card>

        {canCancelRide(b) && status.label !== 'Expired' && !waiting ? (
          <TouchableOpacity onPress={cancel} disabled={!!busy} style={s.cancel} accessibilityRole="button">
            {busy === 'cancel' ? <ActivityIndicator color={colors.error} /> : <Text style={s.cancelText}>Cancel booking</Text>}
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1 },
  topTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing['3xl'] },
  card: { padding: spacing.lg, gap: spacing.md },
  photo: { width: 84, height: 84, borderRadius: borderRadius.lg },
  h2: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  small: { fontSize: fontSize.sm, lineHeight: 20 },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  cancelText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, color: colors.error },
});

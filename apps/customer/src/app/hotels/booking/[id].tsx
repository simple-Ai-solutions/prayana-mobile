// One hotel booking: confirming with the hotel as it happens, then the
// confirmation number and the stay, or the refund when the hotel couldn't
// confirm. Reached after paying (?paid=1), from My Bookings and from the email's
// link. While something is still moving (confirming, a payment settling, a
// cancellation) it reads the booking again every few seconds.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { comboTitle, fmtDayLong, fmtWhen, guestsLabel, inr, nightsLabel } from '../../../lib/hotels';
import { TITLE_LABEL, legLine } from '../../../lib/hotelGuests';
import { useHotelPayment } from '../../../lib/useHotelPayment';
import { isGuest } from '../../../lib/guestSession';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Card, Fact, HotelPhoto, HotelTopBar, OwnHotelPhoto, PrimaryButton, Problem, SectionTitle, Stars, TextLink, useHotelColors, type IconName } from '../../../components/hotels/HotelBits';
import { Bullets, Fold, PayAtHotel } from '../../../components/hotels/StayBits';
import { CancelSheet } from '../../../components/hotels/CancelSheet';

const FAST_MS = 4000;
const SLOW_MS = 15000;
const SLOW_AFTER_MS = 3 * 60 * 1000;
// An unpaid booking is read again until a little after it must be paid by (a
// payment may still be settling), then left: the server expires it.
const PENDING_GRACE_MS = 2 * 60 * 1000;

const REFUND: Record<string, string> = {
  PROCESSED: 'has been refunded', INITIATED: 'is on its way back', CREATING: 'is on its way back', SIMULATED: 'has been refunded (test, no real money)',
};

export default function HotelBookingScreen() {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const { id, paid } = useLocalSearchParams<{ id: string; paid?: string }>();
  const justPaid = paid === '1';
  const { user, isLoading: authLoading } = useAuth();
  const guestUser = isGuest(user as any);
  const { startPayment, phase, busy } = useHotelPayment();

  const [b, setB] = useState<any>(null);
  const [problem, setProblem] = useState<'missing' | 'network' | null>(null);
  const [slow, setSlow] = useState(false);
  const [reload, setReload] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const since = useRef(Date.now());
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (authLoading || guestUser || !id) return undefined;
    let alive = true;
    let timer: any = null;
    const load = async () => {
      try {
        const d = ((await hotelBookingAPI.getBooking(id)) as any)?.data;
        if (!alive) return;
        setB(d);
        setProblem(null);
        if (d?.status === 'confirmed' && last.current && last.current !== 'confirmed') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        last.current = d?.status;
        if (d?.status === 'booking') {
          const long = Date.now() - since.current > SLOW_AFTER_MS;
          setSlow(long);
          timer = setTimeout(load, long ? SLOW_MS : FAST_MS);
        } else if (d?.status === 'payment_pending') {
          if (d.payBy && Date.now() < new Date(d.payBy).getTime() + PENDING_GRACE_MS) timer = setTimeout(load, justPaid ? FAST_MS : SLOW_MS);
        } else if (d?.status === 'cancelling') {
          timer = setTimeout(load, SLOW_MS);
        }
      } catch (e: any) {
        if (!alive) return;
        if (e?.status === 404 || e?.status === 400) setProblem('missing');
        else {
          setProblem('network');
          timer = setTimeout(load, SLOW_MS);
        }
      } finally {
        if (alive) setPulling(false);
      }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [id, authLoading, guestUser, reload, justPaid]);

  const again = useCallback(() => setReload((n) => n + 1), []);
  const toMine = () => router.dismissTo({ pathname: '/bookings', params: { category: 'hotels' } } as any);

  const shell = (body: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: c.page }}><HotelTopBar title="Your booking" fallback="/bookings?category=hotels" />{body}</View>
  );
  if (!authLoading && guestUser) {
    return shell(
      <Problem icon="person-circle-outline" title="Sign in to see your booking" text="Use the account you booked with.">
        <PrimaryButton title="Sign in" onPress={() => router.push({ pathname: '/(auth)/login', params: { redirectTo: `/hotels/booking/${id}` } } as any)} />
      </Problem>,
    );
  }
  if (problem === 'missing') return shell(<Problem title="We couldn't find this booking" text="It may belong to another account. Check you're signed in with the one you booked with."><PrimaryButton title="My bookings" onPress={toMine} /></Problem>);
  if (!b) {
    return shell(problem === 'network' ? (
      <Problem icon="cloud-offline-outline" title="Couldn't load your booking" text="Check your connection. Your booking is safe, and we'll keep trying."><PrimaryButton title="Try again" onPress={again} /></Problem>
    ) : (
      <View style={{ padding: 16, gap: 14 }}><Skeleton height={86} radius={18} /><Skeleton height={230} radius={18} /><Skeleton height={130} radius={18} /></View>
    ));
  }

  const h = b.hotel || {};
  const stay = b.stay || {};
  const room = b.room || {};
  const confirmed = b.status === 'confirmed';
  const total = b.pricing?.total;
  const payable = (b.status === 'payment_pending' && b.payBy && new Date(b.payBy).getTime() - Date.now() > PENDING_GRACE_MS && !justPaid) || (b.payLater?.due && b.payLater?.canPay);
  // One room of several booked together on the website is paid there, with the others.
  const payHere = payable && !b.mix;
  const mapUrl = h.lat && h.lng ? `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([h.name, h.address].filter(Boolean).join(', '))}`;
  const freeUntil = room.refundable && room.freeCancelUntil ? fmtWhen(room.freeCancelUntil) : '';

  const pay = () => startPayment({
    ensureBooking: async () => ({ id: b.id, reference: b.reference }),
    contact: b.contact || {},
    total,
    onPaid: (d) => { if (d) setB(d); since.current = Date.now(); again(); },
    onUnsure: again,
    onExpired: again,
  });

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar title="Your booking" sub={b.reference} fallback="/bookings?category=hotels" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { setPulling(true); again(); }} tintColor={c.textSecondary} />}
      >
        {b.mode === 'sandbox' ? <View style={{ flexDirection: 'row' }}><Fact icon="flask-outline" text="Test booking, no real room" tone="warn" /></View> : null}
        <StatusBox b={b} justPaid={justPaid} slow={slow} />
        {payHere ? <PrimaryButton title={phase === 'verifying' ? 'Confirming payment…' : `Pay ${inr(total)}`} icon="lock-closed" onPress={pay} loading={busy} /> : null}
        {confirmed && b.cancellation?.state === 'rejected' ? (
          <Card><Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary }}>The hotel didn&apos;t accept the cancellation online, so your booking still stands. Our team will contact you.</Text></Card>
        ) : null}

        {confirmed && (b.confirmationNo || b.hotelConfirmationNo) ? (
          <Card style={{ backgroundColor: c.goodBg, borderColor: 'transparent', gap: 12 }}>
            {b.confirmationNo ? <CopyRow label="Confirmation number" value={b.confirmationNo} /> : null}
            {b.hotelConfirmationNo ? <CopyRow label="The hotel's own number" value={b.hotelConfirmationNo} /> : null}
          </Card>
        ) : null}

        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {h.image || b.supplier !== 'own' ? <HotelPhoto uri={h.image} style={{ width: '100%', height: 150 }} /> : <OwnHotelPhoto query={[h.name, h.address].filter(Boolean).join(', ')} style={{ width: '100%', height: 150 }} />}
          <View style={{ padding: 16, gap: 13 }}>
            <View>
              <Stars n={h.stars} />
              <Text style={{ fontSize: 20, lineHeight: 26, fontFamily: fonts.extrabold, letterSpacing: -0.4, color: c.text, marginTop: 3 }}>{h.name}</Text>
              {h.address ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted, marginTop: 3 }}>{h.address}</Text> : null}
              <View style={{ marginTop: 9, alignSelf: 'flex-start' }}><TextLink title="Open in Maps" icon="map-outline" onPress={() => Linking.openURL(mapUrl).catch(() => {})} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}><Text style={[s.small, { color: c.muted }]}>Check-in</Text><Text style={[s.strong, { color: c.text }]}>{fmtDayLong(stay.checkIn)}</Text>{h.checkInTime ? <Text style={[s.small, { color: c.muted }]}>from {h.checkInTime}</Text> : null}</View>
              <View style={{ flex: 1 }}><Text style={[s.small, { color: c.muted }]}>Check-out</Text><Text style={[s.strong, { color: c.text }]}>{fmtDayLong(stay.checkOut)}</Text>{h.checkOutTime ? <Text style={[s.small, { color: c.muted }]}>by {h.checkOutTime}</Text> : null}</View>
            </View>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
            <View>
              <Text style={[s.strong, { color: c.text }]}>{comboTitle(room.names)}</Text>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textSecondary, marginTop: 2 }}>{[room.mealLabel, stay.nights ? nightsLabel(stay.nights) : '', stay.rooms ? guestsLabel(stay.rooms) : ''].filter(Boolean).join(' · ')}</Text>
              {b.mix ? <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, marginTop: 4 }}>Room {b.mix.index + 1} of {b.mix.size} in your stay. Each room is its own booking.</Text> : null}
            </View>
            {room.inclusions?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{room.inclusions.map((x: string) => <Fact key={x} text={x} />)}</View> : null}
            <PayAtHotel items={room.payAtHotel} />
          </View>
        </Card>

        <Card style={{ gap: 10 }}>
          <SectionTitle>Guests</SectionTitle>
          {(b.guests || []).map((g: any, i: number) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ flex: 1, fontSize: 14.5, color: c.text }}>{[TITLE_LABEL[g.title] || g.title, g.firstName, g.lastName].filter(Boolean).join(' ')}</Text>
              <Text style={{ fontSize: 13, color: c.muted }}>{[(stay.rooms || []).length > 1 ? `Room ${g.room + 1}` : '', g.type === 'child' ? `Child, ${g.age}` : g.lead ? 'Lead guest' : ''].filter(Boolean).join(' · ')}</Text>
            </View>
          ))}
          {b.transport?.arrival ? <Text style={{ fontSize: 13.5, color: c.textSecondary }}>Arriving: {legLine(b.transport.arrival)}</Text> : null}
          {b.transport?.departure ? <Text style={{ fontSize: 13.5, color: c.textSecondary }}>Leaving: {legLine(b.transport.departure)}</Text> : null}
        </Card>

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View><Text style={[s.strong, { color: c.text }]}>{b.paid ? 'Paid' : 'Total'}</Text><Text style={[s.small, { color: c.muted }]}>incl. hotel taxes and fees</Text></View>
            <Text style={{ fontSize: 20, fontFamily: fonts.extrabold, color: c.text }}>{inr(total)}</Text>
          </View>
          {confirmed ? (
            <>
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
              {freeUntil && new Date(room.freeCancelUntil).getTime() > Date.now() ? <Text style={{ fontSize: 13.5, fontFamily: fonts.semibold, color: c.good }}>Free to cancel until {freeUntil}</Text> : null}
              {room.cancelText?.length ? <Bullets lines={room.cancelText} /> : null}
            </>
          ) : null}
          {room.rateConditions?.length ? <Fold title="Hotel rules and policies"><Bullets lines={room.rateConditions} limit={8} /></Fold> : null}
        </Card>

        <Card style={{ paddingVertical: 4 }}>
          {confirmed && b.canCancel ? <><Action icon="close-circle-outline" label="Cancel booking" tone={c.bad} onPress={() => setCancelling(true)} /><View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} /></> : null}
          {b.status === 'failed' || b.status === 'expired' || b.status === 'cancelled' ? <><Action icon="search" label="Search hotels again" onPress={() => router.dismissTo('/hotels' as any)} /><View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} /></> : null}
          <Action icon="help-buoy-outline" label="Get help with this booking" onPress={() => router.push('/support' as any)} />
        </Card>
      </ScrollView>
      <CancelSheet visible={cancelling} booking={b} onClose={() => setCancelling(false)} onDone={(d) => { setCancelling(false); if (d) setB(d); again(); }} />
    </View>
  );
}

/** Where the booking stands, in words, with the money when some is coming back. */
function StatusBox({ b, justPaid, slow }: { b: any; justPaid: boolean; slow: boolean }) {
  const c = useHotelColors();
  const refund = b.refunded > 0 ? `${inr(b.refunded)} ${REFUND[b.refundStatus] || 'is being refunded'}.` : '';
  const days = 'Refunds reach most cards and UPI accounts in 5–7 working days.';
  let icon: IconName | null = 'hourglass-outline';
  let title = "This booking hasn't been paid";
  let text = 'Nothing has been booked yet.';
  let fg = c.text;
  let bg = c.card;

  if (b.payLater?.due) {
    icon = 'time-outline'; fg = c.warn; bg = c.warnBg;
    title = `Pay by ${fmtWhen(b.payLater.dueBy)}`;
    text = "Your room is confirmed with the hotel. Pay before then to keep it; if you don't, we cancel it for free and nothing is charged.";
  } else if (b.status === 'booking') {
    icon = null; bg = c.soft;
    title = justPaid ? 'Payment received. Confirming your room…' : 'Confirming your room with the hotel…';
    text = slow
      ? "This is taking longer than usual. Our team is on it and you'll get an email as soon as the hotel confirms. There's no need to book again."
      : "Hotels usually confirm within a minute. You can stay here or leave this page; we'll email you either way.";
  } else if (b.status === 'confirmed') {
    icon = 'checkmark-circle'; fg = c.good; bg = c.goodBg;
    title = justPaid ? "You're booked!" : 'Booking confirmed';
    text = `${b.contact?.email ? `We've emailed the details to ${b.contact.email}. ` : ''}At check-in, give the lead guest's name and show a photo ID.`;
  } else if (b.status === 'failed') {
    icon = 'close-circle'; fg = c.bad; bg = c.badBg;
    title = b.failure || "The hotel couldn't confirm this booking.";
    text = b.paid ? `${refund || 'Your payment is being refunded in full.'} ${days}` : 'Nothing was charged. You can search again for another room.';
  } else if (b.status === 'cancelling') {
    icon = null; bg = c.soft;
    const back = Number(b.cancellation?.refund) || 0;
    title = 'Cancellation requested';
    text = `${b.cancellation?.slow ? "It's taking longer than usual, so our team is checking with the hotel." : "We've asked the hotel to cancel. This usually takes a few minutes."} We'll email you when it's done.${b.paid ? (back > 0 ? ` You'll get back at least ${inr(back)}.` : b.cancellation ? " No refund applies under the hotel's policy." : '') : ''}`;
  } else if (b.status === 'cancelled') {
    icon = 'close-circle-outline';
    const done = b.cancellation?.state === 'done' ? b.cancellation : null;
    const back = Number(done?.refund) || 0;
    title = 'This booking is cancelled';
    if (b.payLater && !b.paid) text = b.payLater.lapsed ? `We didn't receive the payment by ${fmtWhen(b.payLater.dueBy)}, so we cancelled it for free. Nothing was charged.` : "You hadn't paid for it yet, so there's nothing to refund.";
    else if (done && back <= 0) text = "No refund applies under the hotel's cancellation policy.";
    else if (done && b.refundStatus === 'FAILED') text = `Your refund of ${inr(back)} is delayed. Our team is on it and will make sure it reaches you.`;
    else if (done) text = `${inr(back)} ${REFUND[b.refundStatus] || 'is being refunded'}, to the way you paid. ${days}${Number(done.charge) > 0 ? ` That's what you paid, less the cancellation charge of ${inr(done.charge)}.` : ''}`;
    else text = refund || 'Nothing more is due.';
  } else if (b.status === 'expired') {
    title = "This booking wasn't paid in time";
    text = 'So nothing was booked or charged.';
  } else if (justPaid) {
    icon = null; bg = c.soft;
    title = 'Checking your payment…';
    text = "This can take a minute. If you've paid, there's no need to pay again.";
  }

  return (
    <View style={[s.status, { backgroundColor: bg, borderColor: bg === c.card ? c.line : 'transparent' }]} accessibilityLiveRegion="polite">
      {icon ? <Ionicons name={icon} size={25} color={fg} /> : <ActivityIndicator color={c.text} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, lineHeight: 21, fontFamily: fonts.extrabold, color: fg }} accessibilityRole="header">{title}</Text>
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textSecondary, marginTop: 4 }}>{text}</Text>
      </View>
    </View>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const c = useHotelColors();
  return (
    <Pressable onPress={() => { Clipboard.setStringAsync(value).catch(() => {}); Toast.show({ type: 'success', text1: `${label} copied` }); }} accessibilityRole="button" accessibilityLabel={`${label} ${value}. Copy`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}><Text style={[s.small, { color: c.good }]}>{label}</Text><Text style={{ fontSize: 17, fontFamily: fonts.extrabold, color: c.text }} selectable>{value}</Text></View>
      <Ionicons name="copy-outline" size={19} color={c.good} />
    </Pressable>
  );
}

function Action({ icon, label, onPress, tone }: { icon: IconName; label: string; onPress: () => void; tone?: string }) {
  const c = useHotelColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 }}>
      <Ionicons name={icon} size={20} color={tone || c.text} />
      <Text style={{ flex: 1, fontSize: 15, fontFamily: fonts.semibold, color: tone || c.text }}>{label}</Text>
      <Ionicons name="chevron-forward" size={17} color={c.textTertiary} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  small: { fontSize: 12.5 },
  strong: { fontSize: 15, fontFamily: fonts.bold },
  status: { flexDirection: 'row', gap: 13, borderWidth: 1, borderRadius: 18, padding: 16 },
});

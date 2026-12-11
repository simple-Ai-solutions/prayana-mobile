// A booked holiday package: everything the traveller needs before and during
// the trip — countdown, pickup, day-by-day plan, hotels, payments (pay the
// next part), contacts, reminders, invoice, cancel, and the review once the
// trip is over. The last copy is kept on the phone so it opens offline.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, Linking, TextInput, RefreshControl,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import Toast from 'react-native-toast-message';
import { useTheme } from '@prayana/shared-ui';
import { holidayPackagesAPI, openCheckout, toPaise, getAuthHeaders } from '@prayana/shared-services';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { ENV } from '../../../config/env';
import { normalizeImageUrl } from '../../../lib/imageUrl';
import { scheduleTripReminders, schedulePaymentReminders } from '../../../lib/tripReminders';
import { goBack } from '../../../lib/goBack';
import { track } from '../../../lib/analytics';

const WA_NUMBER = (ENV.enquiryWhatsapp || '919449753920').replace(/\D/g, '');
const cacheKey = (id: string) => `pkg_booking_cache_v1_${id}`;
const inr = (n?: number) => `₹${Math.round(Number(n || 0)).toLocaleString('en-IN')}`;
const dayOnly = (v?: string) => {
  // A timestamp is read as its day in India, as the server and web do: a
  // departure on 15 Dec is stored as "2026-12-14T18:30:00Z", and cutting at
  // the "T" showed the trip a day early.
  const raw = String(v || '');
  const t = /T\d{2}:\d{2}/.test(raw) ? Date.parse(raw) : NaN;
  const day = Number.isNaN(t) ? raw : new Date(t + 330 * 60000).toISOString();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const fmt = (d: Date | null, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  d ? d.toLocaleDateString('en-IN', opts) : '';
const MEAL: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  pending_payment: { label: 'Payment pending', bg: '#fef3c7', fg: '#92400e' },
  partially_paid: { label: 'Part paid', bg: '#e0f2fe', fg: '#075985' },
  confirmed: { label: 'Confirmed', bg: '#dcfce7', fg: '#166534' },
  modifications_requested: { label: 'Changes requested', bg: '#fef3c7', fg: '#92400e' },
  in_progress: { label: 'On the trip', bg: '#dcfce7', fg: '#166534' },
  completed: { label: 'Completed', bg: '#f3f4f6', fg: '#374151' },
  cancelled: { label: 'Cancelled', bg: '#fee2e2', fg: '#991b1b' },
  refunded: { label: 'Refunded', bg: '#f3f4f6', fg: '#374151' },
};

export default function PackageBookingScreen() {
  const { id, review } = useLocalSearchParams<{ id: string; review?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { themeColors } = useTheme();
  const [b, setB] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);
  const [reminders, setReminders] = useState<boolean | null>(null);
  const [stars, setStars] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [sending, setSending] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!id) return;
    if (!quiet) setLoading(true);
    try {
      const res: any = await holidayPackagesAPI.getMyBookingById(id);
      if (res?.success && res.data) {
        setB(res.data);
        setOffline(false);
        AsyncStorage.setItem(cacheKey(id), JSON.stringify(res.data)).catch(() => {});
      } else throw new Error(res?.message || 'not found');
    } catch {
      // No network (or a hiccup): the copy saved last time, marked offline.
      const raw = await AsyncStorage.getItem(cacheKey(id)).catch(() => null);
      if (raw) { setB(JSON.parse(raw)); setOffline(true); }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (id) track('package_booking_view', { bookingId: id }); }, [id]);

  const pkg = b?.package && typeof b.package === 'object' ? b.package : {};
  const snap = b?.packageSnapshot || {};
  const title = snap.title || pkg.title || 'Your trip';
  const start = dayOnly(b?.travelStartDate);
  const end = dayOnly(b?.travelEndDate);
  const days = snap.duration?.days || pkg.duration?.days || (start && end ? Math.round((+end - +start) / 86400000) + 1 : 0);
  const cover = normalizeImageUrl(
    snap.primaryImage || (pkg.images || []).map((i: any) => (typeof i === 'string' ? i : i?.url)).find(Boolean) || '',
  );
  const variant = (pkg.variants || []).find((v: any) => (b?.variantId ? String(v._id) === String(b.variantId) : v.name === b?.variantName));
  const hotels: any[] = variant?.hotels || [];
  const itinerary: any[] = pkg.itinerary || [];
  const status = STATUS[b?.status] || { label: b?.status || '', bg: '#f3f4f6', fg: '#374151' };
  const cancelled = b?.status === 'cancelled' || b?.status === 'refunded';
  const pax = b?.totalTravelers || {};
  const paxText = [pax.adults ? `${pax.adults} adult${pax.adults > 1 ? 's' : ''}` : '', pax.children ? `${pax.children} child${pax.children > 1 ? 'ren' : ''}` : '']
    .filter(Boolean).join(', ');
  const installments: any[] = b?.payment?.installments || [];
  const nextDue = installments.find((x) => x.status !== 'paid');
  const total = b?.pricing?.totalAmount || 0;
  const paid = b?.payment?.totalPaid ?? installments.filter((x) => x.status === 'paid').reduce((n, x) => n + (x.amount || 0), 0);
  const biz = b?.primaryBusiness && typeof b.primaryBusiness === 'object' ? b.primaryBusiness : {};
  const bizPhone = String(biz.contact?.whatsapp || biz.contact?.phone || '').replace(/\D/g, '');

  // Where the trip stands today: countdown, which day it is, or over.
  const phase = useMemo(() => {
    if (!start) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const until = Math.round((+start - +today) / 86400000);
    if (cancelled) return { kind: 'off' as const, text: status.label };
    if (until > 0) return { kind: 'before' as const, text: until === 1 ? 'Tomorrow' : `In ${until} days`, n: until };
    const dayNo = -until + 1;
    if (days && dayNo <= days) return { kind: 'during' as const, text: `Day ${dayNo} of ${days}`, n: dayNo };
    return { kind: 'after' as const, text: 'Trip completed' };
  }, [start, days, cancelled, status.label]);
  useEffect(() => {
    if (phase?.kind === 'during' && openDay == null) setOpenDay((phase.n || 1) - 1);
  }, [phase, openDay]);

  // Reminders: on by default for an upcoming, paid-for trip.
  const pickupTime = b?.transport?.pickupTime || null;
  const pickupPlace = b?.transport?.pickupPoint || null;
  const scheduleAll = useCallback(async () => {
    if (!b?._id || !b?.travelStartDate) return false;
    const ok = await scheduleTripReminders({
      bookingId: b._id, title, date: String(b.travelStartDate), pickupTime, pickupPlace, durationDays: days,
      route: `/bookings/package/${b._id}`, reviewRoute: `/bookings/package/${b._id}?review=1`,
    });
    await schedulePaymentReminders(b._id, title, installments, `/bookings/package/${b._id}`).catch(() => {});
    return ok;
  }, [b, title, pickupTime, pickupPlace, days, installments]);
  useEffect(() => {
    if (!b?._id || cancelled || phase?.kind === 'after') return;
    AsyncStorage.getItem(`pkg_reminders_off_${b._id}`).then(async (off) => {
      if (off) { setReminders(false); return; }
      setReminders(await scheduleAll());
    }).catch(() => {});
  }, [b?._id, cancelled, phase?.kind, scheduleAll]);
  const toggleReminders = async () => {
    if (!b?._id) return;
    if (reminders) {
      await AsyncStorage.setItem(`pkg_reminders_off_${b._id}`, '1');
      const Notifications = await import('expo-notifications');
      for (const k of ['eve', 'pickup', 'review']) await Notifications.cancelScheduledNotificationAsync(`trip-${b._id}-${k}`).catch(() => {});
      for (const x of installments) await Notifications.cancelScheduledNotificationAsync(`pay-${b._id}-${x.installmentNumber}`).catch(() => {});
      setReminders(false);
      Toast.show({ type: 'success', text1: 'Reminders turned off' });
    } else {
      await AsyncStorage.removeItem(`pkg_reminders_off_${b._id}`);
      const ok = await scheduleAll();
      setReminders(ok);
      if (ok) { Toast.show({ type: 'success', text1: 'Reminders on' }); return; }
      // Android stops asking once notifications were denied — send them to Settings.
      const Notifications = await import('expo-notifications');
      const perm = await Notifications.getPermissionsAsync().catch(() => null);
      if (perm && !perm.granted && !perm.canAskAgain) {
        Alert.alert('Notifications are off', 'Turn on notifications for Prayana in Settings to get pickup and payment reminders.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings() },
        ]);
      } else {
        Toast.show({ type: 'error', text1: 'Allow notifications to get reminders' });
      }
    }
  };

  const payNext = async () => {
    if (!b?._id || !nextDue) return;
    setPaying(true);
    track('package_installment_pay_tap', { bookingId: b._id, installment: nextDue.installmentNumber });
    try {
      const order: any = await holidayPackagesAPI.createPaymentOrder(b._id, { installmentNumber: nextDue.installmentNumber });
      if (!order?.success || !order?.data?.orderId) {
        Toast.show({ type: 'error', text1: 'Payment unavailable', text2: order?.message });
        return;
      }
      const { orderId, amount, currency, keyId } = order.data;
      const result = await openCheckout({
        keyId: keyId || ENV.razorpayKeyId,
        orderId,
        amountInPaise: toPaise(amount || nextDue.amount),
        currency: currency || 'INR',
        description: title,
        prefill: { email: b.customerEmail || undefined, contact: b.customerPhone || undefined, name: b.customerName || undefined },
        notes: { bookingId: b._id },
      });
      if (result.status === 'cancelled') return;
      if (result.status === 'failed') { Toast.show({ type: 'error', text1: 'Payment failed', text2: result.reason }); return; }
      const v: any = await holidayPackagesAPI.verifyPayment(b._id, {
        razorpayOrderId: result.orderId, razorpayPaymentId: result.paymentId, razorpaySignature: result.signature,
        installmentNumber: nextDue.installmentNumber,
      });
      if (v?.success) { Toast.show({ type: 'success', text1: 'Payment received' }); load(true); }
      else Toast.show({ type: 'error', text1: 'Verification failed', text2: v?.message });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Payment failed', text2: e?.message });
    } finally {
      setPaying(false);
    }
  };

  const cancelTrip = () => {
    Alert.alert('Cancel this trip?', 'The refund follows the cancellation policy for your travel date.', [
      { text: 'Keep my trip', style: 'cancel' },
      {
        text: 'Cancel trip', style: 'destructive', onPress: async () => {
          const r: any = await holidayPackagesAPI.cancelBooking(b._id, { reason: 'Cancelled from the app' }).catch((e: any) => ({ message: e?.message }));
          if (r?.success) { Toast.show({ type: 'success', text1: 'Trip cancelled', text2: r?.data?.refundAmount ? `Refund ${inr(r.data.refundAmount)}` : undefined }); load(true); }
          else Toast.show({ type: 'error', text1: "Couldn't cancel", text2: r?.message });
        },
      },
    ]);
  };

  const sendReview = async () => {
    if (!stars || !b?._id) return;
    setSending(true);
    const r: any = await holidayPackagesAPI.submitReview(b._id, { rating: stars, body: reviewText.trim() || undefined })
      .catch((e: any) => ({ message: e?.message }));
    setSending(false);
    if (r?.success) { setReviewed(true); track('package_review_submit', { bookingId: b._id, rating: stars }); Toast.show({ type: 'success', text1: 'Thanks for your review' }); }
    else Toast.show({ type: 'error', text1: "Couldn't send", text2: r?.message });
  };

  // The tax invoice PDF from the server, saved and handed to the share sheet.
  const [invBusy, setInvBusy] = useState(false);
  const openInvoice = async () => {
    if (!b?._id || invBusy) return;
    setInvBusy(true);
    try {
      const headers: any = await getAuthHeaders();
      const to = `${FileSystem.cacheDirectory}Invoice-${b.bookingReference || b._id}.pdf`;
      const r = await FileSystem.downloadAsync(`${ENV.apiUrl}/package-bookings/my/${b._id}/invoice`, to, { headers });
      if (r.status !== 200) throw new Error(r.status === 404 ? 'The invoice is made once the trip is paid' : `Error ${r.status}`);
      await Sharing.shareAsync(r.uri, { mimeType: 'application/pdf', dialogTitle: 'Invoice', UTI: 'com.adobe.pdf' });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: "Couldn't get the invoice", text2: e?.message });
    } finally {
      setInvBusy(false);
    }
  };
  const wa = (num: string, text: string) => Linking.openURL(`https://wa.me/${num}?text=${encodeURIComponent(text)}`).catch(() => {});

  if (loading) {
    return (
      <SafeAreaView style={[s.flex, s.center, { backgroundColor: themeColors.background }]}>
        <ActivityIndicator color={themeColors.text} />
      </SafeAreaView>
    );
  }
  if (!b) {
    return (
      <SafeAreaView style={[s.flex, s.center, { backgroundColor: themeColors.background, padding: 24, gap: 12 }]}>
        <Ionicons name="cloud-offline-outline" size={40} color={themeColors.textSecondary} />
        <Text style={[s.h2, { color: themeColors.text, textAlign: 'center' }]}>Couldn&apos;t open this booking</Text>
        <Pressable onPress={() => load()} style={[s.btnDark, { backgroundColor: themeColors.text }]}>
          <Text style={[s.btnDarkText, { color: themeColors.surface }]}>Try again</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const canReview = b.status === 'completed' && !b.reviewId && !reviewed;
  const canCancel = ['pending_payment', 'partially_paid', 'confirmed'].includes(b.status) && phase?.kind === 'before';

  return (
    <View style={[s.flex, { backgroundColor: themeColors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Cover with the countdown */}
        <View style={s.hero}>
          {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : (
            <LinearGradient colors={['#0f766e', '#111827']} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
          <View style={[s.heroTop, { top: insets.top + 8 }]}>
            <Pressable onPress={() => goBack('/bookings')} style={s.round} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back">
              <Ionicons name="chevron-back" size={21} color="#111827" />
            </Pressable>
            <View style={{ flex: 1 }} />
            {offline ? (
              <View style={s.offPill}><Ionicons name="cloud-offline-outline" size={13} color="#111827" /><Text style={s.offText}>Offline copy</Text></View>
            ) : null}
          </View>
          <View style={s.heroBottom}>
            <View style={[s.status, { backgroundColor: status.bg }]}><Text style={[s.statusText, { color: status.fg }]}>{status.label}</Text></View>
            <Text style={s.heroTitle} numberOfLines={3}>{title}</Text>
            <Text style={s.heroDates}>
              {fmt(start)}{end ? ` – ${fmt(end)}` : ''}{days ? ` · ${days} days` : ''}
            </Text>
          </View>
        </View>

        {/* Countdown strip */}
        {phase && phase.kind !== 'off' ? (
          <View style={[s.count, { backgroundColor: themeColors.text }]}>
            <Ionicons name={phase.kind === 'during' ? 'navigate' : phase.kind === 'after' ? 'checkmark-done' : 'time-outline'} size={18} color={themeColors.surface} />
            <Text style={[s.countText, { color: themeColors.surface }]}>{phase.text}</Text>
            {phase.kind === 'before' && pickupTime ? (
              <Text style={[s.countSub, { color: themeColors.surface }]}>Pickup {pickupTime}</Text>
            ) : null}
          </View>
        ) : null}

        {/* Review once it's over */}
        {canReview ? (
          <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: review ? '#f59e0b' : themeColors.border, gap: 10 }]}>
            <Text style={[s.h2, { color: themeColors.text }]}>How was your trip?</Text>
            <Text style={[s.countSub, { color: themeColors.textSecondary, marginTop: -6 }]}>Takes 10 seconds and helps other travellers choose.</Text>
            <View style={s.stars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => setStars(n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}>
                  <Ionicons name={n <= stars ? 'star' : 'star-outline'} size={34} color={n <= stars ? '#f59e0b' : themeColors.textTertiary} />
                </Pressable>
              ))}
            </View>
            {stars ? (
              <>
                <TextInput
                  value={reviewText}
                  onChangeText={setReviewText}
                  placeholder="What did you love? Anything to improve? (optional)"
                  placeholderTextColor={themeColors.textTertiary}
                  multiline
                  style={[s.input, { color: themeColors.text, borderColor: themeColors.border }]}
                />
                <Pressable onPress={sendReview} disabled={sending} style={[s.btnDark, { backgroundColor: themeColors.text, opacity: sending ? 0.6 : 1 }]}>
                  {sending ? <ActivityIndicator color={themeColors.surface} /> : <Text style={[s.btnDarkText, { color: themeColors.surface }]}>Send review</Text>}
                </Pressable>
              </>
            ) : null}
          </View>
        ) : reviewed ? (
          <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border, alignItems: 'center' }]}>
            <Ionicons name="heart" size={22} color="#f43f5e" />
            <Text style={[s.dayTitle, { color: themeColors.text }]}>Thanks — your review helps other travellers.</Text>
          </View>
        ) : null}

        {/* Booking facts */}
        <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          <Row icon="ticket-outline" k="Booking ID" v={b.bookingReference || b._id} onPress={() => {
            Clipboard.setStringAsync(String(b.bookingReference || b._id)); Toast.show({ type: 'success', text1: 'Booking ID copied' });
          }} action="copy-outline" />
          <Row icon="bed-outline" k="Option" v={snap.variantDisplayName || variant?.displayName || b.variantName} />
          {paxText ? <Row icon="people-outline" k="Travellers" v={paxText} /> : null}
          {pickupPlace || pickupTime ? <Row icon="location-outline" k="Pickup" v={[pickupPlace, pickupTime].filter(Boolean).join(' · ')}
            onPress={pickupPlace ? () => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pickupPlace)}`) : undefined}
            action={pickupPlace ? 'navigate-outline' : undefined} /> : null}
          {(b.addOns || []).length ? <Row icon="add-circle-outline" k="Extras" v={(b.addOns || []).map((a: any) => a.name).join(', ')} /> : null}
        </View>

        {/* Payments */}
        {total > 0 ? (
          <>
            <Text style={[s.h2, s.pad, { color: themeColors.text }]}>Payment</Text>
            <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              <View style={s.payTop}>
                <View>
                  <Text style={[s.small, { color: themeColors.textSecondary }]}>Paid</Text>
                  <Text style={[s.big, { color: themeColors.text }]}>{inr(paid)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[s.small, { color: themeColors.textSecondary }]}>Trip total</Text>
                  <Text style={[s.mid, { color: themeColors.text }]}>{inr(total)}</Text>
                </View>
              </View>
              <View style={[s.bar, { backgroundColor: themeColors.border }]}>
                <View style={[s.barFill, { width: `${Math.min(100, (paid / total) * 100)}%` }]} />
              </View>
              {installments.length > 1 ? installments.map((x) => (
                <View key={x.installmentNumber} style={s.instRow}>
                  <Ionicons name={x.status === 'paid' ? 'checkmark-circle' : 'ellipse-outline'} size={17} color={x.status === 'paid' ? '#059669' : x.status === 'overdue' ? '#dc2626' : themeColors.textTertiary} />
                  <Text style={[s.instText, { color: themeColors.text }]}>Part {x.installmentNumber} · {inr(x.amount)}</Text>
                  <Text style={[s.small, { color: x.status === 'overdue' ? '#dc2626' : themeColors.textSecondary }]}>
                    {x.status === 'paid' ? `Paid ${fmt(dayOnly(x.paidAt), { day: 'numeric', month: 'short' })}` : `Due ${fmt(dayOnly(x.dueDate), { day: 'numeric', month: 'short' })}`}
                  </Text>
                </View>
              )) : null}
              {nextDue && !cancelled ? (
                <Pressable onPress={payNext} disabled={paying} style={[s.btnDark, { backgroundColor: themeColors.text, opacity: paying ? 0.6 : 1 }]} accessibilityRole="button">
                  {paying ? <ActivityIndicator color={themeColors.surface} /> : (
                    <Text style={[s.btnDarkText, { color: themeColors.surface }]}>Pay {inr(nextDue.amount)} now</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}

        {/* Day by day */}
        {itinerary.length > 0 ? (
          <>
            <Text style={[s.h2, s.pad, { color: themeColors.text }]}>Your plan</Text>
            <View style={[s.list, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {itinerary.map((d, i) => {
                const open = openDay === i;
                const date = start ? new Date(+start + i * 86400000) : null;
                const today = phase?.kind === 'during' && phase.n === i + 1;
                const meals = d.meals && typeof d.meals === 'object' && !Array.isArray(d.meals)
                  ? Object.keys(MEAL).filter((m) => d.meals[m]?.included).map((m) => MEAL[m]) : [];
                const acts = (d.activities || []).map((a: any) => (typeof a === 'string' ? a : a?.title || a?.name)).filter(Boolean);
                return (
                  <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: themeColors.border } : null}>
                    <Pressable onPress={() => setOpenDay(open ? null : i)} style={s.dayRow} accessibilityRole="button" accessibilityState={{ expanded: open }}>
                      <View style={[s.dayDate, today && { backgroundColor: themeColors.text }]}>
                        <Text style={[s.dayWk, { color: today ? themeColors.surface : themeColors.textSecondary }]}>{fmt(date, { weekday: 'short' })}</Text>
                        <Text style={[s.dayNo, { color: today ? themeColors.surface : themeColors.text }]}>{date ? date.getDate() : i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.small, { color: today ? '#059669' : themeColors.textSecondary, fontWeight: '700' }]}>{today ? 'TODAY' : `DAY ${d.dayNumber || i + 1}`}</Text>
                        <Text style={[s.dayTitle, { color: themeColors.text }]} numberOfLines={open ? undefined : 2}>{d.title || `Day ${i + 1}`}</Text>
                      </View>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={themeColors.textTertiary} />
                    </Pressable>
                    {open ? (
                      <View style={s.dayBody}>
                        {d.description ? <Text style={[s.body, { color: themeColors.textSecondary }]}>{d.description}</Text> : null}
                        {acts.length ? <Text style={[s.body, { color: themeColors.text }]}>📍 {acts.join(' · ')}</Text> : null}
                        {d.accommodation?.hotelName ? <Text style={[s.body, { color: themeColors.text }]}>🛏 {d.accommodation.hotelName}</Text> : null}
                        {meals.length ? <Text style={[s.body, { color: themeColors.text }]}>🍽 {meals.join(', ')}</Text> : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {/* Hotels */}
        {hotels.length > 0 ? (
          <>
            <Text style={[s.h2, s.pad, { color: themeColors.text }]}>Your hotels</Text>
            <View style={[s.list, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {hotels.map((h, i) => (
                <Pressable
                  key={`${h.name}-${i}`}
                  onPress={() => Linking.openURL(h.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${h.city || ''}`)}`)}
                  style={[s.hotel, i > 0 && { borderTopWidth: 1, borderTopColor: themeColors.border }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="business-outline" size={18} color={themeColors.textSecondary} />
                  <View style={{ flex: 1 }}>
                    {h.city ? <Text style={[s.small, { color: themeColors.textSecondary }]}>{h.city}</Text> : null}
                    <Text style={[s.dayTitle, { color: themeColors.text }]}>{h.name}</Text>
                  </View>
                  <Ionicons name="navigate-outline" size={17} color={themeColors.textTertiary} />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {/* Help */}
        <Text style={[s.h2, s.pad, { color: themeColors.text }]}>Help</Text>
        <View style={[s.list, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
          {bizPhone ? (
            <Action icon="call-outline" title={`Call ${biz.businessName || 'your operator'}`} sub="Your trip operator" onPress={() => Linking.openURL(`tel:+${bizPhone}`)} />
          ) : null}
          <Action icon="logo-whatsapp" iconColor="#16A34A" title="Prayana support on WhatsApp" sub="Changes, questions, anything" first={!bizPhone}
            onPress={() => wa(WA_NUMBER, `Hi, about my booking ${b.bookingReference || b._id} (${title})`)} />
          {reminders !== null ? (
            <Action icon={reminders ? 'notifications' : 'notifications-off-outline'} title={reminders ? 'Trip reminders on' : 'Trip reminders off'}
              sub="Evening before, 2 h before pickup, payment due dates" onPress={toggleReminders} toggle={reminders} />
          ) : null}
          <Action icon="document-text-outline" title={invBusy ? 'Getting your invoice…' : 'Tax invoice'} sub="PDF to save or share" onPress={openInvoice} />
          {b.status === 'completed' ? (
            <Action icon="camera-outline" title="Share your trip photos" sub="They help other travellers choose" onPress={() => router.push(`/bookings/memories/${b._id}` as any)} />
          ) : null}
          {pkg._id || pkg.slug ? (
            <Action icon="open-outline" title="View the trip page" sub="Itinerary, inclusions, policies" onPress={() => router.push(`/packages/${pkg._id}` as any)} />
          ) : null}
        </View>

        {canCancel ? (
          <Pressable onPress={cancelTrip} style={s.cancel} accessibilityRole="button">
            <Text style={s.cancelText}>Cancel this trip</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Row({ icon, k, v, onPress, action }: { icon: string; k: string; v?: string; onPress?: () => void; action?: string }) {
  const { themeColors } = useTheme();
  if (!v) return null;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={s.row}>
      <Ionicons name={icon as any} size={17} color={themeColors.textSecondary} />
      <Text style={[s.rowK, { color: themeColors.textSecondary }]}>{k}</Text>
      <Text style={[s.rowV, { color: themeColors.text }]} numberOfLines={2}>{v}</Text>
      {action ? <Ionicons name={action as any} size={16} color={themeColors.textTertiary} /> : null}
    </Pressable>
  );
}

function Action({ icon, iconColor, title, sub, onPress, first, toggle }: {
  icon: string; iconColor?: string; title: string; sub: string; onPress: () => void; first?: boolean; toggle?: boolean;
}) {
  const { themeColors } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.action, !first && { borderTopWidth: 1, borderTopColor: themeColors.border }, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <View style={[s.actIcon, { backgroundColor: themeColors.background }]}>
        <Ionicons name={icon as any} size={19} color={iconColor || themeColors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.dayTitle, { color: themeColors.text }]}>{title}</Text>
        <Text style={[s.small, { color: themeColors.textSecondary }]}>{sub}</Text>
      </View>
      {toggle === undefined ? <Ionicons name="chevron-forward" size={16} color={themeColors.textTertiary} /> : (
        <View style={[s.switch, { backgroundColor: toggle ? '#059669' : themeColors.border }]}>
          <View style={[s.knob, toggle && { alignSelf: 'flex-end' }]} />
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { height: 300, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden', backgroundColor: '#111827' },
  heroTop: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  offPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  offText: { fontSize: 12, fontWeight: '700', color: '#111827' },
  heroBottom: { position: 'absolute', left: 18, right: 18, bottom: 20, gap: 6 },
  status: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 12, fontWeight: '800' },
  heroTitle: { color: '#fff', fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.3 },
  heroDates: { color: 'rgba(255,255,255,0.88)', fontSize: 14, fontWeight: '600' },
  count: { marginHorizontal: 18, marginTop: -22, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 13 },
  countText: { fontSize: 16, fontWeight: '800', flex: 1 },
  countSub: { fontSize: 13, fontWeight: '600', opacity: 0.85 },
  card: { marginHorizontal: 18, marginTop: 14, borderWidth: 1, borderRadius: 20, padding: 16 },
  list: { marginHorizontal: 18, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  pad: { paddingHorizontal: 18, marginTop: 22, marginBottom: 10 },
  h2: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rowK: { width: 84, fontSize: 13, fontWeight: '500' },
  rowV: { flex: 1, fontSize: 14, fontWeight: '700' },
  payTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  small: { fontSize: 12, fontWeight: '500' },
  big: { fontSize: 24, fontWeight: '800' },
  mid: { fontSize: 16, fontWeight: '800' },
  bar: { height: 8, borderRadius: 4, marginTop: 12, marginBottom: 6, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#059669', borderRadius: 4 },
  instRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  instText: { flex: 1, fontSize: 14, fontWeight: '600' },
  btnDark: { height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 12, paddingHorizontal: 22 },
  btnDarkText: { fontSize: 16, fontWeight: '800' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  dayDate: { width: 44, borderRadius: 12, alignItems: 'center', paddingVertical: 5 },
  dayWk: { fontSize: 11, fontWeight: '700' },
  dayNo: { fontSize: 18, fontWeight: '800', lineHeight: 22 },
  dayTitle: { fontSize: 14.5, fontWeight: '700', lineHeight: 20 },
  dayBody: { paddingLeft: 70, paddingRight: 16, paddingBottom: 14, gap: 8 },
  body: { fontSize: 13.5, lineHeight: 20 },
  hotel: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  actIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  switch: { width: 40, height: 24, borderRadius: 12, padding: 3, justifyContent: 'center' },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' },
  stars: { flexDirection: 'row', gap: 8 },
  input: { borderWidth: 1, borderRadius: 14, padding: 12, minHeight: 80, textAlignVertical: 'top', fontSize: 14 },
  cancel: { alignSelf: 'center', marginTop: 22, padding: 10 },
  cancelText: { color: '#dc2626', fontSize: 14, fontWeight: '700' },
});

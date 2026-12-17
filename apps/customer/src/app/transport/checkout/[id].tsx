// Booking a rental: the dates and place, who drives, then pay.
//
// `id` in the route is the vehicle's SLUG (the server opens listings by slug).
// The price is always the server's own estimate for the chosen dates, GST and
// platform fee included, never one the app works out.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { Button, Card, Stepper, TextInput, colors, fontSize, fontWeight, spacing, useTheme } from '@prayana/shared-ui';
import { transportAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { DateField } from '../../../components/common/DateField';
import { InfoLine, PointPicker, RentalBill, TimeChips } from '../../../components/transport/RentalBits';
import { requiredDocsFor } from '../../../lib/legalRegistry';
import { cleanPhone, fullIndianPhone, indianPhoneInput, indianPhoneOk } from '../../../lib/phoneInput';
import { goBack } from '../../../lib/goBack';
import { openInApp, SITE_URL } from '../../../lib/openInApp';
import { isGuest } from '../../../lib/guestSession';
import { useRidePayment } from '../../../lib/useRidePayment';
import {
  RENTAL_TIMES,
  addDays,
  bookingBody,
  canBook,
  cancelRule,
  clock,
  dayToDate,
  driverProblem,
  dropPointsOf,
  estimateQuery,
  firstFreePoint,
  isSelfDrive,
  isTwoWheeler,
  minDriverAge,
  pickupPointsOf,
  pickupTimes,
  pointName,
  shopPlace,
  shortDay,
  tripProblem,
  vehicleName,
  type PriceEstimate,
  type RentalForm,
  type Vehicle,
} from '../../../lib/vehicles';

type Step = 'trip' | 'driver' | 'pay';
const STEPS: Step[] = ['trip', 'driver', 'pay'];

type Quote =
  | { state: 'idle' | 'loading' }
  | { state: 'ready'; price: PriceEstimate }
  | { state: 'taken' }
  | { state: 'error' };

const EMPTY: RentalForm = {
  pickupDate: '', dropDate: '', pickupTime: '10:00', dropTime: '10:00',
  pickupPointId: '', dropPointId: '', pickupText: '', dropText: '',
  name: '', age: '', phone: '', email: '',
};

export default function TransportCheckoutScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { themeColors, brand } = useTheme();

  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>('trip');
  const [form, setForm] = useState<RentalForm>(EMPTY);
  const [quote, setQuote] = useState<Quote>({ state: 'idle' });
  const [agreed, setAgreed] = useState(false);
  const [booking, setBooking] = useState(false);
  const { pay, busy: paying } = useRidePayment();
  const submitting = booking || paying;

  // Each step starts at its top, not wherever the last one was scrolled to
  const scroller = useRef<ScrollView>(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [step]);

  const set = useCallback((patch: Partial<RentalForm>) => setForm((f) => ({ ...f, ...patch })), []);

  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardUp(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!id) return;
      setLoading(true);
      try {
        const res: any = await transportAPI.getVehicleBySlug(id);
        if (!live) return;
        const v: Vehicle | null = res?.data || null;
        setVehicle(v);
        set({ pickupPointId: firstFreePoint(pickupPointsOf(v)), dropPointId: firstFreePoint(dropPointsOf(v)) });
      } catch {
        // falls through to "isn't available"
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [id, set]);

  // Who's signed in, as a start; anything typed stays
  useEffect(() => {
    if (!user || isGuest(user)) return;
    setForm((f) => ({
      ...f,
      name: f.name || user.displayName || '',
      email: f.email || user.email || '',
      phone: f.phone || indianPhoneInput(user.phoneNumber || ''),
    }));
  }, [user]);

  const selfDrive = isSelfDrive(vehicle);
  const now = new Date();
  const times = pickupTimes(form.pickupDate, now);
  const datesReady = !!vehicle && !!form.pickupDate && !!form.dropDate && form.dropDate >= form.pickupDate;

  // The booking already made for exactly these details, so going back from the
  // payment sheet and paying again doesn't book the vehicle twice.
  const held = useRef<{ id: string; key: string } | null>(null);
  const letGo = useCallback(async () => {
    const old = held.current;
    held.current = null;
    if (old) await transportAPI.cancelBooking(old.id, { reason: 'Details changed before payment' }).catch(() => {});
  }, []);

  // The price and whether it's free, asked again whenever the dates or the
  // pickup point change. A slow answer for old dates is dropped.
  const query = useMemo(
    () => (datesReady ? estimateQuery(form) : null),
    [datesReady, form.pickupDate, form.dropDate, form.pickupTime, form.dropTime, form.pickupPointId, form.dropPointId], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ask = useRef(0);
  const loadQuote = useCallback(async () => {
    const turn = ++ask.current;
    if (!vehicle || !query) {
      setQuote({ state: 'idle' });
      return;
    }
    setQuote({ state: 'loading' });
    // Our own unpaid hold would make the vehicle look taken
    if (held.current) await letGo();
    try {
      const [free, price]: any[] = await Promise.all([
        transportAPI.checkAvailability(vehicle._id, { startDate: query.pickupDate, endDate: query.dropDate }),
        transportAPI.getPriceEstimate(vehicle._id, query),
      ]);
      if (turn !== ask.current) return;
      if (free?.data?.available === false) setQuote({ state: 'taken' });
      else if (Number(price?.data?.totalAmount) > 0) setQuote({ state: 'ready', price: price.data });
      else setQuote({ state: 'error' });
    } catch {
      if (turn === ask.current) setQuote({ state: 'error' });
    }
  }, [vehicle, query, letGo]);
  useEffect(() => { loadQuote(); }, [loadQuote]);

  const openRide = (bookingId: string, params = '') => router.replace(`/bookings/ride/${bookingId}${params}` as any);

  const handlePay = async () => {
    if (!vehicle || quote.state !== 'ready' || submitting) return;
    if (!agreed) {
      Toast.show({ type: 'error', text1: 'Please accept the terms to continue' });
      return;
    }
    const legal = requiredDocsFor(selfDrive ? 'booking:transport_self_drive' : 'booking:transport_chauffeur')
      .map((d) => ({ slug: d.slug, version: d.version }));
    const body = bookingBody(vehicle, form, { phone: fullIndianPhone(form.phone), legal });
    const key = JSON.stringify(body);

    if (held.current?.key !== key) {
      setBooking(true);
      try {
        // Details changed: the old hold would block these very dates
        await letGo();
        const res: any = await transportAPI.createBooking(body);
        if (!res?.data?._id) throw new Error(res?.message || 'Please try again.');
        held.current = { id: res.data._id, key };
      } catch (e: any) {
        Toast.show({ type: 'error', text1: "Couldn't book it", text2: e?.message || 'Please try again.' });
        if (e?.code === 'VEHICLE_JUST_BOOKED' || /no vehicles available|blocked dates/i.test(e?.message || '')) {
          setStep('trip');
          loadQuote();
        }
        return;
      } finally {
        setBooking(false);
      }
    }

    const bookingId = held.current!.id;
    const r = await pay({
      bookingId,
      description: vehicleName(vehicle),
      contact: { name: form.name.trim(), email: form.email.trim(), phone: fullIndianPhone(form.phone) },
    });
    if (r.status === 'paid') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({ type: 'success', text1: 'Booked and paid', text2: 'The shop has your booking.' });
      openRide(bookingId);
    } else if (r.status === 'unsure') {
      Toast.show({ type: 'info', text1: 'Checking your payment', text2: r.message });
      openRide(bookingId, '?checking=1');
    } else if (r.status === 'expired') {
      held.current = null;
      Toast.show({ type: 'error', text1: 'That took over 15 minutes', text2: 'Press Pay again to book it afresh.' });
      loadQuote();
    } else if (r.status === 'failed') {
      Toast.show({ type: 'error', text1: "Payment didn't go through", text2: r.message });
    } else {
      Toast.show({ type: 'info', text1: 'Not paid yet', text2: 'We keep the vehicle for you for 15 minutes.' });
    }
  };

  const next = () => {
    const problem =
      step === 'trip'
        ? tripProblem(vehicle, form, new Date())
        : driverProblem(vehicle, form) || (indianPhoneOk(form.phone) ? null : 'Check the phone number');
    if (problem) {
      Toast.show({ type: 'error', text1: problem });
      return;
    }
    if (quote.state !== 'ready') {
      const text1 =
        quote.state === 'taken' ? 'Not free on these dates' : quote.state === 'loading' ? 'Getting the price…' : "Couldn't get the price";
      Toast.show({ type: quote.state === 'loading' ? 'info' : 'error', text1 });
      if (quote.state === 'error') loadQuote();
      return;
    }
    Haptics.selectionAsync();
    setStep(step === 'trip' ? 'driver' : 'pay');
  };

  const back = () => {
    const i = STEPS.indexOf(step);
    if (i > 0) setStep(STEPS[i - 1]);
    else goBack('/transport');
  };

  const page = [styles.container, { backgroundColor: themeColors.backgroundSecondary }];
  const text = { color: themeColors.text };
  const muted = { color: themeColors.textSecondary };

  if (loading) {
    return (
      <SafeAreaView style={page} edges={['top']}>
        <View style={styles.center}><ActivityIndicator size="large" color={colors.primary[500]} /></View>
      </SafeAreaView>
    );
  }

  if (!vehicle || !canBook(vehicle)) {
    return (
      <SafeAreaView style={page} edges={['top']}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text style={[styles.errorTitle, text]}>This vehicle isn&apos;t available</Text>
          <Button title="See other vehicles" onPress={() => router.replace('/transport' as any)} variant="primary" size="md" />
        </View>
      </SafeAreaView>
    );
  }

  const pickups = pickupPointsOf(vehicle);
  const drops = dropPointsOf(vehicle);
  const shop = shopPlace(vehicle);
  const collectFrom = form.pickupPointId ? pointName(vehicle, form.pickupPointId) : selfDrive ? shop : form.pickupText.trim();
  const returnTo = form.dropPointId ? pointName(vehicle, form.dropPointId) : selfDrive ? shop : form.dropText.trim() || collectFrom;
  const minAge = minDriverAge(vehicle);
  const cancel = cancelRule(vehicle.cancellationPolicy);
  const price = quote.state === 'ready' ? quote.price : null;
  const docs = requiredDocsFor(selfDrive ? 'booking:transport_self_drive' : 'booking:transport_chauffeur');

  return (
    <SafeAreaView style={page} edges={['top']}>
      <View style={[styles.topBar, { backgroundColor: themeColors.background, borderBottomColor: themeColors.border }]}>
        <TouchableOpacity onPress={back} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={themeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.topBarTitle, text]} numberOfLines={1}>{vehicleName(vehicle)}</Text>
        <View style={{ width: 26 }} />
      </View>

      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <Stepper steps={['Dates', selfDrive ? 'Driver' : 'Contact', 'Pay']} currentStep={STEPS.indexOf(step)} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView ref={scroller} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {step === 'trip' && (
            <View style={styles.section}>
              <DateField
                label="Collect on"
                value={form.pickupDate}
                minimumDate={now}
                onChange={(d) => {
                  const open = pickupTimes(d, new Date());
                  set({
                    pickupDate: d,
                    // Keep the length sensible: the return is never before the pickup
                    dropDate: !form.dropDate || form.dropDate < d ? addDays(d, 1) : form.dropDate,
                    pickupTime: open.includes(form.pickupTime) ? form.pickupTime : open[0] || '',
                  });
                }}
              />
              {form.pickupDate ? (
                <TimeChips label="Collect at" value={form.pickupTime} options={times} onChange={(t) => set({ pickupTime: t })} />
              ) : null}
              <DateField
                label="Return on"
                value={form.dropDate}
                minimumDate={dayToDate(form.pickupDate) || now}
                onChange={(d) => set({ dropDate: d })}
              />
              {form.dropDate ? (
                <TimeChips label="Return by" value={form.dropTime} options={RENTAL_TIMES} onChange={(t) => set({ dropTime: t })} />
              ) : null}

              {pickups.length ? (
                <PointPicker question="Where do you collect it?" points={pickups} shop={shop} value={form.pickupPointId} onChange={(v) => set({ pickupPointId: v })} />
              ) : selfDrive ? (
                <Card style={styles.card}>
                  <InfoLine icon="storefront-outline" title={`Collect from ${shop}`} text="The shop shares the exact address after you book. No home delivery." />
                </Card>
              ) : (
                <TextInput label="Where should the driver pick you up?" value={form.pickupText} onChangeText={(t) => set({ pickupText: t.slice(0, 120) })} placeholder="Airport, hotel or area" />
              )}
              {drops.length ? (
                <PointPicker question="Where do you return it?" points={drops} shop={shop} value={form.dropPointId} onChange={(v) => set({ dropPointId: v })} />
              ) : !selfDrive ? (
                <TextInput label="Where to? (optional)" value={form.dropText} onChangeText={(t) => set({ dropText: t.slice(0, 120) })} placeholder="Same as pickup if left empty" />
              ) : null}
            </View>
          )}

          {step === 'driver' && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, text]}>{selfDrive ? "Who's driving?" : 'Who should the driver ask for?'}</Text>
              <TextInput label={selfDrive ? "Driver's full name" : 'Your name'} value={form.name} onChangeText={(t) => set({ name: t.slice(0, 80) })} placeholder={selfDrive ? 'As on the driving licence' : 'Full name'} autoComplete="name" textContentType="name" />
              {selfDrive ? (
                <TextInput label="Driver's age" hint={`${minAge} or over for this ${isTwoWheeler(vehicle) ? 'bike' : 'car'}`} value={form.age} onChangeText={(t) => set({ age: t.replace(/\D/g, '').slice(0, 2) })} placeholder={String(minAge + 4)} keyboardType="number-pad" maxLength={2} />
              ) : null}
              <TextInput
                label="Phone"
                value={form.phone}
                onChangeText={(t) => set({ phone: indianPhoneInput(cleanPhone(t, { allowPlus: true })) })}
                placeholder="98765 43210"
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                leftIcon={form.phone.startsWith('+') ? undefined : <Text style={[styles.dial, muted]}>+91</Text>}
                hint="The shop calls this number about the pickup"
              />
              <TextInput label="Email" value={form.email} onChangeText={(t) => set({ email: t })} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
              {selfDrive ? (
                <Card style={styles.card}>
                  <InfoLine
                    icon="card-outline"
                    title="Bring the original driving licence"
                    text={`The shop checks it when you collect the ${isTwoWheeler(vehicle) ? 'bike' : 'car'}, along with a government ID. Nothing to upload here.`}
                  />
                </Card>
              ) : null}
            </View>
          )}

          {step === 'pay' && (
            <View style={styles.section}>
              <Card style={styles.card}>
                <InfoLine icon="calendar-outline" title={`${shortDay(form.pickupDate)}, ${clock(form.pickupTime)}`} text={collectFrom} />
                <InfoLine icon="flag-outline" title={`${shortDay(form.dropDate)}, ${clock(form.dropTime)}`} text={returnTo} />
                <InfoLine icon="person-outline" title={`${form.name.trim()}${selfDrive && form.age ? `, ${form.age}` : ''}`} text={`${fullIndianPhone(form.phone).replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2')}\n${form.email.trim()}`} />
              </Card>
              {cancel ? (
                <Card style={styles.card}><InfoLine icon="refresh-outline" title="If you cancel" text={cancel} /></Card>
              ) : null}
              <TouchableOpacity
                style={styles.legalRow}
                activeOpacity={0.7}
                onPress={() => setAgreed((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: agreed }}
              >
                <View style={[styles.checkbox, { borderColor: themeColors.border }, agreed && { backgroundColor: brand[500], borderColor: brand[500] }]}>
                  {agreed && <Ionicons name="checkmark" size={14} color="#fff" />}
                </View>
                <Text style={[styles.legalText, muted]}>
                  I agree to the{' '}
                  {docs.map((d, i) => (
                    <Text key={d.slug}>
                      <Text style={styles.legalLink} onPress={() => openInApp(`${SITE_URL}${d.href}`)}>{d.title}</Text>
                      {i < docs.length - 1 ? (i === docs.length - 2 ? ' & ' : ', ') : ''}
                    </Text>
                  ))}
                  .
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {datesReady ? (
            <Card style={[styles.card, { marginTop: spacing.lg }]}>
              {price ? (
                <RentalBill price={price} total={Number(price.totalAmount)} totalLabel="Total to pay now" deposit={Number(price.securityDeposit) || 0} />
              ) : quote.state === 'taken' ? (
                <InfoLine icon="close-circle-outline" title="Not free on these dates" text="Someone has it then. Try other dates or another vehicle." />
              ) : quote.state === 'error' ? (
                <TouchableOpacity onPress={loadQuote} accessibilityRole="button">
                  <InfoLine icon="cloud-offline-outline" title="Couldn't get the price" text="Tap to try again." />
                </TouchableOpacity>
              ) : (
                <ActivityIndicator color={colors.primary[500]} />
              )}
            </Card>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Outside the KeyboardAvoidingView: this footer is absolutely positioned
          at bottom:0, so inside it rode up over the field being typed into. */}
      {keyboardUp ? null : (
        <SafeAreaView edges={['bottom']} style={[styles.footer, { backgroundColor: themeColors.background, borderTopColor: themeColors.border }]}>
          <Button
            title={step === 'pay' ? (price ? `Pay ₹${Math.round(Number(price.totalAmount)).toLocaleString('en-IN')}` : 'Getting the price…') : 'Continue'}
            onPress={step === 'pay' ? handlePay : next}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={submitting || (step === 'pay' && (!agreed || !price))}
            icon={<Ionicons name={step === 'pay' ? 'lock-closed' : 'arrow-forward'} size={18} color="#fff" />}
          />
        </SafeAreaView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  errorTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  topBarTitle: { flex: 1, textAlign: 'center', fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: 140 },
  section: { marginTop: spacing.xl, gap: spacing.lg },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
  card: { padding: spacing.lg, gap: spacing.md },
  dial: { fontSize: fontSize.md },
  legalRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  legalText: { flex: 1, fontSize: fontSize.sm, lineHeight: 20 },
  legalLink: { color: colors.primary[600], fontWeight: fontWeight.semibold },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.lg, borderTopWidth: 1 },
});

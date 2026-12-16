// Checkout for a hotel booked at once. Opening it prices the rate again with
// the hotel (PreBook): the price may have moved since the search, and the
// answer says what this hotel needs from the guests (PAN, passport, how names
// are written, GST, travel details), so the form asks for exactly that. The
// price is held for a short time, shown as a clock.
//
// Signing in comes first, as on the other checkouts: the booking belongs to an
// account, and signing in opens the screen afresh, which would lose a filled
// form. Pay makes the booking (nothing is held at the hotel until it's paid),
// then the order, Razorpay, verify, and the booking page, which follows the
// hotel's confirmation. The same booking is paid on another Pay tap unless the
// details or the quote changed.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { fonts } from '@prayana/shared-ui';
import { fetchUserProfile, hotelBookingAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { comboTitle, errorCode, errorText, fmtDay, guestsLabel, inr, nightsBetween, nightsLabel, parseQuery, queryParams } from '../../lib/hotels';
import {
  ADULT_TITLES, CHILD_TITLES, EMAIL, GSTIN, GUEST_FIELDS, PHONE, TITLE_LABEL, blankGuests, blankTravel, guestErrors, guestLabel, guestPayload, isLead, legLimits, legsNeeded, normalizePhone, panRequiredSet, sameShape, tidyName, travelErrors, travelPayload,
  type GuestErrors, type GuestField, type HotelGuest, type Leg, type LegErrors, type Requirements,
} from '../../lib/hotelGuests';
import { useHotelPayment } from '../../lib/useHotelPayment';
import { useHotelsConfig } from '../../lib/hotelsConfig';
import { isGuest } from '../../lib/guestSession';
import { isPlaceholderName } from '../../lib/userName';
import { track } from '../../lib/analytics';
import type { AcceptedLegalDoc } from '../../lib/legalRegistry';
import { DateField } from '../../components/common/DateField';
import { LegalAcceptanceBlock, isAcceptanceComplete } from '../../components/common/LegalAcceptanceBlock';
import { CheckoutBar } from '../../components/booking/CheckoutBar';
import { Skeleton } from '../../components/ui/Skeleton';
import { Card, Chip, HotelPhoto, HotelTopBar, PrimaryButton, Problem, SectionTitle, Stars, TestBanner, useHotelColors } from '../../components/hotels/HotelBits';
import { Bullets, Fold, PayAtHotel, RateFacts } from '../../components/hotels/StayBits';
import { Field } from '../../components/hotels/Field';

// The server refuses a quote with under two minutes left (paying takes time
// too), so the clock runs to that moment.
const BOOK_MARGIN_MS = 2 * 60 * 1000;
const clock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const asDate = (ymd: string) => new Date(`${ymd}T00:00:00`);

type Trouble = { kind: 'expired' | 'gone' | 'off' | 'network'; text?: string };
type Notice = { title: string; text?: string; list?: string[] };

export default function HotelCheckoutScreen() {
  const c = useHotelColors();
  const params = useLocalSearchParams() as Record<string, string>;
  const { search: searchId, hotel: hotelCode, option: optionId } = params;
  const query = useMemo(() => parseQuery(params), [JSON.stringify(params)]); // eslint-disable-line react-hooks/exhaustive-deps
  const { user, isLoading: authLoading } = useAuth();
  const guestUser = isGuest(user as any);
  const uid = (user as any)?.uid;
  const { sandbox } = useHotelsConfig();
  const { startPayment, phase, busy } = useHotelPayment();

  const [quote, setQuote] = useState<any>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [reload, setReload] = useState(0);
  const [guests, setGuests] = useState<HotelGuest[]>([]);
  const [errs, setErrs] = useState<GuestErrors[]>([]);
  const [contact, setContact] = useState({ name: '', phone: '', email: '' });
  const [contactErrs, setContactErrs] = useState<{ phone?: string; email?: string }>({});
  const [gst, setGst] = useState({ on: false, number: '', companyName: '' });
  const [gstErrs, setGstErrs] = useState<{ number?: string; companyName?: string }>({});
  const [travel, setTravel] = useState(blankTravel);
  const [travelErrs, setTravelErrs] = useState<Partial<Record<Leg, LegErrors>>>({});
  const [accepted, setAccepted] = useState<AcceptedLegalDoc[]>([]);
  const [termsNote, setTermsNote] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const booking = useRef<{ id: string; reference?: string; sig: string } | null>(null);

  const scroll = useRef<ScrollView>(null);
  const spots = useRef<Record<string, number>>({});
  const mark = (k: string) => ({ onLayout: (e: any) => { spots.current[k] = e.nativeEvent.layout.y; } });
  const goTo = (k: string) => scroll.current?.scrollTo({ y: Math.max(0, (spots.current[k] || 0) - 12), animated: true });

  // ---- the price, again ----
  const valid = /^[a-f0-9]{24}$/i.test(searchId || '') && /^\d{1,12}$/.test(hotelCode || '') && /^\d{1,4}$/.test(optionId || '');
  useEffect(() => {
    if (!valid || authLoading || guestUser) return undefined;
    let alive = true;
    setQuote(null);
    setTrouble(null);
    hotelBookingAPI
      .prebook({ searchId, hotelCode, optionId })
      .then((r: any) => {
        if (!alive) return;
        setQuote(r.data);
        const fresh = blankGuests(r.data?.search?.query?.rooms || query.rooms);
        setGuests((prev) => (prev.length && sameShape(prev, fresh) ? prev : fresh));
      })
      .catch((e: any) => {
        if (!alive) return;
        const code = errorCode(e);
        if (code === 'RATES_EXPIRED' || code === 'SEARCH_GONE') setTrouble({ kind: 'expired' });
        else if (code === 'ROOM_GONE' || code === 'HOTEL_GONE') setTrouble({ kind: 'gone', text: errorText(e) });
        else if (code === 'HOTELS_OFF') setTrouble({ kind: 'off' });
        else setTrouble({ kind: 'network', text: errorText(e, "The hotel isn't answering right now.") });
      });
    return () => { alive = false; };
  }, [valid, authLoading, guestUser, searchId, hotelCode, optionId, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  // Contact details from the account, only where nothing has been typed.
  useEffect(() => {
    if (guestUser) return undefined;
    let alive = true;
    const u = user as any;
    const fill = (n?: string, ph?: string, em?: string) => {
      if (!alive) return;
      const name = isPlaceholderName(n) ? '' : String(n || '');
      setContact((x) => ({
        name: x.name || name,
        phone: x.phone || (PHONE.test(normalizePhone(ph)) ? normalizePhone(ph) : ''),
        email: x.email || (em && em !== 'guest@prayana.ai' ? em : ''),
      }));
    };
    fill(u?.displayName || u?.name, u?.phoneNumber || u?.phone, u?.email);
    fetchUserProfile()
      .then((r: any) => {
        const p = r?.data?.profile || r?.data || {};
        fill(p.name, p.phone, p.email || p.emailPreference);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the clock ----
  const holdUntil = quote?.payBy ? new Date(quote.payBy).getTime() - BOOK_MARGIN_MS : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!holdUntil) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [holdUntil]);
  const left = holdUntil ? holdUntil - now : null;
  const timedOut = left != null && left <= 0 && phase !== 'open' && phase !== 'verifying';

  // ---- the form ----
  const req: Requirements = quote?.requirements || {};
  const stay = { checkIn: quote?.search?.query?.checkIn || query.checkIn, checkOut: quote?.search?.query?.checkOut || query.checkOut };
  const rooms = quote?.search?.query?.rooms || query.rooms;
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const panSet = useMemo(() => panRequiredSet(guests, req), [guests, quote]); // eslint-disable-line react-hooks/exhaustive-deps
  const legs = legsNeeded(req);
  const total = quote?.pricing?.total;

  // Kept beside the state: autofill sets first and last name in the same moment,
  // and the second must see the first.
  const typed = useRef(guests);
  typed.current = guests;
  const setGuest = (i: number, field: GuestField, value: string) => {
    const list = typed.current.map((g, j) => (j === i ? { ...g, [field]: value } : g));
    typed.current = list;
    setGuests(list);
    if (!errs.length) return;
    // An edit clears the errors it fixed; new ones wait for the next Pay.
    const fresh = guestErrors(list, req, { checkOut: stay.checkOut });
    setErrs((old) => old.map((e, j) => Object.fromEntries(Object.entries(e || {}).filter(([k]) => fresh[j]?.[k as GuestField])) as GuestErrors));
  };

  /** Checks everything; the name of the first part with a mistake, or null. */
  const validate = (): string | null => {
    const g = guestErrors(guests, req, { checkOut: stay.checkOut });
    const t = travelErrors(travel, req, stay);
    const ce: typeof contactErrs = {};
    if (!PHONE.test(normalizePhone(contact.phone))) ce.phone = 'Enter a 10-digit Indian mobile number';
    if (!EMAIL.test(contact.email.trim())) ce.email = 'Enter a valid email for the booking voucher';
    const ge: typeof gstErrs = {};
    if (req.gstAllowed && gst.on && (gst.number.trim() || gst.companyName.trim())) {
      if (!GSTIN.test(gst.number.trim().toUpperCase())) ge.number = 'Enter a valid 15-character GSTIN';
      if (!gst.companyName.trim()) ge.companyName = 'Enter the company name';
    }
    setErrs(g); setTravelErrs(t); setContactErrs(ce); setGstErrs(ge);
    const bad = g.findIndex((e) => GUEST_FIELDS.some((f) => e[f]));
    if (bad >= 0) return `room-${guests[bad].room}`;
    if (Object.keys(t).length) return 'travel';
    if (Object.keys(ce).length) return 'contact';
    if (Object.keys(ge).length) return 'gst';
    return null;
  };

  const refused = (e: any) => {
    const code = errorCode(e);
    const list = Array.isArray(e?.data?.problems) ? e.data.problems.map((x: any) => (typeof x === 'string' ? x : x?.message)).filter(Boolean) : undefined;
    const say = (title: string, k: string) => { setNotice({ title, text: errorText(e), list }); goTo(k); };
    if (e?.status === 401) Toast.show({ type: 'error', text1: 'Your sign-in has expired', text2: 'Please sign out and sign in again.' });
    else if (code === 'LEGAL_REQUIRED') { setAccepted([]); setTermsNote('Our booking terms were updated. Please tick the box again, then pay.'); goTo('terms'); }
    else if (code === 'HOTELS_TEST_ONLY' || code === 'HOTELS_OFF') say("Booking isn't open yet", 'top');
    else if (code === 'BAD_GUESTS') say('Please check the guests', 'top');
    else if (code === 'BAD_TRANSPORT') say('Please check your travel details', 'top');
    else if (code === 'BAD_CONTACT' || code === 'BAD_GST') say('Please check your details', 'top');
    else if (code === 'RATES_EXPIRED' || code === 'NOT_QUOTED') {
      setReload((n) => n + 1);
      Toast.show({ type: 'info', text1: 'We checked the price again', text2: 'Please look at it, then pay.' });
    } else if (code === 'SEARCH_GONE') setTrouble({ kind: 'expired' });
    else Toast.show({ type: 'error', text1: "Couldn't start your booking", text2: errorText(e, 'Please try again.') });
  };

  const openBooking = useCallback((id: string, paid: boolean) => {
    router.replace({ pathname: '/hotels/booking/[id]', params: { id, ...(paid ? { paid: '1' } : {}) } } as any);
  }, []);

  const pay = () => {
    if (busy || !quote || timedOut) return;
    setNotice(null);
    const bad = validate();
    if (bad) {
      Toast.show({ type: 'error', text1: 'Please check the details', text2: 'What needs a look is marked in red.' });
      goTo(bad);
      return;
    }
    if (!isAcceptanceComplete(accepted, 'hotel')) {
      setTermsNote('Tick the box to accept the terms before you pay.');
      goTo('terms');
      return;
    }
    const lead = guests.find((g) => g.room === 0 && isLead(g));
    const payload: any = {
      searchId, hotelCode, optionId,
      guests: guests.map((g, i) => guestPayload(g, { panShown: panSet.has(i), req })),
      contact: {
        name: tidyName(contact.name) || [lead?.firstName, lead?.lastName].map(tidyName).filter(Boolean).join(' '),
        phone: normalizePhone(contact.phone),
        email: contact.email.trim(),
      },
      gst: req.gstAllowed && gst.on && gst.number.trim() ? { number: gst.number.trim().toUpperCase(), companyName: gst.companyName.trim() } : undefined,
      transport: travelPayload(travel, req),
      acceptedLegalDocs: accepted,
    };
    // A new quote (new price, new hold) needs a new booking: it's paid by another time.
    const sig = JSON.stringify([payload.guests, payload.contact, payload.gst || null, payload.transport || null, total, quote.payBy]);
    track('hotel_pay_tapped', { hotelCode, total });
    startPayment({
      contact: payload.contact,
      total,
      ensureBooking: async () => {
        if (booking.current?.sig === sig) return booking.current;
        try {
          const b = ((await hotelBookingAPI.createBooking(payload)) as any)?.data;
          if (!b?.id) throw new Error('');
          booking.current = { id: b.id, reference: b.reference, sig };
          return booking.current;
        } catch (e) {
          refused(e);
          return null;
        }
      },
      onPaid: (b) => openBooking(b?.id || booking.current!.id, true),
      onUnsure: (id) => openBooking(id, true),
      onExpired: () => {
        booking.current = null;
        setReload((n) => n + 1);
        Toast.show({ type: 'info', text1: 'The price hold ran out', text2: "We've checked the price again. Please pay once more." });
      },
    });
  };

  // ---- before there's a form ----
  const back = () => router.dismissTo({ pathname: '/hotels/results', params: queryParams(query) } as any);
  const shell = (body: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar title="Review and pay" />
      {body}
    </View>
  );

  if (!valid) return shell(<Problem title="This link doesn't point to a room" text="Please search again and pick a room."><PrimaryButton title="Search hotels" onPress={() => router.dismissTo('/hotels' as any)} /></Problem>);
  if (!authLoading && guestUser) {
    const here = `/hotels/checkout?${new URLSearchParams({ ...queryParams(query), search: searchId, hotel: hotelCode, option: optionId }).toString()}`;
    return shell(
      <Problem icon="person-circle-outline" title="Sign in to book this hotel" text="Your booking and its voucher are saved to your account, and your phone and email fill in the contact details.">
        <PrimaryButton title="Sign in" onPress={() => router.push({ pathname: '/(auth)/login', params: { redirectTo: here } } as any)} />
      </Problem>,
    );
  }
  if (trouble) {
    return shell(
      trouble.kind === 'expired' ? (
        <Problem icon="time-outline" title="These prices have timed out" text="Hotel prices change often, so they're held for a short time. Search again for current ones."><PrimaryButton title="Search again" onPress={back} /></Problem>
      ) : trouble.kind === 'gone' ? (
        <Problem icon="bed-outline" title="This room has just gone" text={trouble.text}><PrimaryButton title="See other hotels" onPress={back} /></Problem>
      ) : trouble.kind === 'off' ? (
        <Problem icon="lock-closed-outline" title="Booking isn't open right now" text="Our partner hotels can still be booked on request."><PrimaryButton title="See hotels" onPress={() => router.dismissTo('/hotels' as any)} /></Problem>
      ) : (
        <Problem icon="cloud-offline-outline" title="We couldn't check the price" text={trouble.text}><PrimaryButton title="Try again" onPress={() => setReload((n) => n + 1)} /></Problem>
      ),
    );
  }
  if (!quote) {
    return shell(
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={c.textSecondary} />
          <Text style={{ fontSize: 14, color: c.textSecondary }}>Checking the price with the hotel…</Text>
        </View>
        <Skeleton height={170} radius={18} /><Skeleton height={230} radius={18} /><Skeleton height={150} radius={18} />
      </View>,
    );
  }

  const option = quote.option || {};
  const hotel = quote.hotel || {};
  const roomNumbers = [...new Set(guests.map((g) => g.room))];
  const rose = quote.priceChanged && Number(quote.previousTotal) > 0 ? total - quote.previousTotal : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <HotelTopBar
        title="Review and pay"
        right={left != null && !timedOut ? (
          <View style={[s.clock, { backgroundColor: left < 120000 ? c.warnBg : c.soft }]} accessible accessibilityLabel={`Price held for ${clock(left)}`}>
            <Ionicons name="time-outline" size={14} color={left < 120000 ? c.warn : c.text} />
            <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'], color: left < 120000 ? c.warn : c.text }}>{clock(left)}</Text>
          </View>
        ) : undefined}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View {...mark('top')} style={{ gap: 12 }}>
            {sandbox ? <TestBanner /> : null}
            {notice ? (
              <View style={{ backgroundColor: c.badBg, borderRadius: 14, padding: 14 }} accessibilityLiveRegion="assertive">
                <Text style={{ fontSize: 14.5, fontFamily: fonts.bold, color: c.bad }}>{notice.title}</Text>
                {notice.text ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.bad, marginTop: 3 }}>{notice.text}</Text> : null}
                {notice.list?.map((x) => <Text key={x} style={{ fontSize: 13.5, lineHeight: 19, color: c.bad, marginTop: 3 }}>• {x}</Text>)}
              </View>
            ) : null}
            {rose ? (
              <View style={{ backgroundColor: rose > 0 ? c.warnBg : c.goodBg, borderRadius: 14, padding: 14 }}>
                <Text style={{ fontSize: 13.5, lineHeight: 19, color: rose > 0 ? c.warn : c.good }}>
                  The hotel&apos;s price {rose > 0 ? 'went up' : 'came down'} by {inr(Math.abs(rose))} since your search. It was {inr(quote.previousTotal)}; it&apos;s now {inr(total)}.
                </Text>
              </View>
            ) : null}
          </View>

          <Card style={{ gap: 13 }}>
            <View style={{ flexDirection: 'row', gap: 13 }}>
              <HotelPhoto uri={hotel.image || hotel.images?.[0]} style={{ width: 92, height: 92, borderRadius: 14 }} />
              <View style={{ flex: 1 }}>
                <Stars n={hotel.stars} />
                <Text style={{ fontSize: 17, lineHeight: 22, fontFamily: fonts.extrabold, letterSpacing: -0.3, color: c.text, marginTop: 3 }}>{hotel.name}</Text>
                <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, marginTop: 3 }} numberOfLines={2}>{hotel.address}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}><Text style={[s.small, { color: c.muted }]}>Check-in</Text><Text style={[s.strong, { color: c.text }]}>{fmtDay(stay.checkIn)}</Text>{hotel.checkInTime ? <Text style={[s.small, { color: c.muted }]}>from {hotel.checkInTime}</Text> : null}</View>
              <View style={{ flex: 1 }}><Text style={[s.small, { color: c.muted }]}>Check-out</Text><Text style={[s.strong, { color: c.text }]}>{fmtDay(stay.checkOut)}</Text>{hotel.checkOutTime ? <Text style={[s.small, { color: c.muted }]}>by {hotel.checkOutTime}</Text> : null}</View>
            </View>
            <Text style={{ fontSize: 13.5, color: c.textSecondary }}>{nightsLabel(nights)} · {guestsLabel(rooms)}</Text>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
            <Text style={[s.strong, { color: c.text }]}>{comboTitle(option.names)}</Text>
            <RateFacts option={option} />
            {option.cancelText?.length ? <View><Text style={[s.small, { color: c.muted, marginBottom: 4 }]}>If you cancel</Text><Bullets lines={option.cancelText} /></View> : null}
            <PayAtHotel items={option.payAtHotel} />
          </Card>

          {roomNumbers.map((room) => (
            <View key={room} {...mark(`room-${room}`)}>
            <Card style={{ gap: 18 }}>
              <SectionTitle sub={room === 0 ? 'Names as on the ID they will show at check-in.' : null}>{roomNumbers.length > 1 ? `Room ${room + 1}: who's staying` : "Who's staying"}</SectionTitle>
              {guests.map((g, i) => (g.room === room ? (
                <GuestForm key={i} g={g} req={req} errors={errs[i] || {}} askPan={panSet.has(i)} checkOut={stay.checkOut} onChange={(f, v) => setGuest(i, f, v)} />
              ) : null))}
            </Card>
            </View>
          ))}

          {legs.length ? (
            <View {...mark('travel')}>
              <Card style={{ gap: 18 }}>
                <SectionTitle sub="This rate comes with transfers, so the hotel needs to know.">How you&apos;re travelling</SectionTitle>
                {legs.map((leg) => {
                  const v = travel[leg];
                  const set = (patch: Partial<typeof v>) => { setTravel((t) => ({ ...t, [leg]: { ...t[leg], ...patch } })); setTravelErrs((e) => ({ ...e, [leg]: undefined })); };
                  const lim = legLimits(leg, stay);
                  return (
                    <View key={leg} style={{ gap: 12 }}>
                      <Text style={[s.strong, { color: c.text }]}>{leg === 'arrival' ? 'Arriving' : 'Leaving'}</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Chip label="Flight" icon="airplane-outline" on={v.type === 'flight'} onPress={() => set({ type: 'flight' })} />
                        <Chip label="Train, bus or car" icon="train-outline" on={v.type === 'surface'} onPress={() => set({ type: 'surface' })} />
                      </View>
                      <Field label={v.type === 'flight' ? 'Flight number' : 'Train, bus or car details'} value={v.number} onChangeText={(x) => set({ number: x })} error={travelErrs[leg]?.number} maxLength={40} placeholder={v.type === 'flight' ? '6E 2134' : 'Train 12952, or by car'} autoCapitalize="characters" />
                      <DateField label="Date" value={v.date} onChange={(x) => set({ date: x })} minimumDate={asDate(lim.min)} maximumDate={asDate(lim.max)} />
                      <Field label="Local time (24-hour)" value={v.clock} onChangeText={(x) => set({ clock: x })} error={travelErrs[leg]?.time} placeholder="13:30" keyboardType="numbers-and-punctuation" maxLength={5} />
                    </View>
                  );
                })}
              </Card>
            </View>
          ) : null}

          <View {...mark('contact')}>
            <Card style={{ gap: 14 }}>
              <SectionTitle sub="The voucher and any news about the booking go here.">Contact</SectionTitle>
              <Field label="Mobile number" value={contact.phone} onChangeText={(v) => { setContact((x) => ({ ...x, phone: v.replace(/[^\d+ ]/g, '') })); setContactErrs((e) => ({ ...e, phone: undefined })); }} error={contactErrs.phone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="98765 43210" />
              <Field label="Email" value={contact.email} onChangeText={(v) => { setContact((x) => ({ ...x, email: v })); setContactErrs((e) => ({ ...e, email: undefined })); }} error={contactErrs.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            </Card>
          </View>

          {req.gstAllowed ? (
            <View {...mark('gst')}>
              <Card style={{ paddingVertical: 8 }}>
                <Pressable onPress={() => setGst((g) => ({ ...g, on: !g.on }))} accessibilityRole="checkbox" accessibilityState={{ checked: gst.on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
                  <Ionicons name={gst.on ? 'checkbox' : 'square-outline'} size={22} color={gst.on ? c.text : c.textTertiary} />
                  <Text style={{ flex: 1, fontSize: 14.5, fontFamily: fonts.semibold, color: c.text }}>Add GST details for a business stay</Text>
                </Pressable>
                {gst.on ? (
                  <View style={{ gap: 14, paddingBottom: 10, paddingTop: 6 }}>
                    <Field label="GSTIN" value={gst.number} onChangeText={(v) => { setGst((g) => ({ ...g, number: v.toUpperCase() })); setGstErrs((e) => ({ ...e, number: undefined })); }} error={gstErrs.number} autoCapitalize="characters" autoCorrect={false} maxLength={15} placeholder="29ABCDE1234F1Z5" />
                    <Field label="Company name" value={gst.companyName} onChangeText={(v) => { setGst((g) => ({ ...g, companyName: v })); setGstErrs((e) => ({ ...e, companyName: undefined })); }} error={gstErrs.companyName} />
                  </View>
                ) : null}
              </Card>
            </View>
          ) : null}

          {quote.rateConditions?.length ? (
            <Card style={{ paddingVertical: 6 }}><Fold title="Hotel rules and policies"><Bullets lines={quote.rateConditions} limit={8} /></Fold></Card>
          ) : null}

          <Card style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: fonts.extrabold, color: c.text }}>Total</Text>
              <Text style={{ fontSize: 12.5, color: c.muted, marginTop: 2 }}>{nightsLabel(nights)}{rooms.length > 1 ? ` · ${rooms.length} rooms` : ''}, incl. hotel taxes and fees</Text>
            </View>
            <Text style={{ fontSize: 22, fontFamily: fonts.extrabold, letterSpacing: -0.5, color: c.text }}>{inr(total)}</Text>
          </Card>

          <View {...mark('terms')} style={{ gap: 8 }}>
            <LegalAcceptanceBlock vertical="hotel" value={accepted} onChange={(v) => { setAccepted(v); if (isAcceptanceComplete(v, 'hotel')) setTermsNote(null); }} />
            {termsNote ? <Text style={{ fontSize: 13, color: c.bad }} accessibilityLiveRegion="polite">{termsNote}</Text> : null}
          </View>
          <Text style={{ fontSize: 12.5, lineHeight: 18, color: c.muted }}>We confirm your room with the hotel right after you pay. If the hotel can&apos;t confirm it, we refund everything.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
      {timedOut ? (
        <CheckoutBar amount={null} line="The price hold ran out" hint="What you typed stays here" title="Check price" icon="refresh" onPress={() => setReload((n) => n + 1)} barBg={c.card} />
      ) : (
        <CheckoutBar amount={inr(total)} line="Total, incl. taxes" title={phase === 'verifying' ? 'Confirming…' : 'Pay'} icon="lock-closed" onPress={pay} loading={busy} barBg={c.card} />
      )}
    </View>
  );
}

function GuestForm({ g, req, errors, askPan, checkOut, onChange }: { g: HotelGuest; req: Requirements; errors: GuestErrors; askPan: boolean; checkOut: string; onChange: (f: GuestField, v: string) => void }) {
  const c = useHotelColors();
  const titles = g.type === 'child' ? CHILD_TITLES : ADULT_TITLES;
  return (
    <View style={{ gap: 11 }}>
      <Text style={[s.strong, { color: c.text }]}>{guestLabel(g)}</Text>
      <View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {titles.map((t) => <Chip key={t} label={TITLE_LABEL[t]} on={g.title === t} onPress={() => onChange('title', t)} />)}
        </View>
        {errors.title ? <Text style={{ fontSize: 12.5, color: c.bad, marginTop: 5 }}>{errors.title}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field wrap={{ flex: 1 }} label="First name" value={g.firstName} onChangeText={(v) => onChange('firstName', v)} error={errors.firstName} autoCapitalize="words" autoCorrect={false} maxLength={60} />
        <Field wrap={{ flex: 1 }} label="Last name" value={g.lastName} onChangeText={(v) => onChange('lastName', v)} error={errors.lastName} autoCapitalize="words" autoCorrect={false} maxLength={60} />
      </View>
      {askPan ? <Field label="PAN" hint="This hotel's rate needs it, by Indian tax rules." value={g.pan} onChangeText={(v) => onChange('pan', v.toUpperCase())} error={errors.pan} autoCapitalize="characters" autoCorrect={false} maxLength={10} placeholder="ABCDE1234F" /> : null}
      {req.passportMandatory ? (
        <>
          <Field label="Passport number" value={g.passportNo} onChangeText={(v) => onChange('passportNo', v.toUpperCase())} error={errors.passportNo} autoCapitalize="characters" autoCorrect={false} maxLength={12} />
          <DateField label="Passport issued on" value={g.passportIssueDate} onChange={(v) => onChange('passportIssueDate', v)} maximumDate={new Date()} />
          {errors.passportIssueDate ? <Text style={{ fontSize: 12.5, color: c.bad }}>{errors.passportIssueDate}</Text> : null}
          <DateField label="Passport expires on" value={g.passportExpiry} onChange={(v) => onChange('passportExpiry', v)} minimumDate={asDate(checkOut)} />
          {errors.passportExpiry ? <Text style={{ fontSize: 12.5, color: c.bad }}>{errors.passportExpiry}</Text> : null}
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  clock: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  small: { fontSize: 12.5 },
  strong: { fontSize: 15, fontFamily: fonts.bold },
});

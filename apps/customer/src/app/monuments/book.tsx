// /monuments/book?transactionId= — checkout for the monument tickets picked on
// /monuments/search (handed over in components/monuments/ticketSession).
// Mirrors the web's app/monuments/book/page.js:
//   1. pricing  select (+ poll on_select) → the seller's quote, then its forms
//   2. details  quote, seller visitor forms (if any), booking contact
//               → each form posted in turn (+ poll on_select after the last)
//               → init (+ poll on_init) → the final price
//   3. review   final price, visit, cancellation terms → Pay
// Pay asks GET /booking-availability first; while booking is closed it says
// so and never calls /pay or /confirm. Otherwise Razorpay (openCheckout, as
// every other checkout in the app), then /confirm (+ poll on_confirm) and on
// to the ticket. Amounts are only ever the seller's.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, TextInput, BackHandler,
  KeyboardAvoidingView, Platform, Keyboard,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useTheme, fonts } from '@prayana/shared-ui';
import { ondcAPI, openCheckout } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { ENV } from '../../config/env';
import { goBack } from '../../lib/goBack';
import { bookColors } from '../../lib/bookButton';
import {
  itemNames, money, dayLabel, slotNameOf, istDay, passName, priceOf, cancellationTermsText, notCancellable,
} from '../../lib/ondcCatalog';
import { getTicketSession, clearTicketSession, markTransactionUsed } from '../../components/monuments/ticketSession';
import { QuoteBreakdown } from '../../components/monuments/QuoteBreakdown';
import { CheckoutBar } from '../../components/booking/CheckoutBar';
import { SellerForms, contactKind, keepable, type SellerForm, type SellerFormsHandle, type Contact, type Remembered } from '../../components/monuments/SellerForms';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Step = 'pricing' | 'details' | 'review';
type Availability = { bookingEnabled: boolean; paymentMode?: string; reason?: string } | null;

// The same checks the server makes before init (checkBilling)
const CHECKS: Record<keyof Required<Contact>, (v: string) => boolean> = {
  name: (v) => v.length >= 2 && v.length <= 100,
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
  phone: (v) => /^\+?[\d\s-]{10,16}$/.test(v) && v.replace(/\D/g, '').length >= 10,
};
const CONTACT_FIELDS: Array<{ key: keyof Required<Contact>; label: string; placeholder: string }> = [
  { key: 'name', label: 'Full name', placeholder: 'As on your ID' },
  { key: 'email', label: 'Email', placeholder: 'you@example.com' },
  { key: 'phone', label: 'Mobile', placeholder: '10-digit mobile' },
];
const billingValid = (b: Contact) => CONTACT_FIELDS.every(({ key }) => CHECKS[key](String(b[key] || '').trim()));

// What this customer answered last time, per form (age, email, mobile…), so a
// repeat booking asks nothing, as on the web. On this phone and for this
// account only; never ID or passport numbers.
const savedKey = (uid?: string) => `prayana.monuments.visitor.${uid || 'guest'}`;
async function loadRemembered(uid?: string): Promise<Remembered> {
  try { return JSON.parse((await AsyncStorage.getItem(savedKey(uid))) || '{}') || {}; } catch { return {}; }
}
async function saveRemembered(uid: string | undefined, entries: Array<{ form: SellerForm; answers: Record<string, string> }>) {
  try {
    const all = await loadRemembered(uid);
    for (const { form, answers } of entries) {
      const keep: Record<string, string> = {};
      for (const f of form.fields) if (keepable(f) && answers[f.name]) keep[f.name] = answers[f.name];
      all[form.title] = keep;
    }
    await AsyncStorage.setItem(savedKey(uid), JSON.stringify(all));
  } catch { /* storage unavailable: just ask again next time */ }
}

const STEP_TITLES: Record<Step, string> = { pricing: 'Tickets', details: 'Your details', review: 'Review & pay' };

export default function MonumentCheckoutScreen() {
  const { themeColors, isDarkMode } = useTheme();

  // With the app drawn edge to edge, Android no longer moves the page up for
  // the keyboard, so a lower box (Mobile under the visitor form) sat under it.
  // The page pads itself above the keyboard; this scrolls the box being typed
  // in into view, as package checkout does.
  const pageRef = useRef<ScrollView>(null);
  const pageY = useRef(0);
  const revealFocused = useCallback(() => {
    const input: any = TextInput.State.currentlyFocusedInput?.();
    const page: any = pageRef.current;
    if (!input?.measureInWindow || !page?.measureInWindow) return;
    page.measureInWindow((_px: number, py: number, _pw: number, ph: number) => {
      input.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        const over = y + h - (py + ph - 16);
        if (over > 0) page.scrollTo({ y: pageY.current + over, animated: true });
      });
    });
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setTimeout(revealFocused, 120);
      setTimeout(revealFocused, 450);
    });
    return () => show.remove();
  }, [revealFocused]);
  const { user } = useAuth();
  const u = user as any;
  const bk = bookColors(isDarkMode);
  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const cardBg = isDarkMode ? themeColors.surface : '#FFFFFF';

  const params = useLocalSearchParams<{ transactionId?: string }>();
  const transactionId = String(params.transactionId || '');
  const session = useMemo(() => getTicketSession(transactionId), [transactionId]);
  const group = session?.group || null;
  const names = useMemo(() => itemNames(group), [group]);

  const [step, setStep] = useState<Step>('pricing');
  const [busy, setBusy] = useState<string | null>(null); // what we're waiting on, in words
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<any>(null);
  const [order, setOrder] = useState<any>(null);
  const [selection, setSelection] = useState<any>(null);
  const [forms, setForms] = useState<SellerForm[]>([]);
  const [formsDone, setFormsDone] = useState<string[]>([]);
  const [formsError, setFormsError] = useState<string | null>(null);
  const [finalTxn, setFinalTxn] = useState<any>(null);
  const [availability, setAvailability] = useState<Availability>(null);
  // The availability check itself failed: Pay stays tappable and checks again
  const [availFailed, setAvailFailed] = useState(false);
  const [paying, setPaying] = useState(false);
  const formsRef = useRef<SellerFormsHandle>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const [contact, setContact] = useState<Contact>(() => ({
    name: u?.displayName || '',
    email: u?.email || '',
    phone: u?.phoneNumber || '',
  }));
  // Shown only for what neither the account nor a visitor form gives (often
  // nothing, or just the name); "Change" opens all three.
  const [editContact, setEditContact] = useState(false);
  const [remembered, setRemembered] = useState<Remembered | null>(null);
  useEffect(() => { loadRemembered(u?.uid).then((r) => { if (alive.current) setRemembered(r); }); }, [u?.uid]);
  const [contactError, setContactError] = useState<string | null>(null);
  const [focusedContact, setFocusedContact] = useState<string | null>(null);

  // ---- 1. select ------------------------------------------------------------
  const loadForms = useCallback(async () => {
    try {
      const res: any = await ondcAPI.getForms(transactionId);
      if (!alive.current) return;
      setForms(Array.isArray(res?.forms) ? res.forms : []);
      setFormsDone([]);
      setFormsError(null);
    } catch (e: any) {
      if (!alive.current) return;
      // Not "no forms": without the seller's details the booking would fail later
      setForms([]);
      setFormsError(e?.message || "The seller's visitor form couldn't be opened.");
    }
  }, [transactionId]);

  const priceTickets = useCallback(async () => {
    if (!session || !group) return;
    setStep('pricing');
    setError(null);
    setBusy('Checking with the seller…');
    try {
      // A search made before signing in moves to the account first (select is account-only)
      await ondcAPI.claim(transactionId).catch(() => false);
      markTransactionUsed(transactionId);
      await ondcAPI.selectTicket({
        transactionId,
        providerId: group.provider.id,
        bppId: group.provider.bpp_id,
        items: session.choice.items,
        visitDate: session.choice.visitDate,
        ...(session.choice.fulfillmentId ? { fulfillmentId: session.choice.fulfillmentId } : {}),
        monumentName: session.monumentName,
      });
      const { txn, error: err } = await ondcAPI.waitFor(transactionId, 'on_select');
      if (!alive.current) return;
      if (err || !txn) throw new Error(err || 'The seller could not price these tickets.');
      setQuote(txn.quote);
      setOrder(txn.order);
      setSelection(txn.selection);
      await loadForms();
      if (!alive.current) return;
      setStep('details');
    } catch (e: any) {
      if (alive.current) setError(e?.message || 'The seller could not price these tickets. Please try again.');
    } finally {
      if (alive.current) setBusy(null);
    }
  }, [session, group, transactionId, loadForms]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !session) return;
    started.current = true;
    priceTickets();
  }, [session, priceTickets]);

  // Whether booking is open, for the Pay button's label (checked again on Pay)
  useEffect(() => {
    if (step !== 'review' || availability) return;
    (ondcAPI.bookingAvailability() as Promise<any>)
      .then((res) => { if (alive.current) { setAvailability(res || { bookingEnabled: false }); setAvailFailed(false); } })
      .catch(() => { if (alive.current) setAvailFailed(true); });
  }, [step, availability]);

  // ---- 2. forms + contact → init -------------------------------------------
  const pendingForms = forms.filter((f) => !formsDone.includes(f.key));
  const formsGive = (key: keyof Contact) => pendingForms.some((form) => form.fields.some((f) => contactKind(f) === key));
  const missingContact = CONTACT_FIELDS.filter(({ key }) => !CHECKS[key](String(contact[key] || '').trim()) && !formsGive(key));
  const askContact = editContact || missingContact.length > 0;
  const shownContact = editContact ? CONTACT_FIELDS : missingContact;

  const toReview = useCallback(async () => {
    setError(null);
    setContactError(null);
    if (formsError) { setError(formsError); return; }

    let entries: Array<{ form: SellerForm; answers: Record<string, string> }> = [];
    let given: Contact = {};
    if (pendingForms.length && formsRef.current) {
      const got = formsRef.current.collect();
      if (!got.ok) { setError(got.error); return; }
      entries = got.entries.filter((e) => !formsDone.includes(e.form.key));
      given = got.contact;
    }
    // Blank contact fields fall back to what the first visitor gave
    const billing = {
      name: String(contact.name || given.name || '').trim(),
      email: String(contact.email || given.email || '').trim(),
      phone: String(contact.phone || given.phone || '').trim(),
    };
    if (!billingValid(billing)) {
      const bad = CONTACT_FIELDS.find(({ key }) => !CHECKS[key](billing[key]));
      setContact(billing);
      setEditContact(true);
      setContactError(`Please check the booking contact's ${bad?.label.toLowerCase()}.`);
      return;
    }

    if (entries.length) saveRemembered(u?.uid, entries);
    try {
      for (let i = 0; i < entries.length; i++) {
        const { form, answers } = entries[i];
        setBusy(entries.length > 1 ? `Sending visitor details (${i + 1} of ${entries.length})…` : 'Sending visitor details…');
        const res: any = await ondcAPI.submitForm(transactionId, { key: form.key, values: answers });
        if (!alive.current) return;
        setFormsDone((d) => [...new Set([...d, form.key])]);
        if (!(res?.remaining > 0)) {
          // The last form: the server sent select again; the seller prices it again
          setBusy('Getting the updated price…');
          const { txn, error: err } = await ondcAPI.waitFor(transactionId, 'on_select');
          if (!alive.current) return;
          if (err || !txn) throw new Error(err || 'The seller did not accept these details.');
          setQuote(txn.quote);
          setOrder(txn.order);
        }
      }
      setBusy('Getting the final price…');
      await ondcAPI.initOrder({ transactionId, billing });
      const { txn, error: err } = await ondcAPI.waitFor(transactionId, 'on_init');
      if (!alive.current) return;
      if (err || !txn) throw new Error(err || 'Could not get the final price. Please try again.');
      setFinalTxn(txn);
      setContact(billing);
      setStep('review');
    } catch (e: any) {
      if (!alive.current) return;
      if (e?.code === 'FORMS_PENDING' || e?.data?.code === 'FORMS_PENDING') {
        await loadForms();
        setError('The seller needs a few more visitor details.');
      } else {
        setError(e?.message || 'Something went wrong. Please try again.');
      }
    } finally {
      if (alive.current) setBusy(null);
    }
  }, [formsError, pendingForms.length, formsDone, contact, transactionId, loadForms, u?.uid]);

  // ---- 3. pay ---------------------------------------------------------------
  const finalQuote = finalTxn?.order?.quote || quote;
  const finalOrder = finalTxn?.order || order;
  // The seller's final amount (rupees) from on_init
  const amount = finalTxn?.payment?.amount ?? finalQuote?.price?.value ?? null;

  const waitForTicket = useCallback(async (paid: boolean) => {
    setBusy('Getting your ticket from the seller…');
    const { txn, error: err } = await ondcAPI.waitFor(transactionId, 'on_confirm', { attempts: 30 });
    if (!alive.current) return;
    if (err || !txn) {
      setError(`${err || "The seller didn't issue your ticket."}${paid ? ' If you were charged, the full amount is refunded automatically.' : ''}`);
      return;
    }
    clearTicketSession();
    // The ticket page celebrates (confetti, "You're all set", share your story)
    router.replace(`/monuments/ticket/${encodeURIComponent(txn.ondcOrderId || transactionId)}?booked=1` as any);
  }, [transactionId]);

  const pay = useCallback(async () => {
    setError(null);
    setPaying(true);
    try {
      // Always ask first: booking may be closed (testers only) even with a price on screen
      let access: Availability;
      try {
        access = ((await ondcAPI.bookingAvailability()) as any) || { bookingEnabled: false };
      } catch {
        access = null;
      }
      if (!alive.current) return;
      if (!access) { setAvailFailed(true); setError("Couldn't check if booking is open. Please try again."); return; }
      setAvailFailed(false);
      setAvailability(access);
      if (!access.bookingEnabled) return; // the card explains; no /pay, no /confirm

      const realPayment = access.paymentMode === 'pilot' || access.paymentMode === 'live';
      if (!realPayment) {
        // Test mode: no money moves; the server confirms at the seller's quoted amount
        setBusy('Confirming your booking…');
        await ondcAPI.confirmOrder({ transactionId, payment: {} });
        await waitForTicket(false);
        return;
      }

      setBusy('Opening payment…');
      const res: any = await ondcAPI.pay({ transactionId });
      const data = res?.data;
      if (!data?.orderId) throw new Error(res?.message || "Couldn't start the payment. Please try again.");
      setBusy(null);
      const result = await openCheckout({
        keyId: data.keyId || ENV.razorpayKeyId,
        orderId: data.orderId,
        amountInPaise: data.amount,
        currency: data.currency || 'INR',
        description: `${session?.monumentName || 'Monument'} entry tickets`,
        prefill: { name: data.prefill?.name || contact.name, email: data.prefill?.email || contact.email, contact: data.prefill?.phone || contact.phone },
        notes: { transactionId },
      });
      if (!alive.current) return;
      // Backing out of the payment sheet is not an error
      if (result.status === 'cancelled') return;
      if (result.status === 'failed') {
        Toast.show({ type: 'error', text1: 'Payment failed', text2: result.reason });
        return;
      }
      setBusy('Payment received. Confirming with the seller…');
      try {
        await ondcAPI.confirmOrder({
          transactionId,
          payment: { razorpayOrderId: result.orderId, razorpayPaymentId: result.paymentId, razorpaySignature: result.signature },
        });
      } catch (e: any) {
        // CONFIRM_PENDING / SELLER_REFUSED carry their own refund wording
        const code = e?.code || e?.data?.code;
        const msg = e?.message || "The seller didn't take this booking.";
        setError(code === 'CONFIRM_PENDING' || code === 'SELLER_REFUSED' ? msg : `${msg} If you were charged, the full amount is refunded automatically.`);
        return;
      }
      await waitForTicket(true);
    } catch (e: any) {
      if (!alive.current) return;
      const code = e?.code || e?.data?.code;
      if (code === 'BOOKING_UNAVAILABLE') setAvailability({ bookingEnabled: false, reason: e?.message });
      else setError(e?.message || 'Something went wrong. Please try again.');
    } finally {
      if (alive.current) { setBusy(null); setPaying(false); }
    }
  }, [transactionId, session, contact, waitForTicket]);

  // ---- back -----------------------------------------------------------------
  const backOneStep = useCallback(() => {
    if (paying) return;
    if (step === 'review') { setStep('details'); setError(null); return; }
    goBack('/monuments');
  }, [step, paying]);
  const backRef = useRef(backOneStep);
  backRef.current = backOneStep;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (paying) return true; // stay put while the payment is going through
      if (step === 'review') { backRef.current(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [step, paying]);

  // ---- render ---------------------------------------------------------------
  if (!session || !group) {
    return (
      <SafeAreaView style={[s.screen, { backgroundColor: pageBg }]} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={[s.card, s.center, { backgroundColor: cardBg, margin: 16 }]}>
          <Ionicons name="time-outline" size={32} color={themeColors.textTertiary} />
          <Text style={[s.bigTitle, { color: themeColors.text }]}>This booking has timed out</Text>
          <Text style={[s.muted, { color: themeColors.textSecondary }]}>Pick your tickets again to see today’s prices.</Text>
          <Pressable onPress={() => goBack('/monuments')} style={[s.pillBtn, { backgroundColor: bk.bg }]} accessibilityRole="button">
            <Text style={[s.pillBtnText, { color: bk.fg }]}>Back to tickets</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const visitDay = selection?.visitDate ? istDay(selection.visitDate) : session.choice.visitDate;
  const slotLabel = slotNameOf(selection?.fulfillmentId || session.choice.fulfillmentId);
  const ticketLine = session.choice.items
    .map((it) => {
      const pass = group.passes.find((p) => p.id === it.id);
      return `${it.quantity} × ${pass ? passName(group, pass) : it.id}`;
    })
    .join(', ');
  // Who each seller form is for. The seller takes one set of details per
  // ticket type (the lead visitor's), not one per person, and none for a
  // ticket it asks nothing about (ASI's free child pass).
  const passOf = (id: string) => group.passes.find((p) => p.id === id);
  const personWord = (id: string, n: number) => {
    const pass = passOf(id);
    const kind = String(pass ? passName(group, pass) : '').split('·').pop()?.trim().toLowerCase() || 'visitor';
    if (n === 1) return kind;
    return kind === 'child' ? 'children' : /s$/.test(kind) ? kind : `${kind}s`;
  };
  const totalVisitors = session.choice.items.reduce((n, it) => n + it.quantity, 0);
  const orderForm = forms.some((f) => f.scope === 'order');
  const whoFor: Record<string, string> = {};
  for (const f of forms) {
    if (f.scope === 'order') {
      whoFor[f.key] = totalVisitors > 1 ? `Lead visitor · covers all ${totalVisitors} visitors` : 'Visitor details';
    } else if (f.itemId) {
      const n = session.choice.items.find((it) => it.id === f.itemId)?.quantity || 1;
      whoFor[f.key] = n > 1 ? `Lead visitor · covers ${n} ${personWord(f.itemId, n)}` : `For 1 ${personWord(f.itemId, 1)}`;
    }
  }
  const noDetails = orderForm || !forms.length ? [] : session.choice.items
    .filter((it) => it.quantity > 0 && !forms.some((f) => f.itemId === it.id))
    .map((it) => {
      const free = priceOf(passOf(it.id)) === 0;
      return `${it.quantity} ${personWord(it.id, it.quantity)}${free ? ' · free' : ''} · no details needed`;
    });
  const terms = cancellationTermsText(finalOrder);
  const noCancel = notCancellable(finalOrder) || (!terms && (group.passes[0]?.cancellation_terms || []).some((t: any) => t?.cancellation_eligible === false));
  const visitors = session.choice.items.reduce((n, it) => n + it.quantity, 0);
  const realPayment = availability?.paymentMode === 'pilot' || availability?.paymentMode === 'live';

  const summary = (
    <View style={[s.card, s.summary, { backgroundColor: cardBg }]}>
      <View style={[s.thumb, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
        {session.photo ? <Image source={{ uri: session.photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="business-outline" size={24} color={themeColors.textTertiary} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.sumName, { color: themeColors.text }]} numberOfLines={2}>{session.monumentName}</Text>
        <Text style={[s.sumLine, { color: themeColors.textSecondary }]} numberOfLines={1}>
          {[dayLabel(visitDay), slotLabel].filter(Boolean).join(' · ')}
        </Text>
        <Text style={[s.sumLine, { color: themeColors.textSecondary }]} numberOfLines={2}>{ticketLine}</Text>
      </View>
    </View>
  );

  const errorBox = error ? (
    <View style={[s.errorBox, { backgroundColor: isDarkMode ? 'rgba(220,38,38,0.12)' : '#FEF2F2', borderColor: isDarkMode ? 'rgba(248,113,113,0.35)' : '#FECACA' }]}>
      <Ionicons name="alert-circle" size={18} color="#DC2626" />
      <Text style={[s.errorText, { color: isDarkMode ? '#FCA5A5' : '#B91C1C' }]}>{error}</Text>
    </View>
  ) : null;

  const fromForms = (['email', 'phone'] as const).filter((k) => formsGive(k) && !CHECKS[k](String(contact[k] || '').trim()));
  const contactCard = (
    <View style={[s.card, { backgroundColor: cardBg }]}>
      {!askContact ? (
        <View style={s.rowBetween}>
          <Text style={[s.muted, { color: themeColors.textSecondary, textAlign: 'left', flex: 1, marginTop: 0 }]}>
            Tickets & updates go to{' '}
            <Text style={{ color: themeColors.text, fontFamily: fonts.semibold }}>
              {[contact.name, contact.phone, contact.email].filter((v) => String(v || '').trim()).join(' · ') || 'the visitor above'}
            </Text>
            {fromForms.length ? ` and the ${fromForms.map((k) => (k === 'phone' ? 'mobile' : k)).join(' and ')} above` : ''}
          </Text>
          <Pressable onPress={() => setEditContact(true)} hitSlop={8} accessibilityRole="button">
            <Text style={[s.link, { color: bk.ink }]}>Change</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text style={[s.cardTitle, { color: themeColors.text }]}>
            {!editContact && shownContact.length === 1 && shownContact[0].key === 'name' ? 'Your name' : 'Booking contact'}
          </Text>
          <Text style={[s.muted, { color: themeColors.textSecondary, textAlign: 'left' }]}>Where your tickets and updates go.</Text>
          {shownContact.map((f) => (
            <View key={f.key} style={{ marginTop: 12 }}>
              <Text style={[s.label, { color: themeColors.text }]}>{f.label}</Text>
              <TextInput
                value={contact[f.key] || ''}
                onChangeText={(t) => { setContact((c) => ({ ...c, [f.key]: t })); setContactError(null); }}
                placeholder={f.placeholder}
                placeholderTextColor={themeColors.textTertiary}
                onFocus={() => { setFocusedContact(f.key); setTimeout(revealFocused, 150); }}
                onBlur={() => setFocusedContact((k) => (k === f.key ? null : k))}
                style={[s.input, {
                  color: themeColors.text,
                  backgroundColor: isDarkMode ? '#232838' : '#FAFAF7',
                  borderColor: focusedContact === f.key ? bk.bg : isDarkMode ? '#3F4657' : themeColors.border,
                  borderWidth: focusedContact === f.key ? 1.5 : 1,
                }]}
                keyboardType={f.key === 'email' ? 'email-address' : f.key === 'phone' ? 'phone-pad' : 'default'}
                autoCapitalize={f.key === 'name' ? 'words' : 'none'}
                autoCorrect={false}
                maxLength={100}
                textContentType={f.key === 'name' ? 'name' : f.key === 'email' ? 'emailAddress' : 'telephoneNumber'}
              />
            </View>
          ))}
        </>
      )}
      {contactError ? <Text style={s.err}>{contactError}</Text> : null}
    </View>
  );

  let content: React.ReactNode;
  if (step === 'pricing') {
    content = busy || !error ? (
      <View style={[s.card, s.center, { backgroundColor: cardBg }]}>
        <ActivityIndicator color={themeColors.text} />
        <Text style={[s.bigTitle, { color: themeColors.text }]}>{busy || 'Checking with the seller…'}</Text>
        <Text style={[s.muted, { color: themeColors.textSecondary }]}>Confirming your tickets and price. This takes a few seconds.</Text>
      </View>
    ) : (
      <View style={[s.card, s.center, { backgroundColor: cardBg }]}>
        <Ionicons name="alert-circle-outline" size={32} color="#DC2626" />
        <Text style={[s.bigTitle, { color: themeColors.text }]}>The seller couldn’t price these tickets</Text>
        <Text style={[s.muted, { color: themeColors.textSecondary }]}>{error}</Text>
        <View style={s.btnRow}>
          {/* Back to the tickets, which search afresh: the seller won't price this search twice. */}
          <Pressable onPress={() => goBack('/monuments')} style={[s.pillBtn, { backgroundColor: bk.bg }]} accessibilityRole="button">
            <Text style={[s.pillBtnText, { color: bk.fg }]}>Try again</Text>
          </Pressable>
          <Pressable onPress={() => goBack('/monuments')} style={[s.pillBtn, s.pillOutline, { borderColor: themeColors.border }]} accessibilityRole="button">
            <Text style={[s.pillBtnText, { color: themeColors.text }]}>Change tickets</Text>
          </Pressable>
        </View>
      </View>
    );
  } else if (step === 'details') {
    content = (
      <>
        {errorBox}
        <QuoteBreakdown quote={quote} names={names} cardBg={cardBg} />
        {formsError ? (
          <View style={[s.card, { backgroundColor: cardBg }]}>
            <Text style={[s.cardTitle, { color: themeColors.text }]}>Visitor details</Text>
            <Text style={[s.muted, { color: themeColors.textSecondary, textAlign: 'left' }]}>{formsError}</Text>
            <Pressable onPress={loadForms} hitSlop={8} accessibilityRole="button" style={{ marginTop: 10 }}>
              <Text style={[s.link, { color: bk.ink }]}>Try again</Text>
            </Pressable>
          </View>
        ) : forms.length ? (
          formsDone.length === forms.length ? (
            <View style={[s.card, s.rowBetween, { backgroundColor: cardBg }]}>
              <Text style={[s.cardTitle, { color: themeColors.text, marginBottom: 0 }]}>Visitor details</Text>
              <View style={s.doneTag}><Ionicons name="checkmark-circle" size={16} color="#16A34A" /><Text style={s.doneText}>Sent to the seller</Text></View>
            </View>
          ) : (
            remembered ? (
              <SellerForms ref={formsRef} onFieldFocus={() => setTimeout(revealFocused, 150)} forms={pendingForms} nationality={session.nationality} user={u} cardBg={cardBg} remembered={remembered} whoFor={whoFor} noDetails={noDetails} />
            ) : null
          )
        ) : null}
        {contactCard}
      </>
    );
  } else {
    content = (
      <>
        {errorBox}
        <QuoteBreakdown quote={finalQuote} names={names} cardBg={cardBg} title="Final price" />
        <View style={[s.card, { backgroundColor: cardBg }]}>
          <Text style={[s.cardTitle, { color: themeColors.text }]}>Your visit</Text>
          <InfoRow icon="calendar-outline" text={[dayLabel(visitDay), slotLabel ? `${slotLabel} entry` : null].filter(Boolean).join(' · ')} />
          <InfoRow icon="people-outline" text={ticketLine} />
          <InfoRow icon="person-outline" text={[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')} />
          <InfoRow
            icon={noCancel ? 'close-circle-outline' : 'refresh-outline'}
            text={terms || (noCancel ? "These tickets can't be cancelled once booked." : 'Cancellation follows the seller’s terms.')}
          />
        </View>
        {availability && !availability.bookingEnabled ? (
          <View style={[s.card, s.notice, { backgroundColor: isDarkMode ? 'rgba(234,179,8,0.10)' : '#FFFBEB' }]}>
            <Ionicons name="time-outline" size={20} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={[s.noticeTitle, { color: isDarkMode ? '#FDE68A' : '#92400E' }]}>Online booking opens soon</Text>
              <Text style={[s.noticeText, { color: isDarkMode ? '#FCD34D' : '#B45309' }]}>
                {availability.reason || 'Monument tickets are open to testers only for now. Nothing has been charged.'}
              </Text>
            </View>
          </View>
        ) : availability && !realPayment ? (
          <Text style={[s.foot, { color: themeColors.textTertiary }]}>Test mode: no payment is taken.</Text>
        ) : null}
      </>
    );
  }

  const barLine = `${visitors} visitor${visitors === 1 ? '' : 's'} · ${dayLabel(visitDay)}`;
  const bar =
    step === 'details' ? (
      <CheckoutBar
        amount={quote?.price ? money(quote.price.value) : null}
        line={barLine}
        hint="seller's price"
        title="Continue"
        onPress={toReview}
        loading={!!busy}
        disabled={!!formsError}
        barBg={cardBg}
      />
    ) : step === 'review' ? (
      <CheckoutBar
        amount={amount != null ? money(amount) : null}
        line={busy || barLine}
        hint={busy ? null : 'final price, incl. fees'}
        title={availability && !availability.bookingEnabled ? 'Opens soon' : availability && !realPayment ? 'Confirm' : `Pay ${amount != null ? money(amount) : ''}`.trim()}
        icon={availability && !availability.bookingEnabled ? null : 'lock-closed'}
        onPress={pay}
        loading={paying}
        disabled={availability ? !availability.bookingEnabled : !availFailed}
        barBg={cardBg}
      />
    ) : null;

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: pageBg }]} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[s.header, { borderBottomColor: themeColors.border }]}>
        <Pressable onPress={backOneStep} style={s.headerBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} disabled={paying}>
          <Ionicons name="arrow-back" size={22} color={themeColors.text} />
        </Pressable>
        <Text style={[s.headerTitle, { color: themeColors.text }]} numberOfLines={1}>{STEP_TITLES[step]}</Text>
        <Text style={[s.headerStep, { color: themeColors.textTertiary }]}>{step === 'review' ? '2 of 2' : '1 of 2'}</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}>
        <ScrollView
          ref={pageRef}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
          onScroll={(e) => { pageY.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={32}
        >
          {summary}
          {content}
        </ScrollView>
        {bar}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function InfoRow({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { themeColors } = useTheme();
  if (!text) return null;
  return (
    <View style={s.infoRow}>
      <Ionicons name={icon} size={17} color={themeColors.textSecondary} style={{ marginTop: 1 }} />
      <Text style={[s.infoText, { color: themeColors.text }]}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  headerBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: fonts.extrabold, marginLeft: 4 },
  headerStep: { fontSize: 13, fontFamily: fonts.semibold, marginRight: 8 },
  body: { padding: 16, paddingBottom: 40 },

  card: { borderRadius: 20, padding: 18, marginTop: 14 },
  center: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 0, padding: 14 },
  thumb: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  sumName: { fontSize: 16, fontFamily: fonts.extrabold },
  sumLine: { fontSize: 13, marginTop: 2 },

  cardTitle: { fontSize: 16, fontFamily: fonts.extrabold, marginBottom: 4 },
  bigTitle: { fontSize: 16, fontFamily: fonts.bold, textAlign: 'center', marginTop: 6 },
  muted: { fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { fontSize: 14, fontFamily: fonts.bold },
  contactLine: { fontSize: 14.5, fontFamily: fonts.semibold, marginTop: 10 },
  label: { fontSize: 13, fontFamily: fonts.semibold, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  err: { color: '#DC2626', fontSize: 12.5, marginTop: 8 },

  pillBtn: { marginTop: 10, height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pillOutline: { borderWidth: 1 },
  pillBtnText: { fontSize: 14.5, fontFamily: fonts.bold },
  btnRow: { flexDirection: 'row', gap: 10 },

  errorBox: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 14 },
  errorText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  doneTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  doneText: { color: '#16A34A', fontSize: 13, fontFamily: fonts.semibold },

  infoRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  infoText: { flex: 1, fontSize: 14, lineHeight: 20 },
  notice: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  noticeTitle: { fontSize: 15, fontFamily: fonts.bold },
  noticeText: { fontSize: 13, marginTop: 3, lineHeight: 18 },
  foot: { fontSize: 12.5, textAlign: 'center', marginTop: 14 },
});

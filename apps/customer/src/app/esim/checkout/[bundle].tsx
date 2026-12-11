import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Button,
  TextInput,
  colors,
  spacing,
  fontSize,
  fontWeight,
  useTheme,
} from '@prayana/shared-ui';
import {
  esimAPI,
  openCheckout,
  toPaise,
  makeAPICall,
} from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { ENV } from '../../../config/env';
import { EsimBundle, capabilityFor, coverageLabel, dataLabelFor, speedLabelFor } from '../../../lib/esim';
import { countryImage } from '../../../lib/countryAssets';
import { isBundleEligible, BUNDLE_PLANNER_CREDITS } from '../../../components/esim/EsimBundleBonus';
import { DateField } from '../../../components/common/DateField';
import { EsimCouponBox, type AppliedCoupon } from '../../../components/esim/EsimCouponBox';
import { phoneChange } from '../../../lib/phoneInput';
import { goBack } from '../../../lib/goBack';
import { ESIM_RED, PassTear, inr } from '../../../components/esim/EsimPass';
import { CountryFlag } from '../../../components/esim/CountryFlag';
import { bookColors } from '../../../lib/bookButton';

// Date bounds, mirroring the web checkout's <input type="date"> limits.
const TODAY = new Date();
const MIN_DOB = new Date(1920, 0, 1);
// At least a year old — the web uses the same guard.
const MAX_DOB = new Date(TODAY.getFullYear() - 1, TODAY.getMonth(), TODAY.getDate());

/**
 * Phone in the form the provider expects: E.164-ish with a country code.
 * A bare 10-digit Indian number becomes +91XXXXXXXXXX; an already-prefixed
 * number is left alone. Matrix rejects a number with no country code.
 */
function normalisePhone(raw: string): string {
  const t = raw.trim();
  if (t.startsWith('+')) return t;
  const digits = t.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return digits ? `+${digits}` : '';
}

function parseISODate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

// One page (was Review -> Contact -> [Travel] -> Payment, up to four screens).
// Standard plans need nothing beyond the signed-in account, so the traveller
// shows as one row. Matrix plans (requiresKYC) also need DOB, travel dates,
// passport number and a billing address BEFORE the order is created — the
// server rejects the order without them — so those fields appear inline.
// Passport PHOTOS are uploaded after payment on the order screen: the server
// only accepts them once the eSIM has been issued.

// The REAL bundle shape (GET /esim/bundles/:name, and data.bundles[] in the
// catalogue). The previous type here described the old mock data — `bundleName`,
// `displayName`, `data`, `validity` and `requiresKyc` do not exist on the wire,
// so every one of them rendered blank.
type Bundle = EsimBundle;

/** The plan price less a previewed promo discount. The server's own figure
 * (the Razorpay order amount) is what is actually charged. */
const payable = (price: number | undefined, c: AppliedCoupon | null) =>
  Math.max(0, Math.round((price || 0) - (c?.discount || 0)));

export default function ESimCheckoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    bundle: string;
    country?: string;
    provider?: string;
    bundleId?: string;
  }>();
  const bundleName = params.bundle;
  const originCountry = (params.country || '').toUpperCase();
  const { user } = useAuth();
  const { themeColors, isDarkMode } = useTheme();

  // The traveller row starts collapsed when the account already gives us a
  // usable name and email; Edit (or a validation error) opens it.
  const [editContact, setEditContact] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // The footer is pinned to the screen bottom, so with the keyboard up it would
  // sit over the keys. Hide it while typing — Continue is reachable again as
  // soon as the keyboard is dismissed, and the field stays visible meanwhile.
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardUp(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardUp(false),
    );
    return () => { show.remove(); hide.remove(); };
  }, []);

  // Contact / personal details
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [travelStart, setTravelStart] = useState('');
  const [travelEnd, setTravelEnd] = useState('');

  // Address (Matrix-required)
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [country, setCountry] = useState('India');

  // Identity / KYC
  const [passportNo, setPassportNo] = useState('');

  // Order id once created
  const [orderId, setOrderId] = useState<string | null>(null);
  // A promo code previewed on the payment step. The order carries the code and
  // the server prices it; an order made before the code changed is dropped so
  // the next Pay creates one at the new price.
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const changeCoupon = (c: AppliedCoupon | null) => {
    setCoupon(c);
    setOrderId(null);
  };

  const requiresMatrixKyc = useMemo(() => {
    if (!bundle) return false;
    return (bundle.provider || '').toLowerCase() === 'matrix' || bundle.requiresKYC === true;
  }, [bundle]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!bundleName) return;
      setLoading(true);

      // Pass the country the customer clicked through from, so a regional plan
      // is priced (and discounted) exactly as the card showed it.
      let found: Bundle | null = null;
      // A name with "/" can't go through /esim/bundles/:name (see below), so
      // don't send a request that is bound to fail and log an error.
      if (!bundleName.includes('/')) {
        try {
          const res: any = await esimAPI.getBundleDetails(bundleName, originCountry || undefined);
          found = res?.data || res?.bundle || null;
        } catch {
          // Fall through to the catalogue lookup below.
        }
      }

      // Most bundle names contain a literal "/" ("... - 10 Days / Data Only"),
      // which breaks the /esim/bundles/:name path even percent-encoded — 22 of
      // Japan's 32 plans are named that way. The web hits the same wall and
      // falls back to the catalogue, so do the same rather than dead-end the
      // customer on a plan they just tapped Buy on.
      if (!found) {
        try {
          const cat: any = await esimAPI.getCatalogue(
            originCountry ? { country: originCountry } : {},
          );
          const list: Bundle[] = cat?.data?.bundles ?? [];
          // Match on the provider id first — the same regional plan NAME is sold
          // under many countries, so name alone picks an arbitrary one (it
          // showed "Albania" for a plan bought from the Japan page).
          found =
            list.find((b) => b.providerBundleId && b.providerBundleId === params.bundleId) ??
            list.find(
              (b) =>
                b.name === bundleName &&
                (!originCountry || (b.country ?? '').toUpperCase() === originCountry),
            ) ??
            list.find((b) => b.name === bundleName) ??
            null;
        } catch {
          // Both routes failed — report it below.
        }
      }

      if (!mounted) return;

      if (found) {
        setBundle(found);
      } else {
        Toast.show({
          type: 'error',
          text1: 'Could not load plan',
          text2: 'Please go back and pick the plan again.',
        });
      }
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [bundleName, originCountry, params.bundleId]);

  // Pre-fill from auth profile
  useEffect(() => {
    if (!user) return;
    const parts = (user.displayName || '').split(' ');
    if (!firstName && parts[0]) setFirstName(parts[0]);
    if (!lastName && parts.length > 1) setLastName(parts.slice(1).join(' '));
    if (!email && user.email) setEmail(user.email);
    if (!phone && user.phoneNumber) setPhone(user.phoneNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Phone sign-ins carry no email: reuse the one from the last eSIM order.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    esimAPI.getMyOrders().then((res: any) => {
      const data = res?.data;
      const list: any[] = Array.isArray(data) ? data : (data?.orders ?? []);
      const last = list.find((o) => o?.customerEmail && o?.bookedVia?.channel !== 'reseller');
      if (!cancelled && last) setEmail((v) => v || last.customerEmail);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  // Pre-fill what the Identity Vault already holds, so a user who has saved
  // their passport is not asked for the same details twice. The vault returns
  // the number MASKED (numberLast4 only) by design, so the number itself still
  // has to be typed — but the name on it, its expiry and the saved address do
  // not. `vaultHint` tells the user what we already have.
  const [vaultHint, setVaultHint] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const res: any = await makeAPICall('/users/me/identity', { timeout: 10000 });
        const d = res?.data || {};
        if (cancelled) return;

        const pp = d.passport;
        if (pp) {
          const onDoc = (pp.fullName || '').trim();
          if (onDoc) {
            const bits = onDoc.split(' ');
            setFirstName((v) => v || bits[0] || '');
            setLastName((v) => v || bits.slice(1).join(' '));
          }
          if (pp.numberLast4) setVaultHint(`Passport ending ${pp.numberLast4} is saved — enter the full number to confirm.`);
        }

        const addr = d.address || d.personalInfo?.address;
        if (addr) {
          setAddressLine1((v) => v || addr.line1 || addr.addressLine1 || '');
          setCity((v) => v || addr.city || '');
          setState((v) => v || addr.state || '');
          setPincode((v) => v || addr.pincode || addr.postalCode || '');
        }
        const savedEmail = d.email || d.personalInfo?.email;
        if (savedEmail) setEmail((v) => v || String(savedEmail));
        const birth = d.dateOfBirth || d.personalInfo?.dateOfBirth;
        if (birth) setDob((v) => v || String(birth).slice(0, 10));
      } catch {
        // Vault unreachable or empty — the form simply stays blank.
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const contactOk = () =>
    !!firstName.trim() && !!lastName.trim() && /^\S+@\S+\.\S+$/.test(email.trim());

  const validateContact = () => {
    if (!firstName.trim() || !lastName.trim()) {
      setEditContact(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      Toast.show({ type: 'error', text1: 'Add your name', text2: 'As it is on your passport.' });
      return false;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEditContact(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      Toast.show({ type: 'error', text1: 'Add a valid email', text2: 'We send your QR code there too.' });
      return false;
    }
    // Only Matrix forwards a mobile number to the provider; standard plans do
    // not need one. A number that IS typed must still look like one.
    const digits = phone.replace(/\D/g, '').length;
    if ((requiresMatrixKyc && digits < 10) || (digits > 0 && digits < 10)) {
      setEditContact(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      Toast.show({ type: 'error', text1: 'Add a valid phone number' });
      return false;
    }
    return true;
  };

  const validateKyc = () => {
    if (!requiresMatrixKyc) return true;

    // Matrix requires a DOB and the travel window. These used to be optional
    // free-text fields, so an order could be submitted with them blank and be
    // rejected by the provider AFTER the customer had committed — catch it here,
    // where it is still a form error and not a failed purchase.
    if (!dob) {
      Toast.show({
        type: 'error',
        text1: 'Date of birth required',
        text2: 'Matrix needs it to activate the eSIM.',
      });
      return false;
    }
    if (!travelStart || !travelEnd) {
      Toast.show({
        type: 'error',
        text1: 'Travel dates required',
        text2: 'Pick when you leave and when you return.',
      });
      return false;
    }
    if (!passportNo.trim() || passportNo.trim().length < 6) {
      Toast.show({
        type: 'error',
        text1: 'Passport number required',
        text2: 'Matrix eSIM activation requires a valid passport number.',
      });
      return false;
    }
    if (!addressLine1.trim() || !city.trim() || !pincode.trim()) {
      Toast.show({ type: 'error', text1: 'Complete address required' });
      return false;
    }
    return true;
  };

  const handleBack = () => goBack();

  const handlePay = async () => {
    if (!bundle) return;

    // An eSIM order needs a real, signed-in account. The auth token provider
    // returns null for a logged-out OR guest session (uid === 'guest-user'), so
    // without this guard createOrder is sent with no Authorization header and
    // the server rejects it — the order "silently" never gets created. Catch it
    // here and say why, instead of surfacing a generic "Could not create order".
    if (!user || (user as any).uid === 'guest-user') {
      Toast.show({
        type: 'error',
        text1: 'Please sign in to buy an eSIM',
        text2: 'Create a free account or log in, then try again.',
      });
      router.push('/(auth)/login');
      return;
    }

    if (!validateContact() || !validateKyc()) return;
    Haptics.selectionAsync();
    setSubmitting(true);

    try {
      // Step 1: Create order on the server
      let currentOrderId = orderId;
      if (!currentOrderId) {
        const createRes = await esimAPI.createOrder({
          bundleName: bundle.name,
          // Send the provider's id and the provider too. A bundle NAME is not
          // unique — the same regional plan is sold under many countries — so
          // the id is what lets the server resolve exactly the plan that was
          // tapped.
          providerBundleId: bundle.providerBundleId || undefined,
          provider: bundle.provider || undefined,
          // The country the customer shopped from, so a regional plan keeps the
          // country-scoped price they were shown. Distinct from `country` below,
          // which is the billing address country.
          coverageCountry: originCountry || bundle.country || undefined,

          customerFirstName: firstName.trim(),
          customerLastName: lastName.trim(),
          customerName: `${firstName.trim()} ${lastName.trim()}`,
          customerEmail: email.trim(),
          // Send the phone WITH its country code, as the web does
          // (`${countryCode}${phone}`). Matrix rejects a bare local number.
          customerPhone: normalisePhone(phone),
          customerDOB: dob || undefined,
          travelStartDate: travelStart || undefined,
          travelEndDate: travelEnd || undefined,
          customerPassportNo: passportNo.trim() || undefined,
          addressLine1: addressLine1.trim() || undefined,
          city: city.trim() || undefined,
          state: state.trim() || undefined,
          pincode: pincode.trim() || undefined,
          country,
          // Price the customer saw — the server re-quotes against it and rejects
          // on divergence, so it can never be over/under-charged. The web sends
          // this; mobile omitted it.
          quotedPrice: bundle.sellingPrice,
          couponCode: coupon?.code || undefined,
        });
        // The server returns the new order id as `data.orderId` (not `_id`).
        // Reading `_id` here made createOrder look failed on EVERY plan — the
        // order was created (HTTP 201) but checkout aborted before payment.
        // Keep `_id` as a fallback in case any path returns it that way.
        const newOrderId = createRes?.data?.orderId ?? createRes?.data?._id;
        if (!createRes?.success || !newOrderId) {
          // Log the full response so the exact server reason is visible in dev,
          // not just the toast — several Matrix rejections carry a specific
          // message ("...require a complete billing address", price drift, etc.).
          console.warn('[eSIM] createOrder failed:', JSON.stringify(createRes));
          Toast.show({
            type: 'error',
            text1: 'Could not create order',
            text2: createRes?.message || 'Please try again.',
          });
          setSubmitting(false);
          return;
        }
        currentOrderId = newOrderId;
        setOrderId(currentOrderId);
      }

      // Step 2: Server creates Razorpay order
      const orderRes = await esimAPI.createPaymentOrder(currentOrderId!);
      if (!orderRes?.success || !orderRes?.data?.orderId) {
        Toast.show({
          type: 'error',
          text1: 'Payment unavailable',
          text2: orderRes?.message || 'Please try again.',
        });
        setSubmitting(false);
        return;
      }
      const { orderId: rzpOrderId, amount, currency, keyId } = orderRes.data;

      // Step 3: Open Razorpay checkout sheet
      const result = await openCheckout({
        keyId: keyId || ENV.razorpayKeyId,
        orderId: rzpOrderId,
        amountInPaise: amount || toPaise(payable(bundle.sellingPrice, coupon)),
        currency: currency || bundle.sellingCurrency || 'INR',
        description: bundle.name,
        prefill: { email: email.trim(), contact: phone.trim(), name: `${firstName} ${lastName}`.trim() },
        notes: { orderId: currentOrderId!, bundleName: bundle.name },
      });

      // Backing out of the payment sheet is not an error — return quietly.
      if (result.status === 'cancelled') {
        setSubmitting(false);
        return;
      }
      if (result.status === 'failed') {
        Toast.show({
          type: 'error',
          text1: 'Payment failed',
          text2: result.reason || 'Please try again.',
        });
        setSubmitting(false);
        return;
      }

      // Step 4: Server-side verify + provider fulfilment (issues the eSIM)
      const verifyRes = await esimAPI.verifyPayment(currentOrderId!, {
        razorpayOrderId: result.orderId,
        razorpayPaymentId: result.paymentId,
        razorpaySignature: result.signature,
      });

      if (verifyRes?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // Straight to the order: it shows "creating your eSIM", then the
        // install button, on one screen.
        router.replace({ pathname: '/esim/order/[orderId]', params: { orderId: currentOrderId!, paid: '1' } });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Verification failed',
          text2:
            verifyRes?.message ||
            'Payment captured but eSIM provisioning failed. Our team will reconcile within 24h.',
        });
      }
    } catch (err: any) {
      // The server re-checks the promo when the order is made; if it no longer
      // applies (used up, expired), drop it so the customer can pay full price.
      if (err?.code === 'COUPON_INVALID' || err?.data?.code === 'COUPON_INVALID') {
        changeCoupon(null);
        Toast.show({
          type: 'error',
          text1: "Promo code can't be used",
          text2: err?.data?.message || 'It has been removed. Please check the price and pay again.',
        });
        return;
      }
      Toast.show({
        type: 'error',
        text1: 'Something went wrong',
        text2: err?.message || 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Details changed after an order was made (e.g. payment cancelled, then the
  // name fixed): drop that order so the next Pay creates one with the new data.
  useEffect(() => {
    setOrderId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstName, lastName, email, phone, dob, travelStart, travelEnd, passportNo, addressLine1, city, state, pincode, country]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator color={ESIM_RED} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (!bundle) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text style={[styles.errorTitle, { color: themeColors.text }]}>Plan not found</Text>
          <Button title="Browse plans" onPress={() => router.replace('/esim')} variant="primary" size="md" />
        </View>
      </SafeAreaView>
    );
  }

  const total = payable(bundle.sellingPrice, coupon);
  const mrp = bundle.originalPrice && bundle.originalPrice > (bundle.sellingPrice ?? 0) ? bundle.originalPrice : 0;
  const saved = (mrp ? mrp - (bundle.sellingPrice ?? 0) : 0) + (coupon?.discount ?? 0);
  const vip = isBundleEligible(bundle);
  const iso = (originCountry || bundle.country || '').toUpperCase() || undefined;
  const img = countryImage(iso, 900);
  const showContactForm = editContact || !contactOk();
  const pageBg = isDarkMode ? themeColors.background : '#F5F6F8';
  const card = [styles.card, { backgroundColor: themeColors.surface, borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }];
  const fullName = `${firstName} ${lastName}`.trim();
  const step = (n: number, title: string, sub: string | null, icon: keyof typeof Ionicons.glyphMap, tint: { bg: string; ink: string }) => (
    <View style={styles.stepHead}>
      <View style={[styles.stepIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : tint.bg }]}>
        <Ionicons name={icon} size={18} color={isDarkMode ? '#fff' : tint.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.stepKicker, { color: isDarkMode ? themeColors.textSecondary : tint.ink }]}>STEP {n}</Text>
        <Text style={[styles.sectionTitle, { color: themeColors.text }]}>{title}</Text>
        {sub ? <Text style={[styles.muted, { color: themeColors.textSecondary }]}>{sub}</Text> : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: pageBg }]} edges={['top']}>
      <View style={[styles.topBar, { backgroundColor: pageBg }]}>
        <TouchableOpacity onPress={handleBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={[styles.round, { backgroundColor: themeColors.surface }]} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={themeColors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.topBarTitle, { color: themeColors.text }]}>Checkout</Text>
          <Text style={[styles.topBarSub, { color: themeColors.textSecondary }]}>One page · about a minute</Text>
        </View>
        <View style={styles.lockPill}>
          <Ionicons name="lock-closed" size={12} color="#047857" />
          <Text style={styles.lockText}>Secure</Text>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          // edgeToEdgeEnabled stops Android resizing the window for the
          // keyboard, so let the ScrollView keep the focused field on screen.
          automaticallyAdjustKeyboardInsets
        >
          {/* The plan, as a ticket: photo, then a perforated stub of facts. */}
          <View style={[card, styles.ticket]}>
            <View style={styles.hero}>
              <LinearGradient colors={[ESIM_RED, '#7F1D1D']} style={StyleSheet.absoluteFill} />
              {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} /> : null}
              <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
              <View style={styles.heroTop}>
                <View style={styles.glass}><Ionicons name="cellular" size={12} color="#fff" /><Text style={styles.glassText}>eSIM</Text></View>
                <TouchableOpacity onPress={handleBack} hitSlop={8} style={styles.glass} accessibilityRole="button" accessibilityLabel="Change plan">
                  <Ionicons name="swap-horizontal" size={13} color="#fff" />
                  <Text style={styles.glassText}>Change</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.heroBottom}>
                <View style={{ flex: 1 }}>
                  <View style={styles.heroName}>
                    {iso ? <View style={styles.heroFlag}><CountryFlag countryCode={iso} size={20} /></View> : null}
                    <Text style={styles.heroTitle} numberOfLines={1}>{coverageLabel(bundle)}</Text>
                  </View>
                  <Text style={styles.heroSub} numberOfLines={1}>{capabilityFor(bundle).label} · starts when you land</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  {mrp ? <Text style={styles.heroMrp}>{inr(mrp)}</Text> : null}
                  <Text style={styles.heroPrice}>{inr(bundle.sellingPrice || 0)}</Text>
                </View>
              </View>
            </View>
            <PassTear background={pageBg} />
            <View style={styles.facts}>
              {([
                { icon: 'cellular-outline', label: 'Data', value: dataLabelFor(bundle), tint: '#1D4ED8', bg: '#E5F1FF' },
                { icon: 'calendar-outline', label: 'Validity', value: `${bundle.durationDays} days`, tint: '#C2410C', bg: '#FFF0E5' },
                { icon: 'speedometer-outline', label: 'Network', value: speedLabelFor(bundle), tint: '#047857', bg: '#E6F7EF' },
              ] as const).map((f) => (
                <View key={f.label} style={styles.fact}>
                  <View style={[styles.factIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : f.bg }]}>
                    <Ionicons name={f.icon} size={16} color={isDarkMode ? '#fff' : f.tint} />
                  </View>
                  <Text style={[styles.factLabel, { color: themeColors.textSecondary }]}>{f.label}</Text>
                  <Text style={[styles.factValue, { color: themeColors.text }]} numberOfLines={1}>{f.value}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Step 1: who it's for */}
          <View style={[card, styles.section]}>
            {step(1, "Who's travelling?", showContactForm ? 'Name as on your passport' : null, 'person-outline', { bg: '#E5F1FF', ink: '#1D4ED8' })}
            {showContactForm ? (
              <View style={{ gap: spacing.sm }}>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <TextInput label="First name" value={firstName} onChangeText={setFirstName} placeholder="As on passport" />
                  </View>
                  <View style={{ width: spacing.md }} />
                  <View style={{ flex: 1 }}>
                    <TextInput label="Last name" value={lastName} onChangeText={setLastName} placeholder="Last name" />
                  </View>
                </View>
                <TextInput label="Email · we send the QR here too" value={email} onChangeText={setEmail}
                  placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
                <TextInput label={requiresMatrixKyc ? 'Phone' : 'Phone (optional)'} value={phone}
                  onChangeText={phoneChange(setPhone, { allowPlus: true })} placeholder="+91 98xxx xxxxx" keyboardType="phone-pad" />
                {contactOk() ? (
                  <TouchableOpacity onPress={() => setEditContact(false)} style={{ alignSelf: 'flex-end' }} hitSlop={8}>
                    <Text style={styles.link}>Done</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <View style={[styles.person, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.05)' : '#F6F8FB' }]}>
                <LinearGradient colors={['#60A5FA', '#2563EB']} style={styles.avatar}>
                  <Text style={styles.avatarText}>{((firstName[0] || '') + (lastName[0] || '')).toUpperCase()}</Text>
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowValue, { color: themeColors.text }]} numberOfLines={1}>{fullName}</Text>
                  <Text style={[styles.muted, { color: themeColors.textSecondary }]} numberOfLines={1}>QR goes to {email}</Text>
                </View>
                <TouchableOpacity onPress={() => setEditContact(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Edit traveller details">
                  <Text style={styles.link}>Edit</Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={[styles.hint, { backgroundColor: isDarkMode ? 'rgba(16,185,129,0.12)' : '#ECFDF5' }]}>
              <Ionicons name="phone-portrait-outline" size={16} color="#047857" />
              <Text style={[styles.hintText, { color: isDarkMode ? '#A7F3D0' : '#065F46' }]}>
                Works on eSIM phones: iPhone XS+, Pixel 3+, Galaxy S20+ and most new phones.
              </Text>
            </View>
          </View>

          {/* Step 2 (Matrix plans only): what the network needs before it can issue the eSIM */}
          {requiresMatrixKyc ? (
            <View style={[card, styles.section]}>
              {step(2, 'Trip & passport', "This country's network needs these by law. Passport photos come after paying.", 'airplane-outline', { bg: '#FFF0E5', ink: '#C2410C' })}
              {vaultHint ? (
                <View style={[styles.vaultHint, { borderColor: colors.primary[300], backgroundColor: colors.primary[50] }]}>
                  <Ionicons name="shield-checkmark-outline" size={14} color={colors.primary[600]} />
                  <Text style={[styles.vaultHintText, { color: colors.primary[700] }]}>{vaultHint}</Text>
                </View>
              ) : null}
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <DateField label="Leaving" value={travelStart}
                    onChange={(iso2) => { setTravelStart(iso2); if (travelEnd && travelEnd < iso2) setTravelEnd(''); }}
                    placeholder="Departure" minimumDate={TODAY} editable={!submitting} />
                </View>
                <View style={{ width: spacing.md }} />
                <View style={{ flex: 1 }}>
                  <DateField label="Coming back" value={travelEnd} onChange={setTravelEnd} placeholder="Return"
                    minimumDate={parseISODate(travelStart) ?? TODAY} editable={!submitting} />
                </View>
              </View>
              <TextInput label="Passport number" value={passportNo} onChangeText={setPassportNo} placeholder="A1234567" autoCapitalize="characters" />
              <DateField label="Date of birth" value={dob} onChange={setDob} placeholder="Select your date of birth"
                minimumDate={MIN_DOB} maximumDate={MAX_DOB} editable={!submitting} />
              <TextInput label="Home address" value={addressLine1} onChangeText={setAddressLine1} placeholder="Building, street" />
              <View style={styles.row2}>
                <View style={{ flex: 1.3 }}>
                  <TextInput label="City" value={city} onChangeText={setCity} placeholder="Bengaluru" />
                </View>
                <View style={{ width: spacing.sm }} />
                <View style={{ flex: 1 }}>
                  <TextInput label="State" value={state} onChangeText={setState} placeholder="KA" />
                </View>
                <View style={{ width: spacing.sm }} />
                <View style={{ flex: 1 }}>
                  <TextInput label="PIN" value={pincode} onChangeText={setPincode} placeholder="560001" keyboardType="number-pad" />
                </View>
              </View>
            </View>
          ) : null}

          {/* What comes free with it */}
          {vip ? (
            <LinearGradient colors={isDarkMode ? ['#064E3B', '#065F46'] : ['#ECFDF5', '#D1FAE5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.perk}>
              <View style={styles.perkIcon}><Ionicons name="gift" size={20} color="#047857" /></View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.perkTitle, { color: isDarkMode ? '#fff' : '#064E3B' }]}>Included free</Text>
                <Text style={[styles.perkText, { color: isDarkMode ? '#A7F3D0' : '#065F46' }]}>
                  1 month Prayana VIP + {BUNDLE_PLANNER_CREDITS} planner credits · ₹999 value
                </Text>
              </View>
            </LinearGradient>
          ) : null}

          {/* Price */}
          <View style={[card, styles.section]}>
            {step(requiresMatrixKyc ? 3 : 2, 'Price', null, 'receipt-outline', { bg: '#FFE8EE', ink: '#BE185D' })}
            <View style={{ gap: 8 }}>
              <PriceLine label="Plan price" value={inr(mrp || bundle.sellingPrice || 0)} />
              {mrp ? <PriceLine label="Discount" value={`−${inr(mrp - (bundle.sellingPrice ?? 0))}`} good /> : null}
              {coupon?.discount ? <PriceLine label={`Promo ${coupon.code}`} value={`−${inr(coupon.discount)}`} good /> : null}
              {vip ? <PriceLine label="Prayana VIP · 1 month" value="Free" good /> : null}
              <PriceLine label="Taxes" value="Included" />
            </View>
            <View style={[styles.totalRow, { borderTopColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)' }]}>
              <Text style={[styles.totalLabel, { color: themeColors.text }]}>You pay</Text>
              <Text style={[styles.totalValue, { color: themeColors.text }]}>{inr(total)}</Text>
            </View>
            {saved > 0 ? (
              <View style={styles.savedPill}><Ionicons name="pricetag" size={12} color="#047857" /><Text style={styles.savedText}>You save {inr(saved)}</Text></View>
            ) : null}
          </View>

          <EsimCouponBox
            orderAmount={bundle.sellingPrice || 0}
            productId={bundle.providerBundleId}
            userId={user?.uid}
            applied={coupon}
            onApply={changeCoupon}
            onRemove={() => changeCoupon(null)}
          />

          {/* Trust */}
          <View style={styles.trust}>
            {([
              { icon: 'flash', text: 'QR in minutes', c: '#C2410C', bg: '#FFF0E5' },
              { icon: 'shield-checkmark', text: 'UPI · cards · netbanking', c: '#1D4ED8', bg: '#E5F1FF' },
              { icon: 'refresh', text: 'Refund if unused (7 days)', c: '#047857', bg: '#E6F7EF' },
            ] as const).map((x) => (
              <View key={x.text} style={[styles.trustChip, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : x.bg }]}>
                <Ionicons name={x.icon} size={13} color={isDarkMode ? '#fff' : x.c} />
                <Text style={[styles.trustText, { color: isDarkMode ? '#fff' : x.c }]}>{x.text}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.fine, { color: themeColors.textTertiary }]}>
            Once installed and active, eSIMs can't be refunded.{' '}
            <Text style={styles.fineLink} onPress={() => router.push('/esim/refund-policy')} accessibilityRole="link">
              Refund policy
            </Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Outside the KeyboardAvoidingView, and hidden while typing, so it never
          covers the field being typed into. */}
      {keyboardUp ? null : (
        <View style={[styles.footer, { backgroundColor: themeColors.surface, borderTopColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.footTotal, { color: themeColors.text }]}>{inr(total)}</Text>
            <Text style={[styles.footSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
              {saved > 0 ? `Saved ${inr(saved)} · ` : ''}all taxes in
            </Text>
          </View>
          <TouchableOpacity onPress={handlePay} disabled={submitting} activeOpacity={0.9} accessibilityRole="button" accessibilityLabel={`Pay ${inr(total)}`}>
            <View style={[styles.payBtn, { backgroundColor: bookColors(isDarkMode).bg }, submitting && { opacity: 0.7 }]}>
              {submitting ? <ActivityIndicator color={bookColors(isDarkMode).fg} /> : (
                <>
                  <Ionicons name="lock-closed" size={16} color={bookColors(isDarkMode).fg} />
                  <Text style={[styles.payText, { color: bookColors(isDarkMode).fg }]}>Pay securely</Text>
                </>
              )}
            </View>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

function PriceLine({ label, value, good, bold }: { label: string; value: string; good?: boolean; bold?: boolean }) {
  const { themeColors } = useTheme();
  return (
    <View style={styles.priceLine}>
      <Text style={[styles.priceLabel, { color: themeColors.textSecondary }, bold && { color: themeColors.text, fontWeight: '800' }]} numberOfLines={2}>{label}</Text>
      <Text style={[styles.priceValue, { color: good ? '#047857' : themeColors.text }, bold && { fontWeight: '800' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.lg, paddingTop: 6, paddingBottom: 10 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0f172a', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  topBarTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  topBarSub: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  lockPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#ECFDF5', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  lockText: { color: '#047857', fontSize: 12, fontWeight: '800' },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: 4, gap: 14, paddingBottom: 130 },
  card: { borderRadius: 22, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#0f172a', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  section: { padding: spacing.md, gap: 12 },

  ticket: {},
  hero: { height: 168, justifyContent: 'space-between', padding: 14 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between' },
  glass: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.22)', borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  glassText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  heroName: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroFlag: { borderRadius: 4, overflow: 'hidden' },
  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: -0.6, flexShrink: 1 },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600', marginTop: 2 },
  heroMrp: { color: 'rgba(255,255,255,0.7)', fontSize: 12.5, fontWeight: '700', textDecorationLine: 'line-through' },
  heroPrice: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  facts: { flexDirection: 'row', paddingHorizontal: 10, paddingTop: 6, paddingBottom: 14 },
  fact: { flex: 1, alignItems: 'center', gap: 4 },
  factIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  factLabel: { fontSize: 11.5, fontWeight: '600' },
  factValue: { fontSize: 14.5, fontWeight: '800' },

  stepHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepKicker: { fontSize: 10.5, fontWeight: '900', letterSpacing: 1 },
  sectionTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  muted: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  link: { color: ESIM_RED, fontSize: 14, fontWeight: '800' },
  row2: { flexDirection: 'row', alignItems: 'flex-end' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  rowValue: { fontSize: 15.5, fontWeight: '800' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  hintText: { flex: 1, fontSize: 12.5, lineHeight: 17, fontWeight: '600' },
  vaultHint: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 10, padding: 10 },
  vaultHintText: { flex: 1, fontSize: 12, fontWeight: '600' },

  perk: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14 },
  perkIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  perkTitle: { fontSize: 15, fontWeight: '900' },
  perkText: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },

  priceLine: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  priceLabel: { flex: 1, fontSize: 14 },
  priceValue: { fontSize: 14, fontWeight: '700' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 1, borderStyle: 'dashed', paddingTop: 12 },
  totalLabel: { fontSize: 16, fontWeight: '800' },
  totalValue: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  savedPill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: '#ECFDF5', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  savedText: { color: '#047857', fontSize: 12.5, fontWeight: '800' },

  trust: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trustChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  trustText: { fontSize: 12, fontWeight: '700' },
  fine: { fontSize: 12, lineHeight: 18 },
  fineLink: { color: ESIM_RED, fontWeight: '700' },

  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: 18, borderTopWidth: 1,
    shadowColor: '#0f172a', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
  footTotal: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  footSub: { fontSize: 12, fontWeight: '600' },
  payBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 26, height: 54, minWidth: 180 },
  payText: { color: '#fff', fontSize: 16.5, fontWeight: '900' },
  errorTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
});

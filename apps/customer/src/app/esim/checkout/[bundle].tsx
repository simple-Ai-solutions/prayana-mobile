import React, { useEffect, useMemo, useState } from 'react';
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
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import {
  Button,
  Card,
  TextInput,
  Stepper,
  Badge,
  colors,
  spacing,
  fontSize,
  fontWeight,
  borderRadius,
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
import { EsimBundle, capabilityFor, coverageLabel, dataLabelFor } from '../../../lib/esim';
import { DateField } from '../../../components/common/DateField';
import { EsimCouponBox, type AppliedCoupon } from '../../../components/esim/EsimCouponBox';
import { phoneChange } from '../../../lib/phoneInput';
import { goBack } from '../../../lib/goBack';

/** "Data only" / "Data + calls" etc. — the plan's real capability. */
function capabilityLabel(b: EsimBundle): string {
  return capabilityFor(b).label;
}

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

// Flow matches the web exactly:
//   Standard: Review Plan -> Contact Details -> Payment
//   Matrix:   Review Plan -> Contact Details -> Travel & Passport -> Payment
// The old flow started at Contact and put KYC SECOND (before contact was even
// confirmed), with no Review step — which is what the user reported seeing.
type CheckoutStep = 'review' | 'contact' | 'travel' | 'pay';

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
  const { themeColors } = useTheme();

  const [step, setStep] = useState<CheckoutStep>('review');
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
  const [passportImage, setPassportImage] = useState<string | null>(null);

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
      try {
        const res: any = await esimAPI.getBundleDetails(bundleName, originCountry || undefined);
        found = res?.data || res?.bundle || null;
      } catch {
        // Fall through to the catalogue lookup below.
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
        const birth = d.dateOfBirth || d.personalInfo?.dateOfBirth;
        if (birth) setDob((v) => v || String(birth).slice(0, 10));
      } catch {
        // Vault unreachable or empty — the form simply stays blank.
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const validateContact = () => {
    if (!firstName.trim() || !lastName.trim()) {
      Toast.show({ type: 'error', text1: 'Name required' });
      return false;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      Toast.show({ type: 'error', text1: 'Valid email required' });
      return false;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      Toast.show({ type: 'error', text1: 'Valid phone required' });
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

  const pickPassportImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Toast.show({
        type: 'error',
        text1: 'Permission needed',
        text2: 'Please allow photo access to upload your passport.',
      });
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: false,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setPassportImage(res.assets[0].uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleNext = () => {
    if (step === 'review') {
      Haptics.selectionAsync();
      setStep('contact');
    } else if (step === 'contact') {
      if (!validateContact()) return;
      Haptics.selectionAsync();
      // Travel & Passport only exists for Matrix plans; standard plans skip
      // straight to payment.
      setStep(requiresMatrixKyc ? 'travel' : 'pay');
    } else if (step === 'travel') {
      if (!validateKyc()) return;
      Haptics.selectionAsync();
      setStep('pay');
    }
  };

  const handleBack = () => {
    if (step === 'contact') return setStep('review');
    if (step === 'travel') return setStep('contact');
    if (step === 'pay') return setStep(requiresMatrixKyc ? 'travel' : 'contact');
    goBack();
  };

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

        // Optional: upload passport image to KYC endpoint if user picked one
        if (requiresMatrixKyc && passportImage) {
          try {
            const fd = new FormData();
            // RN FormData accepts an object with uri/name/type; cast to any to satisfy TS.
            fd.append('passport', {
              uri: passportImage,
              name: 'passport.jpg',
              type: 'image/jpeg',
            } as any);
            await esimAPI.uploadKYC(currentOrderId!, fd);
          } catch (err: any) {
            console.warn('[eSIM] KYC upload non-fatal:', err?.message);
          }
        }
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
        Toast.show({
          type: 'success',
          text1: 'eSIM purchased',
          text2: 'Your QR code is ready in My eSIM Orders.',
        });
        router.replace('/esim/my-orders');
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

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary[500]} size="large" />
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
          <Button
            title="Browse plans"
            onPress={() => router.replace('/esim')}
            variant="primary"
            size="md"
          />
        </View>
      </SafeAreaView>
    );
  }

  // Labels + index match the web's STEPS_MATRIX / STEPS_STANDARD.
  const stepLabels = requiresMatrixKyc
    ? ['Review', 'Contact', 'Travel', 'Payment']
    : ['Review', 'Contact', 'Payment'];
  const stepOrder: CheckoutStep[] = requiresMatrixKyc
    ? ['review', 'contact', 'travel', 'pay']
    : ['review', 'contact', 'pay'];
  const stepIndex = Math.max(0, stepOrder.indexOf(step));

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
      {/* Top bar */}
      <View style={[styles.topBar, { backgroundColor: themeColors.background, borderBottomColor: themeColors.border }]}>
        <TouchableOpacity onPress={handleBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Ionicons name="chevron-back" size={26} color={themeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.topBarTitle, { color: themeColors.text }]}>Checkout</Text>
        <View style={{ width: 26 }} />
      </View>

      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <Stepper steps={stepLabels} currentStep={stepIndex} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          // edgeToEdgeEnabled stops Android resizing the window for the
          // keyboard, so the focused field could sit underneath it. Let the
          // ScrollView inset itself and keep the field on screen.
          automaticallyAdjustKeyboardInsets
        >
          {/* Plan summary card — real provider fields only. */}
          <Card style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>{bundle.name}</Text>
              {bundle.provider ? (
                <Badge label={bundle.provider.toUpperCase()} variant="primary" size="sm" />
              ) : null}
            </View>
            <Text style={styles.summaryMeta}>
              {coverageLabel(bundle)} · {dataLabelFor(bundle)} · {bundle.durationDays} days
            </Text>
            <View style={styles.summaryPriceRow}>
              <Text style={styles.summaryPriceLabel}>Total</Text>
              <View style={styles.summaryPriceStack}>
                {(bundle.discountPercent ?? 0) > 0 && !!bundle.originalPrice && (
                  <Text style={styles.summaryPriceWas}>
                    ₹{bundle.originalPrice.toLocaleString('en-IN')}
                  </Text>
                )}
                {coupon && coupon.discount > 0 ? (
                  <Text style={styles.summaryPriceWas}>
                    ₹{(bundle.sellingPrice || 0).toLocaleString('en-IN')}
                  </Text>
                ) : null}
                <Text style={styles.summaryPriceValue}>
                  ₹{payable(bundle.sellingPrice, coupon).toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </Card>

          {/* ─── STEP 1: REVIEW PLAN ─── */}
          {step === 'review' && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Plan details</Text>

              <View style={styles.reviewRows}>
                <ReviewRow label="Coverage" value={coverageLabel(bundle)} />
                <ReviewRow label="Data" value={dataLabelFor(bundle)} />
                <ReviewRow label="Validity" value={`${bundle.durationDays} days`} />
                <ReviewRow
                  label="Plan type"
                  value={capabilityLabel(bundle)}
                />
                <ReviewRow
                  label="Activation"
                  value="Starts when the eSIM connects to a supported network"
                />
                {requiresMatrixKyc && (
                  <ReviewRow label="KYC" value="Passport required before activation" />
                )}
              </View>

              {/* Free VIP bundle — a real server-granted perk on plans >= ₹500. */}
              {(bundle.sellingPrice ?? 0) >= 500 && (
                <View style={styles.bonusBox}>
                  <View style={styles.bonusHead}>
                    <View style={styles.freePill}>
                      <Text style={styles.freePillText}>FREE</Text>
                    </View>
                    <Text style={[styles.bonusHeadText, { color: themeColors.text }]}>
                      INCLUDED WITH THIS eSIM
                    </Text>
                  </View>
                  <View style={styles.bonusRow}>
                    <Ionicons name="ribbon-outline" size={15} color={themeColors.text} />
                    <Text style={[styles.bonusItem, { color: themeColors.text }]}>1 Month VIP</Text>
                    <View style={styles.worthChip}>
                      <Text style={styles.worthText}>worth ₹999</Text>
                    </View>
                  </View>
                  <View style={styles.bonusRow}>
                    <Ionicons name="wallet-outline" size={15} color={themeColors.text} />
                    <Text style={[styles.bonusItem, { color: themeColors.text }]}>
                      +50 Planner Credits
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {step === 'contact' && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Your details</Text>
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <TextInput
                    label="First name"
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="First name"
                  />
                </View>
                <View style={{ width: spacing.md }} />
                <View style={{ flex: 1 }}>
                  <TextInput
                    label="Last name"
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Last name"
                  />
                </View>
              </View>
              <TextInput
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TextInput
                label="Phone"
                value={phone}
                onChangeText={phoneChange(setPhone, { allowPlus: true })}
                placeholder="+91 98xxx xxxxx"
                keyboardType="phone-pad"
              />
              {/* Real calendars. These were free-text "YYYY-MM-DD" boxes, which
                  is how a purchase silently fails: Matrix validates the format,
                  so a single typo — or an untouched field — rejects the order. */}
              <DateField
                label="Date of birth"
                value={dob}
                onChange={setDob}
                placeholder="Select your date of birth"
                minimumDate={MIN_DOB}
                maximumDate={MAX_DOB}
                editable={!submitting}
              />
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <DateField
                    label="Travel start"
                    value={travelStart}
                    onChange={(iso) => {
                      setTravelStart(iso);
                      // A return before departure is not a date range. Clear it
                      // rather than posting an impossible trip to the provider.
                      if (travelEnd && travelEnd < iso) setTravelEnd('');
                    }}
                    placeholder="Departure"
                    minimumDate={TODAY}
                    editable={!submitting}
                  />
                </View>
                <View style={{ width: spacing.md }} />
                <View style={{ flex: 1 }}>
                  <DateField
                    label="Travel end"
                    value={travelEnd}
                    onChange={setTravelEnd}
                    placeholder="Return"
                    minimumDate={parseISODate(travelStart) ?? TODAY}
                    editable={!submitting}
                  />
                </View>
              </View>
            </View>
          )}

          {step === 'travel' && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Identity & address</Text>
              <Text style={[styles.sectionHint, { color: themeColors.textTertiary }]}>
                Required by Matrix Cellular regulations for international eSIM activation.
              </Text>

              {/* Tell the user what we already hold. The vault masks the number
                  itself, so it still has to be typed — but saying so is better
                  than appearing to have forgotten it. */}
              {vaultHint ? (
                <View style={[styles.vaultHint, { borderColor: colors.primary[300], backgroundColor: colors.primary[50] }]}>
                  <Ionicons name="shield-checkmark-outline" size={14} color={colors.primary[600]} />
                  <Text style={[styles.vaultHintText, { color: colors.primary[700] }]}>{vaultHint}</Text>
                </View>
              ) : null}

              <TextInput
                label="Passport number"
                value={passportNo}
                onChangeText={setPassportNo}
                placeholder="A1234567"
                autoCapitalize="characters"
              />

              <TouchableOpacity
                style={styles.uploadBox}
                onPress={pickPassportImage}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={passportImage ? 'checkmark-circle' : 'cloud-upload-outline'}
                  size={28}
                  color={passportImage ? colors.success : colors.primary[500]}
                />
                <Text style={styles.uploadText}>
                  {passportImage ? 'Passport photo selected' : 'Upload passport photo'}
                </Text>
                <Text style={styles.uploadHint}>
                  JPG/PNG, clear image of the bio page
                </Text>
              </TouchableOpacity>

              <TextInput
                label="Address line"
                value={addressLine1}
                onChangeText={setAddressLine1}
                placeholder="Building, street"
              />
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <TextInput label="City" value={city} onChangeText={setCity} placeholder="Bengaluru" />
                </View>
                <View style={{ width: spacing.md }} />
                <View style={{ flex: 1 }}>
                  <TextInput label="State" value={state} onChangeText={setState} placeholder="KA" />
                </View>
              </View>
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <TextInput
                    label="Pincode"
                    value={pincode}
                    onChangeText={setPincode}
                    placeholder="560001"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ width: spacing.md }} />
                <View style={{ flex: 1 }}>
                  <TextInput label="Country" value={country} onChangeText={setCountry} placeholder="India" />
                </View>
              </View>
            </View>
          )}

          {step === 'pay' && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: themeColors.text }]}>Review & pay</Text>
              <Card style={styles.reviewCard}>
                <ReviewRow label="Name" value={`${firstName} ${lastName}`.trim()} />
                <ReviewRow label="Email" value={email} />
                <ReviewRow label="Phone" value={phone} />
                {requiresMatrixKyc && passportNo ? (
                  <ReviewRow label="Passport" value={passportNo} />
                ) : null}
                {travelStart ? (
                  <ReviewRow label="Travel" value={`${travelStart} → ${travelEnd}`} />
                ) : null}
              </Card>
              <EsimCouponBox
                orderAmount={bundle.sellingPrice || 0}
                productId={bundle.providerBundleId}
                userId={user?.uid}
                applied={coupon}
                onApply={changeCoupon}
                onRemove={() => changeCoupon(null)}
              />
              <Text style={[styles.sectionHint, { color: themeColors.textTertiary }]}>
                You'll be charged ₹
                {payable(bundle.sellingPrice, coupon).toLocaleString('en-IN')}. The eSIM
                QR code arrives instantly on success.
              </Text>
              <Text style={[styles.sectionHint, { color: themeColors.textTertiary }]}>
                eSIMs are non-refundable once activated. See our{' '}
                <Text
                  style={{ color: colors.primary[600], fontWeight: fontWeight.semibold, textDecorationLine: 'underline' }}
                  onPress={() => router.push('/esim/refund-policy')}
                  accessibilityRole="link"
                >
                  Refund & Cancellation Policy
                </Text>
                .
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Footer lives OUTSIDE the KeyboardAvoidingView. It is absolutely
          positioned at bottom:0, so while it sat inside, behavior="height"
          shrank the container and the footer rode up with it — landing on top
          of the phone field the user was typing into. */}
      {keyboardUp ? null : (
      <View style={[styles.footer, { backgroundColor: themeColors.background, borderTopColor: themeColors.border }]}>
          <Button
            title={
              step === 'pay'
                ? `Pay ₹${payable(bundle.sellingPrice, coupon).toLocaleString('en-IN')}`
                : step === 'review'
                  ? 'Continue'
                  : step === 'contact'
                    ? requiresMatrixKyc
                      ? 'Continue to Travel Details'
                      : 'Continue to Payment'
                    : 'Continue to Payment'
            }
            onPress={step === 'pay' ? handlePay : handleNext}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={submitting}
            icon={<Ionicons name={step === 'pay' ? 'lock-closed' : 'arrow-forward'} size={18} color="#fff" />}
          />
      </View>
      )}
    </SafeAreaView>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View style={styles.reviewRow}>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topBarTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: 120 },
  summaryCard: {
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
    flex: 1,
    marginRight: spacing.sm,
  },
  summaryMeta: {
    marginTop: spacing.xs,
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  summaryPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  summaryPriceLabel: { fontSize: fontSize.md, color: colors.textSecondary },
  summaryPriceStack: { alignItems: 'flex-end' },
  summaryPriceWas: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    textDecorationLine: 'line-through',
  },
  // eSIM is a brand-red surface (the logo's secondary), not the app's orange.
  summaryPriceValue: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, color: '#E61417' },
  section: { marginTop: spacing.xl, gap: spacing.md },

  // Review Plan step
  reviewRows: { gap: 0 },
  bonusBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(230,20,23,0.16)',
    backgroundColor: 'rgba(230,20,23,0.05)',
    gap: spacing.sm,
  },
  bonusHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  freePill: { backgroundColor: '#E61417', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  freePillText: { color: '#FFFFFF', fontSize: 9, fontWeight: fontWeight.bold, letterSpacing: 0.8 },
  bonusHeadText: { fontSize: 9, fontWeight: fontWeight.bold, letterSpacing: 0.6 },
  bonusRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  bonusItem: { flexShrink: 1, fontSize: fontSize.xs, fontWeight: fontWeight.semibold },
  worthChip: { backgroundColor: 'rgba(230,20,23,0.10)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  worthText: { fontSize: 9, fontWeight: fontWeight.bold, color: '#E61417' },

  sectionTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },
  vaultHint: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10,
  },
  vaultHintText: { flex: 1, fontSize: 12, fontWeight: '600' },
  sectionHint: { fontSize: fontSize.sm, color: colors.textTertiary, lineHeight: 20 },
  row2: { flexDirection: 'row', alignItems: 'flex-end' },
  uploadBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary[300],
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    backgroundColor: colors.primary[50],
    gap: spacing.xs,
  },
  uploadText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  uploadHint: { fontSize: fontSize.xs, color: colors.textTertiary },
  reviewCard: { padding: spacing.lg, gap: spacing.sm },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  reviewLabel: { fontSize: fontSize.sm, color: colors.textSecondary },
  reviewValue: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: spacing.md,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  errorTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
});

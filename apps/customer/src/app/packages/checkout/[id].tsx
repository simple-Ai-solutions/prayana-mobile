import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  BackHandler,
  TextInput as RNTextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTripRequests, requestLines, customisationPayload } from '../../../lib/tripRequests';
import { Ionicons } from '@expo/vector-icons';
import { useGroupRates, useRatesAt } from '../../../lib/groupRates';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import {
  Card,
  Button,
  TextInput,
  colors as baseColors,
  useTheme,
  fonts,
  spacing,
  fontSize,
  fontWeight,
  borderRadius,
} from '@prayana/shared-ui';
import {
  holidayPackagesAPI,
  openCheckout,
  toPaise,
  fetchUserProfile,
} from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { ENV } from '../../../config/env';
import { requiredDocsFor } from '../../../lib/legalRegistry';
import DateField from '../../../components/common/DateField';
import { indianPhoneInput, fullIndianPhone, indianPhoneOk } from '../../../lib/phoneInput';
import { openInApp, SITE_URL } from '../../../lib/openInApp';
import { isPlaceholderName } from '../../../lib/userName';
import {
  isSellableDeparture, seatsLeft, gstRate, loadSavedTravellers, rememberTravellers, ageNow, PLATFORM_FEE, indiaDay, loadSavedEmail, rememberEmail,
  closedDate,
  type SavedPerson,
} from '../../../lib/packageTrip';
import { isGuest } from '../../../lib/guestSession';
import { BookingSuccess } from '../../../components/booking/BookingSuccess';
import { normalizeImageUrl } from '../../../lib/imageUrl';
import { activeAddOns, addOnUnitLabel, isSelectableAddOn, maxCouples, type PackageAddOn } from '../../../lib/addOnPricing';
import { saveResumeBooking, clearResumeBooking } from '../../../lib/resumeBooking';
import { track } from '../../../lib/analytics';
import { optionLabel, sharedBasis } from '../../../components/packages/StayPicker';
import { CheckoutBar } from '../../../components/booking/CheckoutBar';
import { bookColors } from '../../../lib/bookButton';
import { Image } from 'expo-image';
import { pkgImage } from '../../../components/packages/HolidayCards';
import { photosOf, isWeakCover } from '../../../lib/darshana';


// Docs the server requires the customer to accept before a package booking
// (validated server-side; a missing/stale acceptance is a 400).
const PACKAGE_LEGAL_DOCS = requiredDocsFor('booking:package');
const PACKAGE_ACCEPTANCE = PACKAGE_LEGAL_DOCS.map((d) => ({ slug: d.slug, version: d.version }));

// Date & travellers → contact → review & pay. The date used to be its own
// full-page step; it is now a row of chips above the traveller counts.
type Step = 'travelers' | 'contact' | 'pay';

type PayPlan = 'full' | 'installment_50_50' | 'installment_30_40_30';
// The same three plans, words and default as the website's checkout.
const PLANS: { key: PayPlan; label: string; desc: string; splits: string; badge?: string }[] = [
  // No "Recommended" badge: checkout starts on Split into 2 (as the website
  // does), and a badge on the other option contradicted it.
  { key: 'full', label: 'Pay in full', desc: 'Pay 100% now · fastest confirmation', splits: '100%' },
  { key: 'installment_50_50', label: 'Split into 2', desc: '50% now, 50% due 7 days before travel', splits: '50% + 50%' },
  { key: 'installment_30_40_30', label: 'Split into 3', desc: '30% now, 40% midway, 30% before travel', splits: '30% + 40% + 30%' },
];
/** What's charged today — the server's installment 1 (it rounds that one up). */
const firstPart = (total: number, plan: PayPlan) =>
  plan === 'installment_50_50' ? Math.ceil(total * 0.5) : plan === 'installment_30_40_30' ? Math.ceil(total * 0.3) : total;

type Variant = {
  // The only unique handle: `name` repeats across variants on some packages.
  _id?: string;
  name: string;
  displayName?: string;
  // The API prices variants via pricing.basePrice / pricing.display.amount —
  // NOT a flat pricePerPerson (which is undefined → ₹0 on every card).
  pricing?: { basePrice?: number; isOnRequest?: boolean; display?: { amount?: number } };
  pricePerPerson?: number; // legacy fallback
  inclusions?: string[];
  highlights?: string[];
};

type Pkg = {
  _id: string;
  title: string;
  // blackoutDates: the server refuses a start date inside one (peak season).
  pricing?: { startingFrom: number; currency?: string; mrp?: number; blackoutDates?: { startDate: string; endDate: string; reason?: string }[] };
  duration?: { days: number; nights: number };
  variants?: Variant[];
  addOns?: PackageAddOn[];
  // Operator notice period — the server rejects any start date inside it.
  availability?: { advanceBookingDays?: number; availableTo?: string };
  // "fixed" packages run only on set departures; the server requires the start
  // date to match one exactly (HolidayPackage.isAvailableForDate).
  packageType?: string;
  departures?: {
    _id: string;
    startDate: string;
    endDate?: string;
    status?: string;
    availableSlots?: number;
    bookedSlots?: number;
  }[];
};

// Local-time ISO date. toISOString() shifts the day for anyone east of UTC —
// in IST a date at local midnight becomes the previous day.
const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// "2026-10-03T00:00:00.000Z" -> "Sat, 3 Oct 2026"
const fmtDepDate = (iso: string) => {
  // A plain day ("2026-12-15") is that calendar day wherever the phone is;
  // new Date() would read it as UTC midnight and show the 14th west of UTC.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso);
  if (Number.isNaN(+d)) return iso.slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
};

// Per-person price for a variant (converted display amount, else base, else legacy).
const variantPrice = (v?: Variant | null) =>
  v?.pricing?.display?.amount ?? v?.pricing?.basePrice ?? v?.pricePerPerson ?? 0;

type Guest = { name: string; age: string; gender: '' | 'male' | 'female' | 'other' };
const EMPTY_GUEST: Guest = { name: '', age: '', gender: '' };
const GENDERS: { key: Guest['gender']; label: string }[] = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
  { key: 'other', label: 'Other' },
];

// What is still missing for one traveller, or null when their card is done.
function guestIssue(g: Guest & { type: 'adult' | 'child' }, i: number): { text1: string; text2?: string } | null {
  const who = `Traveller ${i + 1}`;
  if (!g.name.trim()) return { text1: i === 0 ? 'Add your name above' : `Add ${who}'s name` };
  const age = Number(g.age);
  if (!g.age || !Number.isFinite(age)) return { text1: `Add ${who}'s age` };
  if (g.type === 'adult' && (age < 13 || age > 110)) return { text1: `${who} is an adult`, text2: 'Adults are 13 years or older' };
  if (g.type === 'child' && (age < 2 || age > 12)) return { text1: `${who} is a child`, text2: 'Children are 2 to 12 years old' };
  return null;
}

export default function PackageCheckoutScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const colors = useMemo(() => ({
    ...baseColors, ...themeColors, isDark: isDarkMode,
    // Same page/card grounds and Book colour as the monuments checkout.
    pageBg: isDarkMode ? themeColors.background : '#F5F5F0',
    cardBg: isDarkMode ? themeColors.surface : '#FFFFFF',
    bk: bookColors(isDarkMode),
  }), [themeColors, isDarkMode]);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { id, variant: variantParam, addOns: addOnsParam, adults: adultsParam, date: dateParam } = useLocalSearchParams<{
    id: string;
    variant?: string;
    addOns?: string;
    /** Travellers and departure picked on the package page. */
    adults?: string;
    date?: string;
  }>();
  // Optional extras, picked here (a link may carry some already). Ids only:
  // the server re-reads each one off the package and prices it, so nothing
  // the client holds can change what is charged.
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>(
    () => String(addOnsParam || '').split(',').map((x) => x.trim()).filter(Boolean),
  );
  const toggleAddOn = (addOnId: string) => {
    setSelectedAddOnIds((prev) => (prev.includes(addOnId) ? prev.filter((x) => x !== addOnId) : [...prev, addOnId]));
    Haptics.selectionAsync();
  };
  // How many couples a "per couple" extra (honeymoon set-up) is for: 1 unless
  // picked. The server charges exactly this many (capped at one per two).
  const [couplesFor, setCouplesFor] = useState<Record<string, number>>({});
  const selectedAddOnPayload = useMemo(
    () => selectedAddOnIds.map((addOnId) => (couplesFor[addOnId] ? { addOnId, quantity: couplesFor[addOnId] } : { addOnId })),
    [selectedAddOnIds, couplesFor],
  );
  const { user, isLoading: authLoading } = useAuth();
  // Contact details came from the account (shown as a note on that step).
  const [fromAccount, setFromAccount] = useState(false);

  const [pkg, setPkg] = useState<Pkg | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [keyboardUp, setKeyboardUp] = useState(false);
  // The page and how far it is scrolled, to bring the field being typed in
  // into view: with the app drawn edge to edge, Android no longer scrolls it
  // up by itself and a lower field (special requests, a traveller's age) sat
  // under the keyboard.
  const pageRef = useRef<ScrollView>(null);
  const pageY = useRef(0);
  const revealFocused = useCallback(() => {
    const input: any = RNTextInput.State.currentlyFocusedInput?.();
    const page: any = pageRef.current;
    if (!input?.measureInWindow || !page?.measureInWindow) return;
    // Both measured the same way, so no status-bar or keyboard maths: the page
    // has already shrunk to end at the Continue bar above the keyboard.
    page.measureInWindow((_px: number, py: number, _pw: number, ph: number) => {
      input.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        const over = y + h - (py + ph - 16);
        if (over > 0) page.scrollTo({ y: pageY.current + over, animated: true });
      });
    });
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        setKeyboardUp(true);
        // After the bar has been laid out above the keyboard, and once more
        // when the page has finished shrinking around it.
        setTimeout(revealFocused, 120);
        setTimeout(revealFocused, 450);
      },
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardUp(false),
    );
    return () => { show.remove(); hide.remove(); };
  }, [revealFocused]);
  const [step, setStep] = useState<Step>('travelers');
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [bookingRef, setBookingRef] = useState<string | null>(null);
  // What the current booking was created with (see handlePay).
  const bookingKeyRef = useRef<string | null>(null);
  // Set once payment is verified: the screen becomes the celebration (as
  // activities have) instead of a toast and a jump to My Bookings.
  const [confirmed, setConfirmed] = useState(false);
  // From the server once paid: the amount charged now and anything still due.
  const [paidInfo, setPaidInfo] = useState<{ paid: number; balance: number; dueBy: string | null } | null>(null);
  // Pay in full, or split (the server builds the schedule; installment 1 is charged now).
  const [plan, setPlan] = useState<PayPlan>('installment_50_50');
  // Promo code: typed, then sent with the quote; the server says if it applies.
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState('');

  // Step 1: variant + travelers
  const [variantName, setVariantName] = useState<string | null>(null);
  // Variant NAMES are not unique — Andaman 3N/4D ships five variants called
  // Standard, Standard, Premium, Premium, Luxury (the labels on screen come
  // from displayName). Keying or matching on name collapsed the duplicates:
  // React warned about duplicate keys, tapping one highlighted both, and
  // find(v => v.name === ...) returned the FIRST match — so picking the
  // 22,890 tier priced the 16,330 one. Track the unique _id.
  const [variantId, setVariantId] = useState<string | null>(null);
  const [adults, setAdults] = useState(() => Math.min(20, Math.max(1, Number(adultsParam) || 2)));
  const [children, setChildren] = useState(0);
  // Rooms for one, on stays that price a single-room supplement. The server
  // adds singleRooms × the supplement to the subtotal.
  const [singleRoomsPick, setSingleRooms] = useState(0);
  // The stay was picked on the trip page: show it as one row with "Change"
  // instead of the whole list again.
  const [showStays, setShowStays] = useState(!variantParam);
  // Price details start folded: the stay and the total; the arrow opens every line.
  const [priceOpen, setPriceOpen] = useState(false);

  // Step 2: dates
  const [startDate, setStartDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(String(dateParam || '')) ? String(dateParam) : ''));
  const [endDate, setEndDate] = useState('');

  // The server enforces availability.advanceBookingDays and rejects the
  // booking at the LAST step with "Package is not available for the selected
  // date" — after the user has entered travellers, contact details and hit
  // Pay. Mirror the rule in the picker so an unbookable date is never
  // offered in the first place (the web calendar already greys these out).
  // A 9N/10D package booked 23rd->26th priced as a 10-day trip while showing
  // a 3-night stay. The end date is not a free choice for a fixed-length
  // package — derive it from the package's own duration.
  // For a fixed-departure package the start date is NOT a free choice: the
  // server matches it against an open departure and 400s otherwise ("Package is
  // not available for the selected date"). Bhutan Group Departure, for example,
  // runs on exactly 3 dates. Offer those instead of a blank calendar.
  const bookableDepartures = useMemo(() => {
    if (pkg?.packageType !== 'fixed') return [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const notice = Number(pkg?.availability?.advanceBookingDays) || 0;
    const earliest = new Date(today);
    earliest.setDate(earliest.getDate() + notice);
    return (pkg?.departures || [])
      .filter((d) => {
        if (!isSellableDeparture(d)) return false;
        const sd = new Date(d.startDate);
        return sd >= earliest;
      })
      .sort((a, b) => +new Date(a.startDate) - +new Date(b.startDate));
  }, [pkg]);

  // Per-person rate of a departure for the chosen stay (its own override, else
  // the stay's base). Shown under the date chips only when dates differ.
  const depPrice = (d: any): number | null => {
    const prices = d?.variantOverrides?.prices || {};
    const own = (variantName && prices[variantName]) || Object.values(prices)[0];
    const n = Number((own as any)?.pricePerPerson);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const depPrices = bookableDepartures.map(depPrice).filter((n): n is number => n != null);
  const minDepPrice = depPrices.length ? Math.min(...depPrices) : null;
  const pricesVary = new Set(depPrices).size > 1;

  // The header photo: the package's cover unless it's a dull one, then its
  // first bright photo (the same pool the yatra cards draw from).
  const headerImg = useMemo(() => {
    if (!pkg) return undefined;
    const cover = pkgImage(pkg);
    if (cover && !isWeakCover(cover)) return cover;
    const bright = photosOf(pkg).find((u) => !isWeakCover(u));
    return bright ? normalizeImageUrl(bright) : cover;
  }, [pkg]);
  const dateRowRef = useRef<ScrollView>(null);
  const dateScrolled = useRef(false);

  // Group dates to pick from; a "fixed" trip with none books any day.
  const fixedDates = bookableDepartures.length > 0;

  const selectedDeparture = useMemo(
    () => bookableDepartures.find((d) => indiaDay(d.startDate) === startDate) || null,
    [bookableDepartures, startDate],
  );

  // Date handed over from the package page (or a lone departure): fill the end
  // date too, so the Dates step doesn't stop with "Travel dates required".
  useEffect(() => {
    if (!pkg || endDate) return;
    if (fixedDates) {
      const dep = (startDate && bookableDepartures.find((d) => indiaDay(d.startDate) === startDate))
        || (!startDate && bookableDepartures.length === 1 ? bookableDepartures[0] : null);
      if (dep) {
        setStartDate(indiaDay(dep.startDate));
        setEndDate(indiaDay(dep.endDate));
      }
    } else if (startDate) {
      const nights = Number(pkg.duration?.nights);
      if (Number.isFinite(nights) && nights > 0) {
        const end = new Date(startDate);
        end.setDate(end.getDate() + nights);
        setEndDate(toLocalISODate(end));
      }
    }
  }, [pkg, startDate, endDate, bookableDepartures, fixedDates]);

  const handleStartDateChange = (next: string) => {
    setStartDate(next);
    const nights = Number(pkg?.duration?.nights);
    if (next && Number.isFinite(nights) && nights > 0) {
      const end = new Date(next);
      end.setDate(end.getDate() + nights);
      setEndDate(toLocalISODate(end));
    }
  };

  // Packages that declare duration.nights run for a set length, so the end
  // date is derived rather than chosen (see handleStartDateChange).
  const fixedLength = Number(pkg?.duration?.nights) > 0;

  // Keep the end date in step whenever the start date or the package changes —
  // handleStartDateChange only fires on a user edit, so a preselected or
  // departure-chosen start date would otherwise leave this blank or stale.
  useEffect(() => {
    if (!fixedLength || !startDate) return;
    const nights = Number(pkg?.duration?.nights);
    const end = new Date(startDate);
    end.setDate(end.getDate() + nights);
    const derived = toLocalISODate(end);
    if (derived !== endDate) setEndDate(derived);
  }, [fixedLength, startDate, pkg?.duration?.nights]); // eslint-disable-line react-hooks/exhaustive-deps

  const minStartDate = useMemo(() => {
    const notice = Number(pkg?.availability?.advanceBookingDays) || 0;
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + notice);
    return d;
  }, [pkg]);

  // A start date the server would refuse (peak-season blackout, or past the
  // sale window): said under the date, with the next open day one tap away.
  const closed = useMemo(
    () => (!fixedDates && startDate ? closedDate(pkg, startDate) : null),
    [pkg, startDate, fixedDates],
  );

  // Step 3: contact
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // Every traveller's name, age and gender (traveller 1 is the contact person,
  // so only their age and gender are asked). Sent as the booking's travelers.
  const [guests, setGuests] = useState<Guest[]>([]);
  // People booked with before, kept on this phone: tap one to fill a card.
  const [savedPeople, setSavedPeople] = useState<SavedPerson[]>([]);
  useEffect(() => {
    let alive = true;
    loadSavedTravellers().then((v) => {
      if (!alive) return;
      setSavedPeople(v.people);
      const self = v.self;
      if (self) {
        setGuests((cur) => {
          if (cur[0]?.age || cur[0]?.gender) return cur;
          const next = [...cur];
          next[0] = { ...(next[0] || EMPTY_GUEST), age: String(ageNow(self)), gender: self.gender || '' };
          return next;
        });
      }
    });
    return () => { alive = false; };
  }, []);
  // One traveller's card is open at a time; the others fold into a one-line
  // summary, and the next one is added with a button, so the page stays short.
  const [openGuest, setOpenGuest] = useState(0);
  const [shownGuests, setShownGuests] = useState(1);
  const setGuest = (i: number, patch: Partial<Guest>) =>
    setGuests((cur) => {
      const next = [...cur];
      next[i] = { ...(next[i] || EMPTY_GUEST), ...patch };
      return next;
    });

  // Step 4: legal acceptance (required by the server before booking)
  const [agreedLegal, setAgreedLegal] = useState(false);
  const [specialRequests, setSpecialRequests] = useState('');
  // Changes made on the package page (activities, meals). The server prices
  // added meals and catalogue activities into the quote and the charge; the
  // rest (skips, swaps, anything it can't price) goes to the team to confirm.
  const tripReq = useTripRequests();
  const ownReq = !!tripReq.packageId && tripReq.packageId === id;
  const changeLines = useMemo(() => (ownReq ? requestLines(tripReq) : []), [tripReq, ownReq]);
  const customKey = JSON.stringify(ownReq ? customisationPayload(tripReq) ?? null : null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!id) return;
      setLoading(true);
      try {
        const res = await holidayPackagesAPI.getById(id);
        if (!mounted) return;
        const p: Pkg = res?.data || res?.package || null;
        setPkg(p);
        // Preselect the variant chosen on the detail screen (?variant=), else first.
        const preset =
          p?.variants?.find((v: any) => v._id === variantParam) ||
          p?.variants?.find((v: any) => v.name === variantParam);
        const chosen = preset || p?.variants?.[0];
        if (chosen?.name) {
          setVariantName(chosen.name);
          setVariantId(chosen._id || null);
        }
      } catch (err: any) {
        Toast.show({
          type: 'error',
          text1: 'Could not load package',
          text2: err?.message,
        });
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (!user) return;
    // "Guest" / "User 1234" would end up as the name on the booking.
    if (!name && user.displayName && !isPlaceholderName(user.displayName)) setName(user.displayName);
    if (!email && user.email && user.email !== 'guest@prayana.ai') setEmail(user.email);
    if (!phone && user.phoneNumber) setPhone(indianPhoneInput(user.phoneNumber));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // The sign-in record often lacks the phone (Google) or the email (phone
  // OTP). The saved profile has both, including the email a phone user gave
  // at sign-up, so fill from it too. Never overwrites what was typed.
  useEffect(() => {
    if (!user || isGuest(user)) return;
    let alive = true;
    fetchUserProfile()
      .then((res: any) => {
        if (!alive) return;
        const p = res?.data?.profile || res?.data || {};
        let filled = false;
        if (p.name && !isPlaceholderName(p.name)) { setName((cur) => cur || p.name); filled = true; }
        const em = p.email || p.emailPreference;
        if (em && em !== 'guest@prayana.ai') { setEmail((cur) => cur || em); filled = true; }
        if (p.phone) { setPhone((cur) => cur || indianPhoneInput(String(p.phone))); filled = true; }
        if (filled) setFromAccount(true);
      })
      .catch(() => {})
      // No email on the account: the one typed at the last checkout.
      .finally(() => {
        loadSavedEmail().then((e) => { if (alive && e) setEmail((cur) => cur || e); });
      });
    return () => { alive = false; };
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalTravelers = adults + children;
  const guestList = useMemo(
    () =>
      Array.from({ length: totalTravelers }, (_, i) => ({
        ...(guests[i] || EMPTY_GUEST),
        type: (i < adults ? 'adult' : 'child') as 'adult' | 'child',
        // Traveller 1 is the contact person.
        name: i === 0 ? name : (guests[i]?.name ?? ''),
      })),
    [guests, totalTravelers, adults, name],
  );

  const selectedVariant = useMemo(() => {
    if (!pkg?.variants) return null;
    return (
      pkg.variants.find((v) => v._id && v._id === variantId) ||
      pkg.variants.find((v) => v.name === variantName) ||
      null
    );
  }, [pkg, variantId, variantName]);

  const singleSupplement = Number((selectedVariant as any)?.pricing?.singleOccupancySupplement) || 0;
  const singleRooms = singleSupplement > 0 ? Math.min(singleRoomsPick, adults) : 0;

  const clientEstimate = useMemo(() => {
    const perPerson = variantPrice(selectedVariant) || pkg?.pricing?.startingFrom || 0; // fallback only; the quote replaces it
    return perPerson * totalTravelers;
  }, [selectedVariant, pkg, totalTravelers]);

  // Server-authoritative price (discounts, GST, TCS), refreshed whenever the
  // variant, travellers or dates change. It used to be fetched only on the pay
  // step, so the first three steps showed a figure without GST and the total
  // jumped at the end — the same price the package page had already shown.
  const [livePrice, setLivePrice] = useState<any>(null);
  const [pricing, setPricing] = useState(false);
  useEffect(() => {
    if (!pkg || !variantName) return;
    let alive = true;
    setPricing(true);
    (async () => {
      try {
        const res: any = await holidayPackagesAPI.calculatePrice({
          packageId: pkg._id,
          variantName,
          adults,
          children,
          infants: 0,
          singleRooms,
          travelDate: startDate || undefined,
          selectedAddOns: selectedAddOnPayload,
          couponCode: couponCode || undefined,
          customizations: JSON.parse(customKey) || undefined,
          // The server builds the dated schedule for a split plan.
          paymentPlan: plan,
        });
        if (alive) setLivePrice(res?.data || null);
      } catch {
        if (alive) setLivePrice(null);
      } finally {
        if (alive) setPricing(false);
      }
    })();
    return () => { alive = false; };
  }, [pkg, variantName, adults, children, singleRooms, startDate, selectedAddOnPayload, couponCode, customKey, plan]);

  // Priced extras from the quote, and what's left as a request. An older
  // server returns no customisationLines: then everything stays a request.
  const pricedLines: any[] = Array.isArray(livePrice?.customisationLines) ? livePrice.customisationLines : [];
  const serverPricesChanges = Array.isArray(livePrice?.customisationLines);
  const requestOnlyLines = useMemo(() => {
    if (!ownReq) return [] as string[];
    if (!serverPricesChanges) return changeLines;
    const unpriced = new Set((livePrice?.unpricedCustomisations || []).map((u: any) => u.title));
    const skips: typeof tripReq.meals = {};
    Object.entries(tripReq.meals).forEach(([d, m]) => {
      const off = Object.fromEntries(Object.entries(m).filter(([, w]) => w === false));
      if (Object.keys(off).length) skips[Number(d)] = off;
    });
    return requestLines({ added: tripReq.added.filter((a) => unpriced.has(a.title)), swapped: tripReq.swapped, meals: skips });
  }, [ownReq, serverPricesChanges, changeLines, livePrice, tripReq]);

  // What we display + charge: server finalPrice when available, else the estimate.
  const estimatedTotal = useMemo(() => {
    const server = livePrice?.display?.finalPrice ?? livePrice?.finalPrice;
    return typeof server === 'number' && server > 0 ? server : clientEstimate;
  }, [livePrice, clientEstimate]);

  // As on the website: every plan is offered once there's a price; the
  // server's schedule shows when each part falls due.
  const canSplit = estimatedTotal > 0;
  const payNow = firstPart(estimatedTotal, canSplit ? plan : 'full');

  const stepIndex = step === 'travelers' ? 0 : step === 'contact' ? 1 : 2;

  // What the total is made of, line by line, from the server quote (the same
  // figures checkout charges): the stay, each added meal or activity with its
  // count, fees, taxes. Shown on the first step and again before paying.
  const inr = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
  const priceDetails = () => {
    if (pricing && !livePrice) {
      return (
        <View style={{ alignItems: 'center', paddingVertical: spacing.md }}>
          <ActivityIndicator color={colors.textSecondary} />
          <Text style={[styles.hint, { marginTop: spacing.sm }]}>Getting your price…</Text>
        </View>
      );
    }
    if (!livePrice) {
      // No server quote (offline or failed): still say what the figure is made of.
      const pp = partyRate(selectedVariant) || pkg?.pricing?.startingFrom || 0;
      return (
        <>
          {pp > 0 ? (
            <ReviewRow
              label={selectedVariant && (pkg?.variants || []).length > 1 ? optionLabel(selectedVariant, pkg!.variants!) : 'Trip price'}
              sub={`${inr(pp)} × ${totalTravelers} traveller${totalTravelers === 1 ? '' : 's'}`}
              value={inr(clientEstimate)}
            />
          ) : null}
          <View style={styles.totalDivider} />
          <ReviewRow label="Estimate" sub="Fees, taxes and extras are added once the price loads" value={inr(estimatedTotal)} strong />
        </>
      );
    }
    const b = livePrice.breakdown || {};
    const stay = selectedVariant && (pkg?.variants || []).length > 1 ? optionLabel(selectedVariant, pkg!.variants!) : 'Trip price';
    const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
    const rows: { key: string; label: string; sub?: string; value: string }[] = [];
    // "₹5,999 × 2 adults" only when that is exactly the line's amount; the
    // trip price can include a per-booking part, then it reads "2 adults".
    const countSub = (pp: number, n: number, total: number, word: string) =>
      Math.round(pp * n) === Math.round(total) ? `${inr(pp)} × ${n} ${word}` : `${n} ${word}`;
    if (b.adults?.total) rows.push({ key: 'ad', label: stay, sub: countSub(b.adults.pricePerPerson, b.adults.count, b.adults.total, b.adults.count === 1 ? 'adult' : 'adults'), value: inr(b.adults.total) });
    if (b.children?.total) rows.push({ key: 'ch', label: 'Children', sub: countSub(b.children.pricePerPerson, b.children.count, b.children.total, b.children.count === 1 ? 'child' : 'children'), value: inr(b.children.total) });
    if (livePrice.singleOccupancySupplement > 0) rows.push({ key: 'so', label: 'Single rooms', sub: singleRooms ? `${inr(singleSupplement)} × ${singleRooms} room${singleRooms === 1 ? '' : 's'}` : undefined, value: inr(livePrice.singleOccupancySupplement) });
    if (livePrice.seasonalPricing?.applied && livePrice.seasonalPricing.adjustmentAmount) {
      const a = Number(livePrice.seasonalPricing.adjustmentAmount);
      rows.push({ key: 'se', label: livePrice.seasonalPricing.seasonName || 'Season price', value: `${a < 0 ? '−' : '+'}${inr(Math.abs(a))}` });
    }
    if (livePrice.earlyBirdDiscount?.applied) rows.push({ key: 'eb', label: `Early-bird ${livePrice.earlyBirdDiscount.discountPercent}% off`, value: `−${inr(livePrice.earlyBirdDiscount.discountAmount)}` });
    if (livePrice.groupDiscount?.applied) rows.push({ key: 'gd', label: `Group ${livePrice.groupDiscount.discountPercent}% off`, value: `−${inr(livePrice.groupDiscount.discountAmount)}` });
    (livePrice.addOns || []).forEach((a: any, i: number) => {
      const u = Number(a.units) || 1;
      const what = a.priceUnit === 'per_couple' ? `${u} couple${u === 1 ? '' : 's'}` : a.priceUnit === 'per_booking' ? 'booking' : people(u);
      rows.push({ key: `ao${i}`, label: a.name, sub: a.priceUnit === 'per_booking' ? undefined : `${inr(a.price)} × ${what}`, value: inr(a.total ?? a.price ?? 0) });
    });
    pricedLines.forEach((l: any, i: number) => {
      const meal = l.type === 'meal' && l.meal ? `${String(l.meal)[0].toUpperCase()}${String(l.meal).slice(1)}` : null;
      rows.push({
        key: `cl${i}`,
        label: meal ? `${meal} · Day ${l.day}` : String(l.label || '').replace(/^Day \d+ · /, '') + (l.day ? ` · Day ${l.day}` : ''),
        sub: l.units > 1 || meal ? `${inr(l.unitPrice)} × ${people(Number(l.units) || 1)}` : undefined,
        value: inr(l.total),
      });
    });
    if (livePrice.serviceFee > 0) rows.push({ key: 'sf', label: 'Service fee', sub: livePrice.serviceFeePerHead && totalTravelers > 1 ? `${inr(livePrice.serviceFeePerHead)} × ${people(totalTravelers)}` : undefined, value: inr(livePrice.serviceFee) });
    if (livePrice.coupon?.applied) rows.push({ key: 'cp', label: `Coupon ${livePrice.coupon.code}`, value: `−${inr(livePrice.coupon.discountAmount)}` });
    // GST is one charge on the whole package, never per traveller.
    if (livePrice.taxes?.gst) {
      const onMargin = livePrice.taxBasis === 'margin';
      rows.push({
        key: 'tx',
        label: `GST ${gstRate(selectedVariant)}%`,
        sub: onMargin
          ? 'On the whole package (our margin), not per person'
          : `On the whole package${livePrice.taxableValue ? ` (${inr(livePrice.taxableValue)})` : ''}, not per person`,
        value: inr(livePrice.taxes.gst),
      });
    }
    if (livePrice.taxes?.tcs) rows.push({ key: 'tcs', label: 'TCS 5%', sub: 'Tax collected on trips over ₹7 lakh', value: inr(livePrice.taxes.tcs) });
    // Once per booking, after GST.
    if (livePrice.platformFee > 0) rows.push({ key: 'pf', label: 'Platform fee', sub: 'Per booking', value: inr(livePrice.platformFee) });
    // Folded: the stay line, then one line for everything else (meals, fees, GST…).
    const shown = priceOpen ? rows : rows.slice(0, 1);
    const stayAmt = b.adults?.total || 0;
    const rest = Math.round(estimatedTotal - stayAmt);
    const restLabel = (() => {
      const keys = rows.slice(1).map((r) => r.key);
      const bits: string[] = [];
      if (keys.some((k) => /^(ch|so|se|ao|cl)/.test(k))) bits.push('Extras');
      if (keys.some((k) => /^(eb|gd|cp)$/.test(k))) bits.push('offers');
      if (keys.includes('sf') || keys.includes('pf')) bits.push('fees');
      if (keys.some((k) => k === 'tx' || k === 'tcs')) bits.push('GST');
      const s = bits.length > 1 ? `${bits.slice(0, -1).join(', ')} & ${bits[bits.length - 1]}` : bits[0] || 'Other charges';
      return s[0].toUpperCase() + s.slice(1);
    })();
    return (
      <>
        {shown.map((r) => <ReviewRow key={r.key} label={r.label} sub={r.sub} value={r.value} />)}
        {!priceOpen && rows.length > 1 && stayAmt > 0 && rest !== 0 ? (
          <Pressable onPress={() => setPriceOpen(true)} accessibilityRole="button" accessibilityLabel={`${restLabel}, ${inr(Math.abs(rest))}. Show all`}>
            <ReviewRow label={restLabel} sub="Tap to see each one" value={`${rest < 0 ? '−' : ''}${inr(Math.abs(rest))}`} />
          </Pressable>
        ) : null}
        <View style={styles.totalDivider} />
        <ReviewRow label="Total" sub={`${totalTravelers} traveller${totalTravelers === 1 ? '' : 's'} · incl. taxes & fees`} value={inr(estimatedTotal)} strong />
      </>
    );
  };

  // "Price details ⌄": opens and folds the full list.
  const priceHead = (extra?: object) => (
    <Pressable
      onPress={() => setPriceOpen((o) => !o)}
      style={styles.priceHead}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ expanded: priceOpen }}
      accessibilityLabel={priceOpen ? 'Price details. Hide the breakdown' : 'Price details. Show the full breakdown'}
    >
      <Text style={[styles.sectionTitle, extra]}>Price details</Text>
      <View style={styles.priceToggle}>
        <Text style={styles.priceToggleText}>{priceOpen ? 'Hide' : 'See all'}</Text>
        <Ionicons name={priceOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text} />
      </View>
    </Pressable>
  );

  const validateStep = (s: Step): boolean => {
    if (s === 'travelers') {
      if (!variantName) {
        Toast.show({ type: 'error', text1: 'Pick a package variant' });
        return false;
      }
      if (totalTravelers < 1) {
        Toast.show({ type: 'error', text1: 'At least one traveller required' });
        return false;
      }
      if (!startDate || !endDate) {
        Toast.show({ type: 'error', text1: fixedDates ? 'Pick a date' : 'Pick a start date' });
        return false;
      }
      if (selectedDeparture && seatsLeft(selectedDeparture) < totalTravelers) {
        const left = seatsLeft(selectedDeparture);
        Toast.show({ type: 'error', text1: `Only ${left} seat${left === 1 ? '' : 's'} left on this date`, text2: `Pick another date for ${totalTravelers} travellers` });
        return false;
      }
      if (new Date(startDate) >= new Date(endDate)) {
        Toast.show({ type: 'error', text1: 'End date must be after start' });
        return false;
      }
      if (closed) {
        Toast.show({
          type: 'error',
          text1: 'This trip is closed on that date',
          text2: closed.nextOpen ? `Pick ${fmtDepDate(closed.nextOpen)} or later` : 'Pick another date',
        });
        return false;
      }
      // Catch a start date below the operator's notice period before the user
      // walks through two more steps only to be rejected at payment.
      if (new Date(startDate) < minStartDate) {
        const notice = Number(pkg?.availability?.advanceBookingDays) || 0;
        Toast.show({
          type: 'error',
          text1: `This package needs ${notice} days' notice`,
          text2: `Earliest start: ${toLocalISODate(minStartDate)}`,
        });
        return false;
      }
      return true;
    }
    if (s === 'contact') {
      if (!name.trim()) {
        Toast.show({ type: 'error', text1: 'Name required' });
        return false;
      }
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
        Toast.show({ type: 'error', text1: 'Valid email required' });
        return false;
      }
      if (!indianPhoneOk(phone)) {
        Toast.show({ type: 'error', text1: 'Enter your 10-digit mobile number' });
        return false;
      }
      for (let i = 0; i < guestList.length; i++) {
        const issue = guestIssue(guestList[i], i);
        if (issue) {
          // Open the traveller that needs fixing so the user lands on it.
          setOpenGuest(i);
          setShownGuests((n) => Math.max(n, i + 1));
          Toast.show({ type: 'error', ...issue });
          return false;
        }
      }
      return true;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    Haptics.selectionAsync();
    setStep(step === 'travelers' ? 'contact' : 'pay');
  };

  // Back goes to the previous step; only step 1 leaves checkout. It used to
  // leave from any step, losing everything typed so far.
  const goBackStep = (): boolean => {
    if (step === 'pay') { setStep('contact'); return true; }
    if (step === 'contact') { setStep('travelers'); return true; }
    return false;
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (confirmed ? false : goBackStep()));
    return () => sub.remove();
  }); // re-registered each render so it always sees the current step

  const handlePay = async () => {
    if (!pkg) return;
    if (!agreedLegal) {
      Toast.show({ type: 'error', text1: 'Please accept the terms to continue' });
      return;
    }
    setSubmitting(true);
    try {
      // A booking is created on the first Pay tap and reused if the payment
      // sheet is closed. If the plan, travellers, dates, stay, coupon or
      // details changed since then, the old booking would charge the old
      // amount (e.g. 50% after switching to "Pay in full"), so make a new one.
      const bookingKey = JSON.stringify([
        variantId, startDate, endDate, selectedDeparture?._id || null, adults, children,
        canSplit ? plan : 'full', livePrice?.coupon?.applied ? livePrice.coupon.code : null,
        selectedAddOnPayload, name.trim(), email.trim(), phone.trim(), specialRequests.trim(), changeLines, guestList, singleRooms,
      ]);
      let currentBookingId = bookingKeyRef.current === bookingKey ? bookingId : null;

      if (!currentBookingId) {
        const createRes = await holidayPackagesAPI.createBooking({
          packageId: pkg._id,
          variantName,
          // A departure's own stored dates, as the web sends them; a flexible
          // trip's picked days.
          travelStartDate: selectedDeparture ? selectedDeparture.startDate : startDate,
          travelEndDate: selectedDeparture?.endDate ? selectedDeparture.endDate : endDate,
          // Required for fixed departures — the server decrements that
          // departure's slot count and rejects a mismatched date.
          ...(selectedDeparture ? { departureId: selectedDeparture._id } : {}),
          // The server prices off totalTravelers.{adults,children,infants} — it
          // must be an OBJECT, not a count, or every booking is priced for 1 adult.
          totalTravelers: { adults, children, infants: 0 },
          singleRooms,
          paymentPlan: canSplit ? plan : 'full',
          ...(livePrice?.coupon?.applied ? { couponCode: livePrice.coupon.code } : {}),
          customerName: name.trim(),
          customerEmail: email.trim(),
          customerPhone: fullIndianPhone(phone),
          travelers: guestList.map((g) => {
            const [firstName, ...rest] = g.name.trim().split(/\s+/);
            return {
              type: g.type,
              firstName,
              lastName: rest.join(' '),
              age: Number(g.age),
              ...(g.gender ? { gender: g.gender } : {}),
            };
          }),
          specialRequests: [
            specialRequests.trim(),
            pricedLines.length ? `Added to the trip (in the price):\n${pricedLines.map((l: any) => `• ${l.label} — ₹${Number(l.total).toLocaleString('en-IN')}`).join('\n')}` : '',
            requestOnlyLines.length ? `Requested trip changes (to confirm):\n${requestOnlyLines.map((l) => `• ${l}`).join('\n')}` : '',
          ].filter(Boolean).join('\n\n') || undefined,
          // Recorded for the team; carries no surcharge, so the price charged
          // is unchanged until they confirm.
          // The picks only; the server prices them (never an amount from here).
          ...(changeLines.length ? { customizations: JSON.parse(customKey) || undefined } : {}),
          // Ids only — the server prices each extra off the package itself.
          selectedAddOns: selectedAddOnPayload,
          // Required — server rejects the booking without these acceptances.
          acceptedLegalDocs: PACKAGE_ACCEPTANCE,
        });
        if (!createRes?.success || !createRes?.data?._id) {
          Toast.show({
            type: 'error',
            text1: 'Could not create booking',
            text2: createRes?.message,
          });
          setSubmitting(false);
          return;
        }
        currentBookingId = createRes.data._id;
        bookingKeyRef.current = bookingKey;
        rememberTravellers(
          { age: Number(guestList[0]?.age) || 0, gender: guestList[0]?.gender || '' },
          guestList.slice(1).map((g) => ({ name: g.name, age: Number(g.age) || 0, gender: g.gender })),
        ).catch(() => {});
        rememberEmail(email);
        setBookingId(currentBookingId);
        setBookingRef(createRes.data.bookingReference || null);
      }

      track('package_pay_tap', { packageId: pkg._id, plan });
      // Pay the first (due-now) installment. For "full" this is the whole amount.
      const orderRes = await holidayPackagesAPI.createPaymentOrder(currentBookingId!, { installmentNumber: 1 });
      if (!orderRes?.success || !orderRes?.data?.orderId) {
        Toast.show({
          type: 'error',
          text1: 'Payment unavailable',
          text2: orderRes?.message,
        });
        setSubmitting(false);
        return;
      }
      const { orderId, amount, currency, keyId } = orderRes.data;
      // The package create-order returns `amount` in RUPEES (installment.amount),
      // not paise like other flows — convert, or Razorpay gets the wrong amount
      // and rejects the payment.
      const amountInPaise = amount ? toPaise(amount) : toPaise(estimatedTotal);

      const result = await openCheckout({
        keyId: keyId || ENV.razorpayKeyId,
        orderId,
        amountInPaise,
        currency: currency || 'INR',
        description: pkg.title,
        prefill: { email, contact: fullIndianPhone(phone), name },
        notes: { bookingId: currentBookingId!, packageId: pkg._id },
      });

      // Backing out of the payment sheet is the traveller's choice, not an
      // error — return to the form quietly.
      if (result.status === 'cancelled') {
        setSubmitting(false);
        return;
      }
      if (result.status === 'failed') {
        Toast.show({
          type: 'error',
          text1: 'Payment failed',
          text2: result.reason,
        });
        setSubmitting(false);
        return;
      }

      // Server reads camelCase — snake_case keys are silently ignored, leaving
      // the booking unpaid after a successful charge.
      const verifyRes = await holidayPackagesAPI.verifyPayment(currentBookingId!, {
        razorpayOrderId: result.orderId,
        razorpayPaymentId: result.paymentId,
        razorpaySignature: result.signature,
        installmentNumber: 1,
      });

      if (verifyRes?.success) {
        const inst: any[] = verifyRes?.data?.payment?.installments || [];
        if (inst.length) {
          const open = inst.filter((i) => i.status !== 'paid' && i.status !== 'waived' && i.status !== 'refunded');
          setPaidInfo({
            paid: inst.filter((i) => i.status === 'paid').reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
            balance: open.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
            dueBy: open.map((i) => i.dueDate).filter(Boolean).sort()[0] || null,
          });
        }
        tripReq.reset();
        clearResumeBooking();
        track('package_booking_paid', { packageId: pkg._id, plan });
        setConfirmed(true);
      } else {
        Toast.show({
          type: 'error',
          text1: 'Verification failed',
          text2: verifyRes?.message,
        });
      }
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Something went wrong',
        text2: err?.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => { if (pkg?._id) track('package_checkout_open', { packageId: pkg._id }); }, [pkg?._id]);
  useEffect(() => { if (pkg?._id) track('package_checkout_step', { packageId: pkg._id, step }); }, [pkg?._id, step]);

  // Remember this unfinished booking so home can offer "Continue booking".
  useEffect(() => {
    if (!pkg?._id || confirmed) return;
    const v = (pkg.variants || []).find((x) => (variantId ? x._id === variantId : x.name === variantName));
    saveResumeBooking({
      packageId: pkg._id,
      title: pkg.title,
      image: headerImg || pkgImage(pkg),
      variant: v?._id || v?.name,
      variantLabel: (pkg.variants || []).length > 1 ? v?.displayName || v?.name : undefined,
      adults,
      date: startDate || undefined,
    });
  }, [pkg, variantId, variantName, adults, startDate, confirmed, headerImg]);

  // Booking needs an account: the booking, its payments and reminders are
  // tied to it, and its phone/email fill in the contact step. A deep link or
  // the "Continue booking" card can reach here signed out.
  // Trips priced by group size: each option's per-person price for this many
  // adults, from the same quote that bills it (website: resolvePrice).
  const groupRates = useGroupRates((pkg as any)?.pricing?.perPerson === false ? undefined : pkg?._id, selectedVariant, startDate || null);
  const rateAt = useRatesAt(pkg?._id, pkg?.variants || [], startDate || null, adults, groupRates.slabbed);
  const partyRate = (v?: Variant | null) => (v && groupRates.slabbed ? rateAt(v) : null) || variantPrice(v);

  if (!authLoading && isGuest(user)) {
    const q = new URLSearchParams();
    if (variantParam) q.set('variant', String(variantParam));
    if (adultsParam) q.set('adults', String(adultsParam));
    if (dateParam) q.set('date', String(dateParam));
    if (addOnsParam) q.set('addOns', String(addOnsParam));
    const back = `/packages/checkout/${encodeURIComponent(String(id))}${q.toString() ? `?${q.toString()}` : ''}`;
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <Ionicons name="person-circle-outline" size={52} color={colors.textSecondary} />
          <Text style={styles.errorTitle}>Sign in to book this trip</Text>
          <Text style={[styles.hint, { textAlign: 'center', marginBottom: 16, paddingHorizontal: 24 }]}>
            Your booking and payments are saved to your account, and your phone and email fill in your contact details.
          </Text>
          <Button
            title="Sign in"
            onPress={() => router.push({ pathname: '/(auth)/login', params: { redirectTo: back } } as any)}
            variant="primary"
            size="md"
          />
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.textSecondary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!pkg) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text style={styles.errorTitle}>Package not found</Text>
          <Button title="Browse" onPress={() => router.replace('/packages')} variant="primary" size="md" />
        </View>
      </SafeAreaView>
    );
  }

  if (confirmed) {
    const start = startDate ? new Date(`${startDate}T00:00:00`) : new Date();
    const cover = (pkg as any).images?.[0];
    return (
      <BookingSuccess
        title={pkg.title}
        image={headerImg || (cover ? normalizeImageUrl(typeof cover === 'string' ? cover : (cover as any).url) : null)}
        place={(pkg as any).destination || undefined}
        date={start}
        dateLabel={startDate ? `${fmtDepDate(startDate)}${endDate ? ` → ${fmtDepDate(endDate)}` : ''}` : 'Dates to confirm'}
        guestsLabel={`${adults} adult${adults === 1 ? '' : 's'}${children ? `, ${children} child${children === 1 ? '' : 'ren'}` : ''}`}
        // What was charged now, not the trip total (a deposit plan pays part)
        totalLabel={`₹${Math.round(paidInfo?.paid || estimatedTotal).toLocaleString('en-IN')}`}
        dueLabel={paidInfo && paidInfo.balance > 0
          ? `₹${Math.round(paidInfo.balance).toLocaleString('en-IN')} left to pay${paidInfo.dueBy ? ` by ${fmtDepDate(String(paidInfo.dueBy))}` : ' before the trip'}`
          : null}
        endDate={endDate ? new Date(`${endDate}T00:00:00`) : null}
        steps={[
          { icon: 'checkmark', title: 'Booked — payment received', sub: bookingRef ? `Reference ${bookingRef} · all details in My Bookings` : 'All details are in My Bookings' },
          ...(paidInfo && paidInfo.balance > 0
            ? [{ icon: 'wallet-outline', title: `Pay ₹${Math.round(paidInfo.balance).toLocaleString('en-IN')}${paidInfo.dueBy ? ` by ${fmtDepDate(String(paidInfo.dueBy))}` : ' before the trip'}`, sub: 'From My Bookings, in one tap' }]
            : []),
          ...(startDate ? [{ icon: 'airplane-outline', title: `Trip starts ${fmtDepDate(startDate)}`, sub: endDate && endDate !== startDate ? `Back ${fmtDepDate(endDate)}` : undefined }] : []),
        ]}
        shareLabel="Share with family"
        shareIntro={/yatra|pilgrim|darshan|temple|kashi|varanasi|ayodhya|dham/i.test(`${pkg.title} ${(pkg as any).category || ''}`) ? "We're going on a yatra! 🙏" : "We're going on a trip! 🎉"}
        bookingRef={bookingRef}
        instant
        onViewBookings={() => router.replace('/bookings?category=packages' as any)}
        onBackToActivity={() => router.replace(`/packages/${pkg._id}` as any)}
        backLabel="Back to package"
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => {
            if (goBackStep()) return;
            if (router.canGoBack()) router.back();
            else router.replace('/packages');
          }}
          style={styles.topBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Checkout</Text>
        <Text style={styles.topStep}>{`${stepIndex + 1} of 3 · ${['Date & travellers', 'Contact', 'Review & pay'][stepIndex]}`}</Text>
      </View>

      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={pageRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          onScroll={(e) => { pageY.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={32}
        >
          {/* Summary: what is being booked. The total lives in the bar below. */}
          <View style={[styles.card, styles.summary]}>
            <View style={styles.thumb}>
              {headerImg ? (
                <Image source={{ uri: headerImg }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              ) : (
                <Ionicons name="image-outline" size={22} color={colors.textTertiary} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.summaryTitle} numberOfLines={2}>{pkg.title}</Text>
              <Text style={styles.summaryMeta} numberOfLines={1}>
                {[
                  pkg.duration?.nights ? `${pkg.duration.nights}N/${pkg.duration?.days}D` : `${pkg.duration?.days || 0} days`,
                  `${totalTravelers} traveller${totalTravelers === 1 ? '' : 's'}`,
                  startDate ? fmtDepDate(startDate) : '',
                ].filter(Boolean).join(' · ')}
              </Text>
              {selectedVariant && (pkg.variants || []).length > 1 ? (
                <Text style={styles.summaryMeta} numberOfLines={1}>{optionLabel(selectedVariant, pkg.variants!)}</Text>
              ) : null}
            </View>
          </View>

          {step === 'travelers' && (
            <>
              {pkg.variants && pkg.variants.length > 1 && selectedVariant && !showStays ? (
                <View style={styles.section}>
                  <View style={styles.stayRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stayKicker}>Your stay</Text>
                      <Text style={styles.stayName}>{optionLabel(selectedVariant, pkg.variants)}</Text>
                      <Text style={styles.variantHint}>
                        {selectedVariant.pricing?.isOnRequest ? 'Price on request' : `₹${partyRate(selectedVariant).toLocaleString('en-IN')} per person${groupRates.slabbed ? ` for ${adults}` : ''}`}
                      </Text>
                    </View>
                    {pkg.variants.length > 1 ? (
                      <TouchableOpacity onPress={() => setShowStays(true)} style={styles.changeBtn} accessibilityRole="button" accessibilityLabel="Change stay">
                        <Text style={styles.changeText}>Change</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              ) : pkg.variants && pkg.variants.length > 1 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{pkg.variants.length > 1 ? 'Choose your stay' : 'Your stay'}</Text>
                  {sharedBasis(pkg.variants) ? (
                    <Text style={[styles.variantHint, { marginTop: -8, marginBottom: 2 }]}>Prices {sharedBasis(pkg.variants)}</Text>
                  ) : null}
                  {pkg.variants.map((v) => {
                    const active = v._id ? variantId === v._id : variantName === v.name;
                    return (
                      <TouchableOpacity
                        key={v._id || v.name}
                        style={[styles.variantCard, active && styles.variantCardActive]}
                        onPress={() => {
                          setVariantName(v.name);
                          setVariantId(v._id || null);
                          setShowStays(false);
                          Haptics.selectionAsync();
                        }}
                        activeOpacity={0.85}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.variantName}>{optionLabel(v, pkg.variants!)}</Text>
                          {(v.highlights?.length || v.inclusions?.length) ? (
                            <Text style={styles.variantHint} numberOfLines={2}>
                              {(v.highlights || v.inclusions || []).slice(0, 3).join(' · ')}
                            </Text>
                          ) : null}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          {v.pricing?.isOnRequest ? (
                            <Text style={styles.variantPrice}>On request</Text>
                          ) : (
                            <>
                              <Text style={styles.variantPrice}>₹{partyRate(v).toLocaleString('en-IN')}</Text>
                              <Text style={styles.variantHint}>per person</Text>
                            </>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              {/* When — a row of date chips for a group departure, or one start
                  date for a flexible trip (the end follows from the nights). */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{fixedDates ? 'Pick a date' : 'When do you start?'}</Text>
                {fixedDates ? (
                  bookableDepartures.length > 0 ? (
                    <>
                                            <ScrollView
                        ref={dateRowRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.dateChips}
                        onContentSizeChange={() => {
                          // A date carried in from the yatra card or trip page may be
                          // far along the row: bring it into view once.
                          if (dateScrolled.current || !startDate) return;
                          const i = bookableDepartures.findIndex((d) => indiaDay(d.startDate) === startDate);
                          if (i > 2) dateRowRef.current?.scrollTo({ x: (i - 1) * 72, animated: false });
                          dateScrolled.current = true;
                        }}
                      >
                        {bookableDepartures.map((d) => {
                          const iso = indiaDay(d.startDate);
                          const on = startDate === iso;
                          const left = seatsLeft(d);
                          // Fewer seats than the group: shown, but it can't be picked.
                          const tooFew = left < totalTravelers;
                          const pp = depPrice(d);
                          const cheapest = pricesVary && pp != null && pp === minDepPrice;
                          const dt = new Date(`${iso}T00:00:00`);
                          const wk = dt.toLocaleDateString('en-IN', { weekday: 'short' });
                          const mon = dt.toLocaleDateString('en-IN', { month: 'short' });
                          return (
                            <TouchableOpacity
                              key={d._id}
                              onPress={() => {
                                if (tooFew) {
                                  Toast.show({
                                    type: 'info',
                                    text1: `Only ${left} seat${left === 1 ? '' : 's'} left on ${dt.getDate()} ${mon}`,
                                    text2: `Not enough for ${totalTravelers} travellers. Pick another date.`,
                                  });
                                  return;
                                }
                                setStartDate(iso);
                                setEndDate(indiaDay(d.endDate));
                                track('package_date_pick', { packageId: pkg._id, date: iso });
                              }}
                              activeOpacity={0.8}
                              style={[styles.dateChip, on && styles.dateChipOn, tooFew && !on && styles.dateChipFull]}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: on }}
                              accessibilityLabel={`${wk} ${dt.getDate()} ${mon}${left <= 10 ? `, ${left} seats left` : ''}`}
                            >
                              <Text style={[styles.dateChipSmall, on && styles.dateChipTextOn]}>{wk}</Text>
                              <Text style={[styles.dateChipDay, on && styles.dateChipTextOn]}>{dt.getDate()}</Text>
                              <Text style={[styles.dateChipSmall, on && styles.dateChipTextOn]}>{mon}</Text>
                              {/* A date's own per-person rate, only when dates differ. */}
                              {pricesVary && pp != null ? (
                                <Text style={[styles.dateChipPrice, on && styles.dateChipTextOn, cheapest && !on && { color: '#15803D' }]}>₹{pp.toLocaleString('en-IN')}</Text>
                              ) : null}
                              {/* Only a real, low count is worth saying. */}
                              {left <= 10 ? (
                                <Text style={[styles.dateChipLeft, on && styles.dateChipTextOn]}>{left} left</Text>
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                      <Text style={styles.hint}>
                        {selectedDeparture
                          ? `${fmtDepDate(indiaDay(selectedDeparture.startDate))}${selectedDeparture.endDate ? ` → ${fmtDepDate(indiaDay(selectedDeparture.endDate))}` : ''} · group departure`
                          : 'Group departure — it runs only on these dates.'}
                      </Text>
                    </>
                  ) : (
                    null
                  )
                ) : (
                  <>
                    <DateField
                      label="Start date"
                      value={startDate}
                      onChange={handleStartDateChange}
                      placeholder="Select start date"
                      minimumDate={minStartDate}
                    />
                    {closed ? (
                      <View style={styles.closedBox}>
                        <Ionicons name="calendar-clear-outline" size={18} color="#B91C1C" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.closedTitle}>Not open on {fmtDepDate(startDate)}</Text>
                          <Text style={styles.closedText}>{closed.reason}</Text>
                          {closed.nextOpen ? (
                            <TouchableOpacity
                              onPress={() => handleStartDateChange(closed.nextOpen!)}
                              style={styles.closedBtn}
                              accessibilityRole="button"
                            >
                              <Text style={styles.closedBtnText}>Start {fmtDepDate(closed.nextOpen)} instead</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </View>
                    ) : null}
                    {fixedLength ? (
                      <Text style={styles.hint}>
                        {startDate && endDate
                          ? `Ends ${fmtDepDate(endDate)} · ${pkg?.duration?.nights} night${Number(pkg?.duration?.nights) === 1 ? '' : 's'}`
                          : `${pkg?.duration?.nights}-night trip — the end date follows your start date.`}
                      </Text>
                    ) : (
                      <>
                        <DateField
                          label="End date"
                          value={endDate}
                          onChange={setEndDate}
                          placeholder="Select end date"
                          minimumDate={startDate ? new Date(startDate) : minStartDate}
                        />
                        <Text style={styles.hint}>Dates can be flexible — the operator will confirm based on availability.</Text>
                      </>
                    )}
                  </>
                )}
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Travellers</Text>
                <CounterRow
                  label="Adults"
                  sublabel="13+ years"
                  value={adults}
                  min={1}
                  max={20}
                  onChange={setAdults}
                />
                <CounterRow
                  label="Children"
                  sublabel="2–12 years"
                  value={children}
                  min={0}
                  max={10}
                  onChange={setChildren}
                />
              </View>

              {singleSupplement > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Rooms</Text>
                  <Text style={[styles.hint, { marginTop: -4 }]}>
                    Rooms are shared as the stay says. Want a room to yourself? A single room adds {inr(singleSupplement)}.
                  </Text>
                  <CounterRow
                    label="Single rooms"
                    sublabel={singleRooms ? `+${inr(singleSupplement * singleRooms)} in all` : `+${inr(singleSupplement)} each`}
                    value={singleRooms}
                    min={0}
                    max={adults}
                    onChange={setSingleRooms}
                  />
                </View>
              ) : null}

              {/* Optional extras — the server prices each one; the total above updates. */}
              {activeAddOns(pkg.addOns).filter(isSelectableAddOn).length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Add extras</Text>
                  {activeAddOns(pkg.addOns).filter(isSelectableAddOn).map((a) => {
                    const on = selectedAddOnIds.includes(a._id!);
                    return (
                      <React.Fragment key={a._id}>
                      <TouchableOpacity
                        style={[styles.variantCard, on && styles.variantCardActive]}
                        onPress={() => toggleAddOn(a._id!)}
                        activeOpacity={0.85}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                      >
                        <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.bk.ink : colors.textTertiary} style={{ marginRight: 10 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.variantName}>{a.name}</Text>
                          {a.description ? (
                            <Text style={styles.variantHint} numberOfLines={2}>{a.description}</Text>
                          ) : null}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.variantPrice}>+₹{Number(a.price).toLocaleString('en-IN')}</Text>
                          <Text style={styles.variantHint}>{addOnUnitLabel(a.priceUnit).replace(/^\s*\/\s*/, 'per ')}</Text>
                        </View>
                      </TouchableOpacity>
                      {/* Ticked: always ask how many couples (1 by default). */}
                      {on && a.priceUnit === 'per_couple' ? (() => {
                        const max = maxCouples(totalTravelers);
                        const n = Math.min(couplesFor[a._id!] || 1, max);
                        return (
                          <View style={styles.couplesBox}>
                            <CounterRow
                              label="How many couples?"
                              sublabel={`₹${Number(a.price).toLocaleString('en-IN')} × ${n} = ₹${(Number(a.price) * n).toLocaleString('en-IN')}${n >= max ? ' · more couples need more travellers' : ''}`}
                              value={n}
                              min={1}
                              max={max}
                              onChange={(v: number) => setCouplesFor((c) => ({ ...c, [a._id!]: v }))}
                            />
                          </View>
                        );
                      })() : null}
                      </React.Fragment>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.section}>
                {priceHead()}
                <View style={{ gap: 2 }}>{priceDetails()}</View>
              </View>
            </>
          )}

          {step === 'contact' && (
            <>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Contact details</Text>
              {fromAccount ? (
                <Text style={[styles.hint, { marginTop: -4, marginBottom: 8 }]}>
                  Filled in from your account. Change them if someone else is the lead traveller.
                </Text>
              ) : null}
              <TextInput label="Full name" value={name} onChangeText={setName} placeholder="Your name" />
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
                onChangeText={(t: string) => setPhone(indianPhoneInput(t))}
                placeholder="10-digit mobile number"
                keyboardType="phone-pad"
                autoComplete="tel-national"
                textContentType="telephoneNumber"
                leftIcon={phone.startsWith('+') ? undefined : <Text style={styles.phoneCode}>+91</Text>}
              />
              <TextInput
                label="Special requests (optional)"
                value={specialRequests}
                onChangeText={setSpecialRequests}
                placeholder="Wheelchair access, dietary preferences..."
                multiline
                numberOfLines={3}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Traveller details</Text>
              <Text style={[styles.hint, { marginTop: -4 }]}>
                Name and age for each of the {totalTravelers} traveller{totalTravelers === 1 ? '' : 's'}, as on their ID.
              </Text>
              {guestList.slice(0, Math.min(totalTravelers, Math.max(shownGuests, openGuest + 1))).map((g, i) => {
                const typeLabel = `${g.type === 'adult' ? 'Adult' : 'Child (2–12)'}${i === 0 ? ' · contact person' : ''}`;
                if (i !== openGuest) {
                  const done = !guestIssue(g, i);
                  const gender = GENDERS.find((o) => o.key === g.gender)?.label;
                  const summary = done
                    ? [g.name.trim(), `${g.age} yrs`, gender].filter(Boolean).join(' · ')
                    : `${typeLabel} · details missing`;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[styles.guestFolded, i > 0 && styles.guestCardSep]}
                      onPress={() => { Haptics.selectionAsync(); setOpenGuest(i); }}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit traveller ${i + 1}`}
                    >
                      <Ionicons
                        name={done ? 'checkmark-circle' : 'alert-circle-outline'}
                        size={20}
                        color={done ? colors.success : colors.textTertiary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.guestTitle}>Traveller {i + 1}</Text>
                        <Text style={styles.guestType} numberOfLines={1}>{summary}</Text>
                      </View>
                      <Text style={styles.guestEdit}>Edit</Text>
                    </TouchableOpacity>
                  );
                }
                return (
                <View key={i} style={[styles.guestCard, i > 0 && styles.guestCardSep]}>
                  <Text style={styles.guestTitle}>
                    Traveller {i + 1}
                    <Text style={styles.guestType}>
                      {'  ·  '}{typeLabel}
                    </Text>
                  </Text>
                  {i > 0 && !g.name.trim() ? (() => {
                    const used = new Set(guestList.map((x) => x.name.trim().toLowerCase()));
                    const options = savedPeople.filter((p) => !used.has(p.name.toLowerCase()));
                    return options.length ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.savedRow}>
                        {options.map((p) => (
                          <TouchableOpacity
                            key={p.name}
                            style={styles.savedChip}
                            onPress={() => setGuest(i, { name: p.name, age: String(ageNow(p)), gender: p.gender || '' })}
                            accessibilityRole="button"
                            accessibilityLabel={`Fill in ${p.name}`}
                          >
                            <Ionicons name="person-add-outline" size={14} color={colors.text} />
                            <Text style={styles.savedChipText}>{p.name} · {ageNow(p)}</Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    ) : null;
                  })() : null}
                  {i === 0 ? (
                    <Text style={styles.guestLeadName}>{name.trim() || 'Add your name above'}</Text>
                  ) : (
                    <TextInput
                      label="Full name"
                      value={g.name}
                      onChangeText={(t: string) => setGuest(i, { name: t })}
                      placeholder="As on ID"
                    />
                  )}
                  <View style={styles.guestRow}>
                    <View style={{ width: 96 }}>
                      <TextInput
                        label="Age"
                        value={g.age}
                        onChangeText={(t: string) => setGuest(i, { age: t.replace(/\D/g, '').slice(0, 3) })}
                        // Android autofill took the age for a phone box and
                        // dropped the phone's first digits into it.
                        autoComplete="off"
                        importantForAutofill="no"
                        placeholder={g.type === 'adult' ? '13+' : '2–12'}
                        keyboardType="number-pad"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.guestLabel}>Gender (optional)</Text>
                      <View style={styles.genderRow}>
                        {GENDERS.map((o) => {
                          const on = g.gender === o.key;
                          return (
                            <TouchableOpacity
                              key={o.key}
                              style={[styles.genderChip, on && styles.dateChipOn]}
                              onPress={() => setGuest(i, { gender: on ? '' : o.key })}
                              accessibilityRole="button"
                              accessibilityState={{ selected: on }}
                            >
                              <Text style={[styles.genderText, on && styles.dateChipTextOn]}>{o.label}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                </View>
                );
              })}
              {(() => {
                const shown = Math.min(totalTravelers, Math.max(shownGuests, openGuest + 1));
                if (shown >= totalTravelers) return null;
                const nextType = shown < adults ? 'Adult' : 'Child';
                return (
                  <TouchableOpacity
                    style={styles.addGuestBtn}
                    onPress={() => {
                      // Finish the open card before starting the next one.
                      const cur = openGuest >= 0 && openGuest < shown ? guestIssue(guestList[openGuest], openGuest) : null;
                      if (cur) { Toast.show({ type: 'error', ...cur }); return; }
                      Haptics.selectionAsync();
                      setShownGuests(shown + 1);
                      setOpenGuest(shown);
                    }}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add" size={18} color={colors.text} />
                    <Text style={styles.addGuestText}>Add traveller {shown + 1} · {nextType}</Text>
                    <Text style={styles.addGuestCount}>{shown} of {totalTravelers}</Text>
                  </TouchableOpacity>
                );
              })()}
            </View>
            </>
          )}

          {step === 'pay' && (
            <View style={styles.sectionPlain}>
              <Text style={styles.sectionTitle}>Review & pay</Text>
              <Card style={styles.review}>
                {selectedVariant && (pkg.variants || []).length > 1 ? <ReviewRow label="Stay" value={optionLabel(selectedVariant, pkg.variants!)} /> : null}
                <ReviewRow label="Travellers" value={`${adults} adult${adults === 1 ? '' : 's'}${children ? ` · ${children} child${children === 1 ? '' : 'ren'}` : ''}`} />
                <ReviewRow label="Travel" value={startDate ? `${fmtDepDate(startDate)}${endDate ? ` → ${fmtDepDate(endDate)}` : ''}` : ''} />
                <ReviewRow
                  label="Names"
                  value={guestList.map((g) => `${g.name.trim()}${g.age ? ` (${g.age})` : ''}`).join(', ')}
                />
                <ReviewRow label="Contact" value={`${name} · ${fullIndianPhone(phone)}`} />
                <ReviewRow label="Email" value={email} />
              </Card>

              {requestOnlyLines.length > 0 && (
                <Card style={[styles.review, styles.changesCard]}>
                  <Text style={styles.changesTitle}>Requested changes ({requestOnlyLines.length})</Text>
                  {requestOnlyLines.map((l) => (
                    <Text key={l} style={styles.changesLine}>• {l}</Text>
                  ))}
                  <Text style={styles.changesNote}>
                    Our team confirms these, and any change in price, before you travel. They are not added to today's payment.
                  </Text>
                </Card>
              )}

              {/* Server-authoritative price breakdown */}
              <Card style={styles.review}>
                {priceHead({ marginBottom: 4 })}
                {priceDetails()}
              </Card>

              {/* Promo code */}
              <View style={styles.couponRow}>
                <Ionicons name="pricetag-outline" size={18} color={colors.textSecondary} />
                <RNTextInput
                  value={couponInput}
                  onChangeText={(t) => setCouponInput(t.toUpperCase())}
                  placeholder="Have a coupon code?"
                  placeholderTextColor={colors.textTertiary}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={styles.couponInput}
                  editable={!livePrice?.coupon?.applied}
                />
                {livePrice?.coupon?.applied ? (
                  <TouchableOpacity onPress={() => { setCouponCode(''); setCouponInput(''); }} hitSlop={8}>
                    <Text style={styles.couponAction}>Remove</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={() => setCouponCode(couponInput.trim())} disabled={!couponInput.trim()} hitSlop={8}>
                    <Text style={[styles.couponAction, !couponInput.trim() && { opacity: 0.4 }]}>Apply</Text>
                  </TouchableOpacity>
                )}
              </View>
              {livePrice?.coupon ? (
                <Text style={[styles.hint, { color: livePrice.coupon.applied ? '#16a34a' : '#dc2626', marginTop: 4 }]}>
                  {livePrice.coupon.applied
                    ? `${livePrice.coupon.code} applied: you save ₹${Number(livePrice.coupon.discountAmount).toLocaleString('en-IN')}`
                    : livePrice.coupon.reason || 'This code can\'t be used here'}
                </Text>
              ) : couponCode && !pricing && livePrice ? (
                // Server answered without a coupon result (older server): say so
                // instead of leaving the code sitting there silently.
                <Text style={[styles.hint, { color: '#dc2626', marginTop: 4 }]}>
                  This code can't be used here
                </Text>
              ) : null}

              {/* Payment plan: the website's three plans. */}
              {canSplit ? (
                <View style={{ gap: 8, marginTop: spacing.md }}>
                  <View>
                    <Text style={styles.sectionTitle}>Choose payment plan</Text>
                    <Text style={styles.hint}>Pick a plan that fits your budget. All options are interest-free.</Text>
                  </View>
                  {PLANS.map((p) => {
                    const on = plan === p.key;
                    const now = firstPart(estimatedTotal, p.key);
                    return (
                      <TouchableOpacity
                        key={p.key}
                        onPress={() => setPlan(p.key)}
                        activeOpacity={0.85}
                        style={[styles.planRow, on && styles.planRowOn]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                      >
                        <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.planTitleRow}>
                            <Text style={styles.planTitle}>{p.label}</Text>
                            {p.badge ? <Text style={styles.planBadge}>{p.badge}</Text> : null}
                          </View>
                          <Text style={styles.hint}>{p.desc}</Text>
                          <Text style={styles.planSplits}>{p.splits}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.planNow}>₹{now.toLocaleString('en-IN')}</Text>
                          <Text style={styles.hint}>now</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              {/* Payment schedule from the server, as on the website. */}
              {canSplit && plan !== 'full' && Array.isArray(livePrice?.installments) && livePrice.installments.length > 1 ? (
                <Card style={[styles.review, { marginTop: spacing.md }]}>
                  <View style={styles.termsHead}>
                    <Ionicons name="calendar-outline" size={16} color={colors.text} />
                    <Text style={styles.sectionTitle}>Payment schedule</Text>
                  </View>
                  {livePrice.installments.map((inst: any, idx: number) => {
                    const first = inst.installmentNumber === 1;
                    return (
                      <View key={idx} style={styles.schedRow}>
                        <View style={[styles.schedNum, first && styles.schedNumOn]}>
                          <Text style={[styles.schedNumText, first && { color: colors.bk.fg }]}>{inst.installmentNumber}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.schedWhen}>
                            {first ? 'Due now' : new Date(inst.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                          </Text>
                          <Text style={styles.hint}>{first ? 'Pay to confirm booking' : 'Reminder sent 3 days before'}</Text>
                        </View>
                        <Text style={styles.schedAmt}>₹{Math.round(Number(inst.amount) || 0).toLocaleString('en-IN')}</Text>
                      </View>
                    );
                  })}
                </Card>
              ) : null}

              {/* Cancellation terms, as on the website: shown before Pay,
                  and only from the package's own rules. */}
              {(() => {
                const policy = (pkg as any).cancellationPolicy;
                const rules = [...(policy?.rules || [])].sort((x: any, y: any) => (y.daysBeforeTravel ?? 0) - (x.daysBeforeTravel ?? 0));
                if (!rules.length && !policy?.description) return null;
                const strict = policy?.type === 'strict' || policy?.type === 'non_refundable';
                return (
                  <Card style={styles.review}>
                    <View style={styles.termsHead}>
                      <Ionicons name={strict ? 'warning-outline' : 'shield-checkmark-outline'} size={17} color={strict ? '#d97706' : '#059669'} />
                      <Text style={styles.sectionTitle}>Cancellation terms</Text>
                    </View>
                    {rules.map((r: any, i: number) => {
                      // A rule covers its own days up to the day before the
                      // rule above it (15 / 7 / 0 → 15+, 7–14, 0–6).
                      const prev = rules[i - 1];
                      const lo = r.daysBeforeTravel ?? 0;
                      const hi = prev ? (prev.daysBeforeTravel ?? 0) - 1 : null;
                      const label = hi == null ? `${lo}+ days before` : hi <= lo ? `${lo} day${lo === 1 ? '' : 's'} before` : `${lo}–${hi} days before`;
                      const none = (r.refundPercent ?? 0) === 0;
                      return (
                        <View key={i} style={styles.termsRow}>
                          <Text style={styles.termsWhen}>{label} departure</Text>
                          <Text style={[styles.termsPct, none && { color: '#dc2626' }]}>{none ? 'No refund' : `${r.refundPercent}% refunded`}</Text>
                        </View>
                      );
                    })}
                    {rules.length && (rules[rules.length - 1].daysBeforeTravel ?? 0) > 0 ? (
                      <View style={styles.termsRow}>
                        <Text style={styles.termsWhen}>Under {rules[rules.length - 1].daysBeforeTravel} days, or no-show</Text>
                        <Text style={[styles.termsPct, { color: '#dc2626' }]}>No refund</Text>
                      </View>
                    ) : null}
                    {rules.length ? (
                      <Text style={[styles.hint, { marginTop: 6 }]}>
                        Refunds are on the amount paid, less the ₹{PLATFORM_FEE} platform fee, and go back automatically to your
                        original payment method (usually 5–7 working days).
                      </Text>
                    ) : null}
                    {policy?.description ? <Text style={[styles.hint, { marginTop: 6 }]}>{policy.description}</Text> : null}
                  </Card>
                );
              })()}

              {/* How you'll pay: Razorpay's window collects the details. */}
              <Card style={[styles.review, { marginTop: spacing.md }]}>
                <View style={styles.termsHead}>
                  <Ionicons name="lock-closed-outline" size={16} color={colors.text} />
                  <Text style={styles.sectionTitle}>How you'll pay</Text>
                </View>
                <Text style={styles.hint}>Tap Pay and choose UPI, card, net banking, EMI or a wallet in Razorpay's secure window.</Text>
                <View style={styles.payChips}>
                  {['UPI', 'GPay', 'PhonePe', 'Visa', 'Mastercard', 'RuPay', 'Net banking', 'EMI'].map((m) => (
                    <View key={m} style={styles.payChip}><Text style={styles.payChipText}>{m}</Text></View>
                  ))}
                </View>
                <View style={styles.trustRow}>
                  <Ionicons name="shield-checkmark" size={15} color="#16a34a" />
                  <Text style={styles.hint}>256-bit SSL · PCI DSS secure payments</Text>
                </View>
              </Card>

              <Text style={styles.hint}>
                {payNow < estimatedTotal
                  ? `You'll pay ₹${payNow.toLocaleString('en-IN')} now and the rest (₹${(estimatedTotal - payNow).toLocaleString('en-IN')}) later, no interest. Total ₹${estimatedTotal.toLocaleString('en-IN')} incl. taxes.`
                  : `You'll be charged ₹${estimatedTotal.toLocaleString('en-IN')} now, including taxes.`}
                {' '}Any extras you requested are confirmed by our team before you travel.
              </Text>

              {/* Legal acceptance — required by the server before booking */}
              <TouchableOpacity
                style={styles.legalRow}
                activeOpacity={0.7}
                onPress={() => setAgreedLegal((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: agreedLegal }}
              >
                <View style={[styles.checkbox, agreedLegal && styles.checkboxOn]}>
                  {agreedLegal && <Ionicons name="checkmark" size={14} color={colors.bk.fg} />}
                </View>
                <Text style={styles.legalText}>
                  I agree to the{' '}
                  {PACKAGE_LEGAL_DOCS.map((d, i) => (
                    <Text key={d.slug}>
                      {/* Tappable: the terms have to be readable before agreeing. */}
                      <Text style={styles.legalLink} onPress={() => openInApp(`${SITE_URL}${d.href}`)}>{d.title}</Text>
                      {i < PACKAGE_LEGAL_DOCS.length - 1 ? (i === PACKAGE_LEGAL_DOCS.length - 2 ? ' & ' : ', ') : ''}
                    </Text>
                  ))}
                  .
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
        {/* While typing, the full bar is hidden (below), so Continue rides
            just above the keyboard: inside the KeyboardAvoidingView, in the
            flow, so the list shrinks to make room rather than hiding a field. */}
        {keyboardUp && step !== 'pay' ? (
          <View style={styles.kbBar}>
            <TouchableOpacity
              onPress={() => { Keyboard.dismiss(); handleNext(); }}
              style={styles.kbBtn}
              accessibilityRole="button"
              accessibilityLabel="Continue"
            >
              <Text style={styles.kbBtnText}>Continue</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.bk.fg} />
            </TouchableOpacity>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      {/* Footer sits OUTSIDE the KeyboardAvoidingView: it is absolutely
          positioned at bottom:0, so while it was inside, behavior="height"
          shrank the container and the bar rode up onto the phone field.
          Hidden while typing (the slim Continue above takes its place). */}
      {keyboardUp ? null : (
        <CheckoutBar
          amount={`₹${(step === 'pay' ? payNow : estimatedTotal).toLocaleString('en-IN')}`}
          line={
            step === 'pay' && payNow < estimatedTotal
              ? (() => {
                  // "₹5,404 now · ₹5,404 by 10 Dec": what's left and when, from
                  // the server's schedule; the total if it has none.
                  const rest = Array.isArray(livePrice?.installments) ? livePrice.installments.filter((i: any) => i.installmentNumber > 1) : [];
                  const last = rest[rest.length - 1];
                  const left = estimatedTotal - payNow;
                  if (!last?.dueDate || left <= 0) return `now · ₹${estimatedTotal.toLocaleString('en-IN')} in total`;
                  const by = new Date(last.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
                  return `now · ₹${left.toLocaleString('en-IN')} later, by ${by}`;
                })()
              : `${totalTravelers} traveller${totalTravelers === 1 ? '' : 's'}${startDate ? ` · ${fmtDepDate(startDate)}` : ''}`
          }
          hint={pricing ? 'Updating price…' : livePrice ? 'incl. taxes & fees' : 'estimate'}
          title={step === 'pay' ? `Pay ₹${payNow.toLocaleString('en-IN')}` : 'Continue'}
          icon={step === 'pay' ? 'lock-closed' : 'arrow-forward'}
          onPress={step === 'pay' ? handlePay : handleNext}
          // Tappable without the terms ticked: handlePay explains what's missing.
          loading={submitting}
          barBg={colors.cardBg}
        />
      )}
    </SafeAreaView>
  );
}

function CounterRow({
  label,
  sublabel,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  sublabel?: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const colors = useMemo(() => ({
    ...baseColors, ...themeColors, isDark: isDarkMode,
    // Same page/card grounds and Book colour as the monuments checkout.
    pageBg: isDarkMode ? themeColors.background : '#F5F5F0',
    cardBg: isDarkMode ? themeColors.surface : '#FFFFFF',
    bk: bookColors(isDarkMode),
  }), [themeColors, isDarkMode]);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.counterRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.counterLabel}>{label}</Text>
        {sublabel ? <Text style={styles.counterSub}>{sublabel}</Text> : null}
      </View>
      <View style={styles.counterControls}>
        <TouchableOpacity
          onPress={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          style={[styles.counterBtn, value <= min && { opacity: 0.4 }]}
        >
          <Ionicons name="remove" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.counterValue}>{value}</Text>
        <TouchableOpacity
          onPress={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          style={[styles.counterBtn, value >= max && { opacity: 0.4 }]}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function ReviewRow({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  const { themeColors, isDarkMode } = useTheme();
  const colors = useMemo(() => ({
    ...baseColors, ...themeColors, isDark: isDarkMode,
    // Same page/card grounds and Book colour as the monuments checkout.
    pageBg: isDarkMode ? themeColors.background : '#F5F5F0',
    cardBg: isDarkMode ? themeColors.surface : '#FFFFFF',
    bk: bookColors(isDarkMode),
  }), [themeColors, isDarkMode]);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (!value) return null;
  return (
    <View style={styles.reviewRow}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.reviewLabel, strong && styles.reviewStrong]}>{label}</Text>
        {sub ? <Text style={styles.reviewSub}>{sub}</Text> : null}
      </View>
      <Text style={[styles.reviewValue, strong && styles.reviewStrongValue]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

type ThemeTokens = ReturnType<typeof useTheme>['themeColors'];
type ThemedColors = Omit<typeof baseColors, keyof ThemeTokens> & ThemeTokens & { isDark: boolean; pageBg: string; cardBg: string; bk: ReturnType<typeof bookColors> };
const makeStyles = (colors: ThemedColors) => StyleSheet.create({
  couponRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4, marginTop: spacing.md, backgroundColor: colors.cardBg },
  couponInput: { flex: 1, fontSize: fontSize.md, fontWeight: '700', color: colors.text, paddingVertical: 10, letterSpacing: 1 },
  couponAction: { color: colors.bk.ink, fontFamily: fonts.bold, fontSize: fontSize.md },
  termsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  termsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  termsWhen: { flex: 1, fontSize: 13.5, color: colors.textSecondary, fontFamily: fonts.medium },
  termsPct: { fontSize: 13.5, color: colors.text, fontFamily: fonts.bold },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  planBadge: { fontSize: 10, fontFamily: fonts.bold, color: '#15803d', backgroundColor: '#dcfce7', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden', textTransform: 'uppercase', letterSpacing: 0.5 },
  planSplits: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.textSecondary, marginTop: 4 },
  schedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  schedNum: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  schedNumOn: { backgroundColor: colors.bk.bg, borderColor: colors.bk.bg },
  schedNumText: { fontSize: 12, fontFamily: fonts.bold, color: colors.text },
  schedWhen: { fontSize: 14, fontFamily: fonts.semibold, color: colors.text },
  schedAmt: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },
  payChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  payChip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  payChipText: { fontSize: 11.5, lineHeight: 15, fontFamily: fonts.semibold, color: colors.text },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 14, backgroundColor: colors.cardBg },
  planRowOn: { borderColor: colors.bk.border, backgroundColor: colors.bk.tint },
  planTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold, color: colors.text },
  planNow: { fontSize: fontSize.md, fontWeight: '900', color: colors.text },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.bk.ink },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bk.ink },
  container: { flex: 1, backgroundColor: colors.pageBg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  errorTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.pageBg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  topBarTitle: { flex: 1, fontSize: 17, fontFamily: fonts.extrabold, color: colors.text, marginLeft: 4 },
  scroll: { padding: 16, paddingBottom: 32 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 0, padding: 14 },
  summaryTitle: { fontSize: 16, fontFamily: fonts.extrabold, color: colors.text },
  summaryMeta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },

  card: { backgroundColor: colors.cardBg, borderRadius: 20 },
  thumb: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.isDark ? '#1F2937' : '#E5E7EB' },
  topBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dateChips: { gap: 8, paddingVertical: 2 },
  dateChip: {
    width: 64, alignItems: 'center', paddingVertical: 10, borderRadius: 14, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.cardBg,
  },
  dateChipOn: { backgroundColor: colors.bk.bg, borderColor: colors.bk.bg },
  dateChipSmall: { fontSize: 12, color: colors.textSecondary },
  dateChipDay: { fontSize: 20, fontFamily: fonts.bold, color: colors.text, marginVertical: 1 },
  dateChipPrice: { fontSize: 11.5, fontFamily: fonts.bold, marginTop: 3, color: '#57534E' },
  dateChipLeft: { fontSize: 10, fontFamily: fonts.semibold, color: '#b45309', marginTop: 2 },
  dateChipTextOn: { color: colors.bk.fg },
  topStep: { fontSize: 13, fontFamily: fonts.semibold, color: colors.textTertiary, marginRight: 8 },
  sectionPlain: { marginTop: 14, gap: 12 },
  guestCard: { gap: 8 },
  couplesBox: { marginTop: -4, paddingHorizontal: 4 },
  savedRow: { gap: 8, paddingVertical: 2 },
  savedChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  savedChipText: { fontSize: fontSize.sm, fontFamily: fonts.medium, color: colors.text },
  dateChipFull: { opacity: 0.45 },
  guestCardSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 14 },
  guestTitle: { fontSize: fontSize.md, fontFamily: fonts.bold, color: colors.text },
  guestType: { fontSize: fontSize.sm, fontFamily: fonts.medium, color: colors.textSecondary },
  guestFolded: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  guestEdit: { fontSize: fontSize.sm, fontFamily: fonts.bold, color: colors.text, textDecorationLine: 'underline' },
  addGuestBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, marginTop: 4 },
  addGuestText: { flex: 1, fontSize: fontSize.md, fontFamily: fonts.semibold, color: colors.text },
  addGuestCount: { fontSize: fontSize.sm, color: colors.textTertiary },
  guestLeadName: { fontSize: fontSize.md, color: colors.textSecondary },
  guestRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  guestLabel: { fontSize: fontSize.sm, fontFamily: fonts.medium, color: colors.text, marginBottom: 8 },
  genderRow: { flexDirection: 'row', gap: 6 },
  genderChip: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  genderText: { fontSize: fontSize.sm, fontFamily: fonts.medium, color: colors.text },
  section: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 18, marginTop: 14, gap: 12 },
  sectionTitle: { fontSize: 16, fontFamily: fonts.extrabold, color: colors.text },

  variantCard: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.cardBg, gap: spacing.md },
  variantCardActive: { borderColor: colors.bk.border, backgroundColor: colors.bk.tint },
  variantName: { fontSize: 15, fontFamily: fonts.bold, color: colors.text },
  variantHint: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
  variantPrice: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.text },

  counterRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  counterLabel: { fontSize: 15, fontFamily: fonts.semibold, color: colors.text },
  counterSub: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
  counterControls: { flexDirection: 'row', alignItems: 'center' },
  counterBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.border },
  counterValue: { width: 34, textAlign: 'center', fontSize: 16, fontFamily: fonts.bold, color: colors.text },

  hint: { fontSize: fontSize.sm, color: colors.textTertiary, lineHeight: 20 },
  // The fixed country code in front of the phone field.
  phoneCode: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  kbBar: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.cardBg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  kbBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 999, backgroundColor: colors.bk.bg },
  kbBtnText: { fontSize: 16, fontWeight: '800', color: colors.bk.fg },
  closedBox: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', marginBottom: 8 },
  closedTitle: { fontSize: 14, fontWeight: '800', color: '#991B1B' },
  closedText: { fontSize: 13, color: '#7F1D1D', lineHeight: 19, marginTop: 2 },
  closedBtn: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#111827' },
  closedBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  // Fixed-departure picker
  depRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.cardBg },
  depRowActive: { borderColor: colors.bk.border, backgroundColor: colors.bk.tint },
  depDate: { fontSize: fontSize.md, fontWeight: fontWeight.semibold as any, color: colors.text },
  depDateActive: { color: colors.text },
  depSeats: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 3 },
  depTick: { fontSize: 18, color: colors.bk.ink, fontWeight: fontWeight.bold as any },
  legalRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.md },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  checkboxOn: { backgroundColor: colors.bk.bg, borderColor: colors.bk.bg },
  legalText: { flex: 1, fontSize: fontSize.xs, color: colors.textSecondary, lineHeight: 18 },
  legalLink: { color: colors.text, fontFamily: fonts.bold, textDecorationLine: 'underline' },

  review: { padding: 18, gap: spacing.sm, backgroundColor: colors.cardBg, borderRadius: 20 },
  changesCard: { borderWidth: 1, borderColor: colors.isDark ? '#92400e' : '#fcd34d', backgroundColor: colors.isDark ? 'rgba(245,158,11,0.10)' : '#fffbeb' },
  changesTitle: { fontSize: 14, fontWeight: '800', color: colors.isDark ? '#fcd34d' : '#78350f' },
  changesLine: { fontSize: 13, color: colors.isDark ? '#fde68a' : '#78350f', lineHeight: 19 },
  changesNote: { fontSize: 11.5, color: colors.isDark ? '#fbbf24' : '#92400e', marginTop: 4, lineHeight: 16 },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    gap: spacing.md,
  },
  reviewLabel: { fontSize: 14, color: colors.text, fontFamily: fonts.semibold },
  reviewSub: { fontSize: 12, color: colors.textTertiary, marginTop: 1 },
  reviewStrong: { fontSize: 16, fontFamily: fonts.extrabold },
  reviewStrongValue: { fontSize: 18, fontFamily: fonts.extrabold },
  totalDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  priceHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  priceToggleText: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },
  stayRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stayKicker: { fontSize: 12, fontFamily: fonts.bold, color: colors.textTertiary, textTransform: 'uppercase', letterSpacing: 0.6 },
  stayName: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.text, marginTop: 2 },
  changeBtn: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  changeText: { fontSize: 14, fontFamily: fonts.bold, color: colors.text },
  reviewValue: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },

});

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  Linking,
  BackHandler,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookingSuccess } from '../../../components/booking/BookingSuccess';
import { normalizeImageUrl } from '../../../lib/imageUrl';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import Toast from 'react-native-toast-message';
import {
  colors,
  fontSize,
  fontWeight,
  spacing,
  borderRadius,
  shadow,
  Badge,
  Button,
  LoadingSpinner,
  ErrorView,
  Stepper,
  TextInput,
  Card,
  useTheme,
} from '@prayana/shared-ui';
import {
  activityMarketplaceAPI,
  bookingAPI,
  makeAPICall,
  openCheckout,
  toPaise,
} from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import {
  LegalAcceptanceBlock,
  isAcceptanceComplete,
} from '../../../components/common/LegalAcceptanceBlock';
import { AcceptedLegalDoc } from '../../../lib/legalRegistry';
import { isPlaceholderName } from '../../../lib/userName';
import { ENV } from '../../../config/env';
import { DeparturePicker } from '../../../components/experiences/DeparturePicker';
import { useSeats } from '../../../lib/seats';
import { phoneChange } from '../../../lib/phoneInput';
import { goBack } from '../../../lib/goBack';
// The app's one Book colour: the picked date, the picked pickup, Continue.
import { bookColors } from '../../../lib/bookButton';
// What each traveller is asked for (ID for permits, gender, food…), as on the web
import { Traveller, travellerFields, needsTravellerDetails, eligibilityProblem, travellerExtras } from '../../../lib/travellerRules';
import { BookerTravelsRow, TravellerExtraFields } from '../../../components/booking/TravellerFields';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const TOMORROW = new Date(Date.now() + 86400000);

// toISOString() converts to UTC. In IST (+5:30) a date picked at local midnight
// becomes the PREVIOUS day in UTC, so the app asked the API for the wrong date:
// selecting Fri 25 Sep fetched slots for Thu 24 Sep, got none back, and showed
// "No specific time slots - open availability" for a trek that does have one.
// Format from the local calendar fields instead.
const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * The server refuses to create a booking for affiliate inventory and answers
 * 409 with a deepLink (see bookingController: HEADOUT_AFFILIATE_REDIRECT,
 * VIATOR_AFFILIATE_REDIRECT, AFFILIATE_REDIRECT). Recognise all three.
 */
function isAffiliateRedirect(payload: any): boolean {
  const code = payload?.code;
  return (
    code === 'HEADOUT_AFFILIATE_REDIRECT' ||
    code === 'VIATOR_AFFILIATE_REDIRECT' ||
    code === 'AFFILIATE_REDIRECT'
  );
}

/** Send the user to the partner's checkout, explaining why they are leaving. */
async function openAffiliateRedirect(payload: any): Promise<void> {
  const url: string | null = payload?.deepLink || null;
  if (!url) {
    Toast.show({
      type: 'error',
      text1: 'Booked with our partner',
      text2: payload?.message || 'This experience is booked on the partner site.',
    });
    return;
  }
  Toast.show({
    type: 'info',
    text1: 'Opening partner site',
    text2: payload?.message || 'This experience is booked with our partner.',
  });
  try {
    await Linking.openURL(url);
  } catch {
    Toast.show({
      type: 'error',
      text1: 'Could not open partner site',
      text2: 'Please try again from the activity page.',
    });
  }
}

function formatCurrency(amount: number): string {
  return `\u20B9${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * "9:00 AM - 12:00 PM", or "Departs 6:00 AM" for a slot with one meeting time.
 * Departure batches are created with endTime = startTime on purpose (the trip's
 * length comes from its duration in days), which printed as "6:00 AM - 6:00 AM".
 */
function slotTimeLabel(slot: { startTime?: string; endTime?: string }): string {
  if (!slot?.startTime) return '';
  if (!slot.endTime || slot.endTime === slot.startTime) return `Departs ${formatTime(slot.startTime)}`;
  return `${formatTime(slot.startTime)} - ${formatTime(slot.endTime)}`;
}

function formatTime(time: string): string {
  // Handles "HH:mm" or "HH:mm:ss" → "h:mm A"
  if (!time) return '';
  const parts = time.split(':');
  let h = parseInt(parts[0], 10);
  const m = parts[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function tomorrowDate(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

// ---------------------------------------------------------------------------

const DOW3 = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** One date card in checkout: the day, and its seats once known. Full dates can't be picked. */
function RunDateCard({ activityId, date, selected, onPick }: {
  activityId: string; date: Date; selected: boolean; onPick: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const seats = useSeats(activityId, iso);
  const bk = bookColors(isDarkMode);
  const full = !!seats && seats.available <= 0;
  const few = !!seats && !full && seats.available <= 10;
  return (
    <TouchableOpacity
      onPress={onPick}
      disabled={full}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: full }}
      style={[
        runDateStyles.card,
        { borderColor: themeColors.border, backgroundColor: themeColors.card },
        selected && { borderColor: bk.border, borderWidth: 2, backgroundColor: bk.tint },
        full && { opacity: 0.45 },
      ]}
    >
      <Text style={[runDateStyles.dow, { color: selected ? bk.ink : themeColors.textSecondary }]}>{DOW3[date.getDay()]}</Text>
      <Text style={[runDateStyles.day, { color: themeColors.text }, full && { textDecorationLine: 'line-through' }]}>{date.getDate()}</Text>
      <Text style={[runDateStyles.mon, { color: themeColors.text }]}>{MON3[date.getMonth()]}</Text>
      {/* Only when it matters: a near-full or full date. */}
      {full || few ? (
        <Text style={[runDateStyles.seats, { color: full ? '#DC2626' : '#C2410C' }]}>
          {full ? 'Full' : `${seats!.available} left`}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

const runDateStyles = StyleSheet.create({
  row: { gap: 10, paddingVertical: 4, paddingRight: 4 },
  card: { width: 78, paddingVertical: 12, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 1 },
  dow: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  day: { fontSize: 24, lineHeight: 30, fontWeight: '800' },
  mon: { fontSize: 12, fontWeight: '700' },
  seats: { fontSize: 10.5, fontWeight: '700', marginTop: 3 },
});

// Treks by CATEGORY, the same rule the server prices by (pricingCalculator
// isTrekListing): age-based GST. Not by title, so a "camel
// trekking" safari is not a trek here either.
function isTrekListing(a: any): boolean {
  const cats: string[] = Array.isArray(a?.category) ? a.category : a?.category ? [a.category] : [];
  return cats.some((c) => /^trekking$/i.test(String(c).trim())) || /^trek/i.test(String(a?.primaryCategory || '').trim());
}

// Counter component
// ---------------------------------------------------------------------------

function Counter({
  label,
  sublabel,
  value,
  min,
  max,
  onChange,
  last = false,
}: {
  last?: boolean;
  label: string;
  sublabel?: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <View style={[counterStyles.row, { borderBottomColor: themeColors.border }, last && { borderBottomWidth: 0, paddingBottom: 4 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[counterStyles.label, { color: themeColors.text }]}>{label}</Text>
        {sublabel ? <Text style={[counterStyles.sublabel, { color: themeColors.textTertiary }]}>{sublabel}</Text> : null}
      </View>
      <View style={counterStyles.controls}>
        <TouchableOpacity
          style={[counterStyles.btn, { borderColor: themeColors.border }, value <= min && { opacity: 0.45 }]}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
          activeOpacity={0.7}
        >
          <Ionicons
            name="remove"
            size={20}
            color={value <= min ? themeColors.textTertiary : themeColors.text}
          />
        </TouchableOpacity>
        <Text style={[counterStyles.value, { color: themeColors.text }]}>{value}</Text>
        <TouchableOpacity
          style={[counterStyles.btn, { borderColor: themeColors.border }, value >= max && { opacity: 0.45 }]}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
          activeOpacity={0.7}
        >
          <Ionicons
            name="add"
            size={20}
            color={value >= max ? themeColors.textTertiary : themeColors.text}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const counterStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  label: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  sublabel: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 2,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  btn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.primary[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    borderColor: colors.gray[200],
  },
  value: {
    width: 40,
    textAlign: 'center',
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
});

// ---------------------------------------------------------------------------
// Selectable card
// ---------------------------------------------------------------------------

function SelectableCard({
  selected,
  disabled,
  onPress,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={disabled ? 1 : 0.7}
      onPress={disabled ? undefined : onPress}
      style={[
        selectableStyles.card,
        { backgroundColor: themeColors.surface, borderColor: themeColors.border },
        selected && selectableStyles.selected,
        selected && isDarkMode && { backgroundColor: 'rgba(249,115,22,0.12)' },
        disabled && selectableStyles.disabled,
      ]}
    >
      {children}
      {selected && (
        <View style={selectableStyles.check}>
          <Ionicons name="checkmark-circle" size={22} color={colors.primary[500]} />
        </View>
      )}
    </TouchableOpacity>
  );
}

const selectableStyles = StyleSheet.create({
  card: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
    position: 'relative',
  },
  selected: {
    borderColor: colors.primary[500],
    backgroundColor: colors.primary[50],
  },
  disabled: {
    opacity: 0.5,
    backgroundColor: colors.gray[50],
  },
  check: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
  },
});

// ---------------------------------------------------------------------------
// Price breakdown row
// ---------------------------------------------------------------------------

function BreakdownRow({
  label,
  hint,
  amount,
  isTotal,
  isDiscount,
  isSubtotal,
  color,
  sign = '',
  struckAmount,
}: {
  label: string;
  hint?: string;
  amount: number;
  isTotal?: boolean;
  isDiscount?: boolean;
  isSubtotal?: boolean;
  color?: string;
  sign?: string;
  struckAmount?: number;
}) {
  const { themeColors } = useTheme();
  const tone = color ?? (isDiscount ? colors.success : undefined);
  return (
    <View style={breakdownStyles.row}>
      <Text
        style={[
          breakdownStyles.label,
          { color: tone ?? (isSubtotal ? themeColors.text : themeColors.textSecondary), flex: 1 },
          isSubtotal && { fontWeight: fontWeight.semibold },
          isTotal && breakdownStyles.totalLabel,
          isTotal && { color: themeColors.text },
        ]}
      >
        {label}
        {!!hint && <Text style={{ color: themeColors.textTertiary }}>{` ${hint}`}</Text>}
      </Text>
      <Text
        style={[
          breakdownStyles.amount,
          { color: tone ?? themeColors.text },
          isTotal && breakdownStyles.totalAmount,
        ]}
      >
        {struckAmount != null && (
          <Text style={{ textDecorationLine: 'line-through', color: themeColors.textTertiary }}>
            {`${formatCurrency(struckAmount)} `}
          </Text>
        )}
        {isDiscount ? `-${formatCurrency(Math.abs(amount))}` : `${sign}${formatCurrency(amount)}`}
      </Text>
    </View>
  );
}

// Same lines, labels and order as the website's PriceBreakdown (checkout):
// collapsed to the total, tap to see the details.
function PriceDetails({ breakdown: b }: { breakdown: any }) {
  const { themeColors, isDarkMode } = useTheme();
  const [expanded, setExpanded] = useState(false);

  const adults = b.breakdown?.adults ?? {};
  const kids = b.breakdown?.children ?? {};
  const participants = (adults.count || 0) + (kids.count || 0);
  const inclusive = b.gst?.priceMode === 'inclusive';
  const gw = b.paymentGatewayFee;
  const gatewayTotal = gw?.applied ? (gw.amount || 0) + (gw.gstOnFee || 0) : 0;
  const gstLine = (b.gst?.computed ? b.gst.amount : 0) + gatewayTotal;
  const bulk = b.modifiers?.bulkDiscount;
  const season = b.modifiers?.seasonalPricing;
  const fee = b.convenienceFee;
  const dashed = [breakdownStyles.dashed, { borderColor: themeColors.border }];

  return (
    <View>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setExpanded((e) => !e)}
        style={breakdownStyles.toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        <Ionicons name="receipt-outline" size={16} color={themeColors.textTertiary} />
        <Text style={[breakdownStyles.toggleText, { color: themeColors.textSecondary }]}>
          {expanded ? 'Price Details' : 'View price details'}
        </Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={themeColors.textTertiary} />
        <Text style={breakdownStyles.toggleTotal}>{formatCurrency(b.totalPayable)}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={{ marginTop: spacing.sm }}>
          {adults.count > 0 && (
            <BreakdownRow
              label={`Adults (${adults.count} × ${formatCurrency(adults.pricePerPerson)})`}
              hint={inclusive ? 'incl. GST' : undefined}
              amount={adults.total}
            />
          )}
          {kids.count > 0 && (
            <BreakdownRow
              label={`Children (${kids.count} × ${formatCurrency(kids.pricePerPerson)})`}
              amount={kids.total}
            />
          )}
          {bulk?.applied && (
            <BreakdownRow label={`Group Discount (${bulk.discountPercent}%)`} amount={bulk.discountAmount} isDiscount />
          )}
          {season?.applied && (
            <BreakdownRow
              label={season.seasonName || 'Seasonal pricing'}
              amount={Math.abs(season.increaseAmount)}
              sign={season.increaseAmount > 0 ? '+' : ''}
              color={colors.warning}
            />
          )}

          <View style={dashed} />

          <BreakdownRow label={inclusive ? 'Price before GST' : 'Subtotal'} amount={b.subtotal} isSubtotal />
          {(b.gst?.computed || gatewayTotal > 0) && <BreakdownRow label="GST" amount={gstLine} />}
          {fee?.applied && (
            <BreakdownRow
              label={fee.label || 'Convenience Fee'}
              hint={fee.perPerson > 0 ? `(${participants} × ${formatCurrency(fee.perPerson)})` : undefined}
              amount={fee.amount}
            />
          )}
          {fee?.waived && (
            <BreakdownRow label={fee.label || 'Convenience Fee'} amount={0} struckAmount={fee.originalAmount} color={colors.success} />
          )}
          {b.platformFee?.applied && <BreakdownRow label={b.platformFee.label || 'Platform Fee'} amount={b.platformFee.amount} />}

          {b.coupon?.discountAmount > 0 && (
            <>
              <View style={dashed} />
              <BreakdownRow label={`Coupon (${b.coupon.code})`} amount={b.coupon.discountAmount} isDiscount />
            </>
          )}

          <View style={[breakdownStyles.totalDivider, { backgroundColor: themeColors.border }]} />
          <BreakdownRow label="Total Payable" amount={b.totalPayable} isTotal />

          {b.savings?.totalSaved > 0 && (
            <View
              style={[
                breakdownStyles.savings,
                isDarkMode
                  ? { backgroundColor: 'rgba(34,197,94,0.12)', borderColor: 'rgba(34,197,94,0.35)' }
                  : { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
              ]}
            >
              <Text style={[breakdownStyles.savingsText, { color: isDarkMode ? '#4ade80' : '#15803d' }]}>
                You save {formatCurrency(b.savings.totalSaved)} on this booking!
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const breakdownStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  label: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  amount: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: colors.text,
  },
  totalLabel: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  totalAmount: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.xs,
  },
  toggleText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
  },
  toggleTotal: {
    marginLeft: 'auto',
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },
  dashed: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    marginVertical: spacing.xs,
  },
  totalDivider: {
    height: 2,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  savings: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: borderRadius.md,
  },
  savingsText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    textAlign: 'center',
  },
});

// ===========================================================================
// MAIN BOOKING SCREEN
// ===========================================================================

export default function BookingFlowScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const bk = bookColors(isDarkMode);
  // `date` (YYYY-MM-DD) arrives when a departure was picked on the trek page.
  const { id: activityId, date: paramDate } = useLocalSearchParams<{ id: string; date?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const scrollRef = useRef<ScrollView>(null);

  // -------------------------------------------------------------------------
  // Core state
  // -------------------------------------------------------------------------

  const [step, setStep] = useState(0);
  const [activity, setActivity] = useState<any>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  // Step 1: Date & Participants
  const [selectedDate, setSelectedDate] = useState(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(paramDate || ''));
    if (!m) return tomorrowDate();
    // Local midnight, like tomorrowDate(): new Date('YYYY-MM-DD') would be UTC.
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d > new Date() ? d : tomorrowDate();
  });
  const [showDatePicker, setShowDatePicker] = useState(Platform.OS === 'ios');
  // Multi-day treks with fixed batches pick a departure (web's DeparturePicker)
  // instead of a calendar date; it reports whether the trek has any.
  const [hasDepartures, setHasDepartures] = useState(false);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);

  // Step 2: Time Slots & Variants
  const [timeSlots, setTimeSlots] = useState<any[]>([]);
  const [variants, setVariants] = useState<any[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<any>(null);
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [priceBreakdown, setPriceBreakdown] = useState<any>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  // Coupon (web parity: CouponInput). The applied code is what gets re-quoted
  // and persisted on the booking so payment charges the discounted amount.
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState('');

  // Step 3: Contact
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  // Shown under the field that needs attention (instead of a toast).
  const [fieldErr, setFieldErr] = useState<{ name?: string; email?: string; phone?: string; terms?: string }>({});
  // The other travellers (everyone but the lead): name and age each. Treks
  // need everyone's name for permits and headcount; age decides adult/child.
  // Plus gender, ID and food when the trip asks (lib/travellerRules.ts).
  const [others, setOthers] = useState<Traveller[]>([]);
  // Traveller 1 is the person booking unless they untick "I'm one of the
  // travellers"; then `lead` holds traveller 1's own name and age.
  const [bookerTravels, setBookerTravels] = useState(true);
  const [lead, setLead] = useState<Traveller>({ name: '', age: '' });
  // One emergency contact, for trips with a waiver
  const [emergency, setEmergency] = useState({ name: '', phone: '' });
  const [bookingLoading, setBookingLoading] = useState(false);

  // Step 4: Payment & Confirmation
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [bookingRef, setBookingRef] = useState<string | null>(null);
  // Versioned legal acceptances — the server rejects a booking without the
  // full required set ("Required legal acceptances are missing"). Mobile never
  // sent these, so every activity booking 400'd before payment.
  const [acceptedLegalDocs, setAcceptedLegalDocs] = useState<AcceptedLegalDoc[]>([]);
  // Pickup point, required by the server whenever the listing defines any.
  const [boardingPointId, setBoardingPointId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'venue'>('online');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [bookingComplete, setBookingComplete] = useState(false);
  const [bookingData, setBookingData] = useState<any>(null);

  // -------------------------------------------------------------------------
  // Initial data fetch
  // -------------------------------------------------------------------------

  const fetchActivity = useCallback(async () => {
    if (!activityId) return;
    setPageLoading(true);
    setPageError(null);
    try {
      const res = await activityMarketplaceAPI.getActivityById(activityId);
      if (res?.success && res.data) {
        // Defence in depth: this screen creates a Prayana order, which is
        // meaningless for affiliate inventory (Headout/Viator) — the partner
        // never hears about it, so the booking fails at payment. The detail
        // screen already routes these out to the partner, but a deep link or
        // a stale chat card could still land here. Bounce rather than take money.
        if (res.data?.provider?.mode === 'affiliate') {
          router.replace(`/activity/${activityId}` as any);
          return;
        }
        setActivity(res.data);
      } else {
        setPageError('Activity not found.');
      }
    } catch (err: any) {
      setPageError(err.message || 'Failed to load activity.');
    } finally {
      setPageLoading(false);
    }
    // router is stable across renders in expo-router; listing it would not change
    // behaviour but keeps the dep array honest.
  }, [activityId, router]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  // Pre-fill contact from user profile
  useEffect(() => {
    if (user) {
      // "Guest" / "User 1234" would end up as the name on the booking.
      setName(isPlaceholderName(user.displayName) ? '' : user.displayName || '');
      setEmail(user.email && user.email !== 'guest@prayana.ai' ? user.email : '');
      setPhone(user.phoneNumber || '');
    }
  }, [user]);

  // -------------------------------------------------------------------------
  // Step 2 data fetches
  // -------------------------------------------------------------------------

  const fetchTimeSlots = useCallback(async () => {
    if (!activityId || !selectedDate) return;
    setSlotsLoading(true);
    try {
      const dateISO = toLocalISODate(selectedDate);
      const res = await makeAPICall(`/activities/${activityId}/time-slots/${dateISO}`);
      if (res?.success) {
        const slots = res.data || [];
        setTimeSlots(slots);
        // A batch trek's departure already fixes when it runs; its one slot is
        // bookkeeping the booking still needs, so pick it without asking.
        // A single open slot (a trek's one Friday-night departure) is picked
        // the same way, so there is nothing to choose on an extra step.
        const open = slots.filter((sl: any) => (sl.capacity?.booked ?? 0) < (sl.capacity?.total ?? Infinity));
        if (hasDepartures || slots.length === 1) {
          setSelectedSlot(open[0] || null);
        }
      } else {
        setTimeSlots([]);
      }
    } catch (err: any) {
      console.warn('[Booking] time slots error:', err.message);
      setTimeSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, [activityId, selectedDate, hasDepartures]);

  const fetchVariants = useCallback(async () => {
    if (!activityId) return;
    setVariantsLoading(true);
    try {
      const res = await makeAPICall(`/activities/${activityId}/variants`);
      if (res?.success) {
        setVariants(res.data || []);
      } else {
        setVariants([]);
      }
    } catch (err: any) {
      console.warn('[Booking] variants error:', err.message);
      setVariants([]);
    } finally {
      setVariantsLoading(false);
    }
  }, [activityId]);

  // Loaded from the first step, so a trek with nothing else to choose can skip
  // the Options step (see simpleOptions).
  useEffect(() => {
    if (step <= 1) fetchTimeSlots();
  }, [step, fetchTimeSlots]);
  useEffect(() => {
    fetchVariants();
  }, [fetchVariants]);

  // Price preview whenever selections change in step 2
  const fetchPriceBreakdown = useCallback(async () => {
    if (!activityId) return;
    setPriceLoading(true);
    try {
      const res = await bookingAPI.calculateBreakdown({
        activityId,
        adults,
        children,
        date: toLocalISODate(selectedDate),
        variantId: selectedVariant?._id || null,
        couponCode: appliedCoupon || undefined,
      });
      if (res?.success) {
        setPriceBreakdown(res.data || res);
        // If a coupon was applied but the server reports no discount, surface it.
        const bd = res.data || res;
        // A code the server gives no discount for is NOT applied: put it back
        // in the box with the reason (it used to show "CODE applied" in green
        // right above "This code could not be applied").
        if (appliedCoupon && !(bd.coupon?.discountAmount > 0)) {
          setCouponInput(appliedCoupon);
          setAppliedCoupon(null);
          setCouponError(bd.coupon?.message || bd.coupon?.reason || "This code isn't valid for this trip.");
        } else if (appliedCoupon) {
          setCouponError('');
        }
      }
    } catch (err: any) {
      // Non-fatal: price preview may not be available before full selection
      console.warn('[Booking] price preview:', err.message);
    } finally {
      setPriceLoading(false);
    }
  }, [activityId, adults, children, selectedDate, selectedVariant, appliedCoupon]);

  // The live total follows every change from the first step on (it shows in
  // the bar at the bottom of each step).
  useEffect(() => {
    if (step <= 2) fetchPriceBreakdown();
  }, [step, fetchPriceBreakdown]);

  // -------------------------------------------------------------------------
  // Navigation between steps
  // -------------------------------------------------------------------------

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  // Back one step; on the first step, leave checkout. Named so it does not
  // shadow the imported goBack: as "goBack" it called itself on step 1 and
  // overflowed the stack, crashing and reloading the app.
  const backOneStep = () => {
    if (step > 0) {
      setStep(step === 2 && simpleOptionsRef.current ? 0 : step - 1);
      scrollToTop();
    } else {
      goBack();
    }
  };

  // Android's back button does what the header arrow does: one step back.
  // Without this it left checkout from any step and lost what was typed.
  const backStepRef = useRef(backOneStep);
  backStepRef.current = backOneStep;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (bookingComplete || step === 0) return false;
      backStepRef.current();
      return true;
    });
    return () => sub.remove();
  }, [step, bookingComplete]);

  const goNext = () => {
    if (step < 3) {
      setStep(step === 0 && simpleOptionsRef.current ? 2 : step + 1);
      scrollToTop();
    }
  };
  // Set during render (below), read by the handlers above.
  const simpleOptionsRef = useRef(false);

  // -------------------------------------------------------------------------
  // Step 1 validation
  // -------------------------------------------------------------------------

  const validateStep1 = (): boolean => {
    const totalParticipants = adults + children;
    const maxGroup = activity?.groupSize?.max || 20;

    if (totalParticipants < 1) {
      Toast.show({ type: 'error', text1: 'Invalid participants', text2: 'At least 1 adult is required.' });
      return false;
    }

    if (totalParticipants > maxGroup) {
      Toast.show({
        type: 'error',
        text1: 'Group too large',
        text2: `Maximum ${maxGroup} participants allowed.`,
      });
      return false;
    }

    if (selectedDate <= new Date()) {
      Toast.show({ type: 'error', text1: 'Invalid date', text2: 'Please select a future date.' });
      return false;
    }

    // A departure batch is its own proof the trek runs that day.
    if (!hasDepartures && !isDateAllowed(selectedDate)) {
      Toast.show({
        type: 'error',
        text1: 'Not available on that day',
        text2: `This activity runs on ${allowedDaysLabel}.`,
      });
      return false;
    }

    return true;
  };

  // -------------------------------------------------------------------------
  // Step 2 validation
  // -------------------------------------------------------------------------

  const boardingPoints: any[] = (activity as any)?.boardingPoints ?? [];
  // Only one pickup? Nothing to decide: choose it.
  useEffect(() => {
    if (boardingPoints.length === 1 && !boardingPointId) setBoardingPointId(boardingPoints[0]._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardingPoints.length, boardingPointId]);

  const validateStep2 = (): boolean => {
    if (boardingPoints.length > 0 && !boardingPointId) {
      Toast.show({ type: 'error', text1: 'Choose a boarding point', text2: 'Pick where you will board the bus.' });
      return false;
    }
    // Time slots are optional if the activity doesn't have them
    if (timeSlots.length > 0 && !selectedSlot) {
      Toast.show({ type: 'error', text1: 'Select a time slot', text2: 'Please choose a time for your booking.' });
      return false;
    }
    // Variants are optional if the activity doesn't have them
    if (variants.length > 0 && !selectedVariant) {
      Toast.show({ type: 'error', text1: 'Select a tier', text2: 'Please choose an experience tier.' });
      return false;
    }
    return true;
  };

  // -------------------------------------------------------------------------
  // Step 3: Create booking
  // -------------------------------------------------------------------------

  // One row per traveller after the lead: adults first, then children.
  const otherSlots = useMemo(
    () => [
      ...Array.from({ length: Math.max(0, adults - 1) }, () => 'adult' as const),
      ...Array.from({ length: children }, () => 'child' as const),
    ],
    [adults, children],
  );
  const trekAges = isTrekListing(activity);
  const ageOk = (kind: 'adult' | 'child', age: number) =>
    kind === 'adult' ? age >= (trekAges ? 15 : 13) && age <= 100 : age >= (trekAges ? 5 : 0) && age <= (trekAges ? 14 : 17);
  const setOther = (i: number, patch: Partial<Traveller>) =>
    setOthers((prev) => {
      const next = [...prev];
      next[i] = { ...(next[i] || { name: '', age: '' }), ...patch };
      return next;
    });
  const setLeadField = (patch: Partial<Traveller>) => setLead((prev) => ({ ...prev, ...patch }));
  // What this trip asks of each traveller, and whether to show the cards at all
  const tFields = travellerFields(activity);
  const showTravellers = needsTravellerDetails(activity) || otherSlots.length > 0;

  const validateStep3 = (): boolean => {
    // Traveller 1, when it isn't the person booking
    if (showTravellers && !bookerTravels) {
      if (!lead.name.trim()) {
        Toast.show({ type: 'error', text1: 'Traveller 1: name needed', text2: 'Everyone on the trip needs a name for the operator.' });
        return false;
      }
      const age = Number(lead.age);
      if (!lead.age || !Number.isFinite(age) || !ageOk('adult', age)) {
        Toast.show({ type: 'error', text1: 'Traveller 1: check the age', text2: `Adults are ${trekAges ? '15' : '13'} or older.` });
        return false;
      }
    }
    for (let i = 0; i < otherSlots.length; i++) {
      const o = others[i] || { name: '', age: '' };
      const kind = otherSlots[i];
      const label = `Traveller ${i + 2}`;
      if (!o.name.trim()) {
        Toast.show({ type: 'error', text1: `${label}: name needed`, text2: 'Everyone on the trip needs a name for the operator.' });
        return false;
      }
      const age = Number(o.age);
      if (!o.age || !Number.isFinite(age) || !ageOk(kind, age)) {
        Toast.show({
          type: 'error',
          text1: `${label}: check the age`,
          text2: kind === 'adult' ? `Adults are ${trekAges ? '15' : '13'} or older.` : `Children are ${trekAges ? '5 to 14' : 'under 18'}.`,
        });
        return false;
      }
    }
    const errs: typeof fieldErr = {};
    if (!name.trim()) errs.name = 'Enter your full name';
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = 'Enter a valid email, like name@gmail.com';
    if (phone.replace(/\D/g, '').length < 10) errs.phone = 'Enter a 10-digit phone number';
    setFieldErr(errs);
    if (Object.keys(errs).length) {
      // The contact fields are at the top of this step.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return false;
    }
    // The trip's own rules: age band, women-/men-only, permit ID, emergency contact
    if (showTravellers) {
      const leadP: Traveller = bookerTravels ? { ...lead, name } : lead;
      const adultRows = [
        { label: 'Traveller 1', p: leadP },
        ...otherSlots.map((k, i) => ({ k, label: `Traveller ${i + 2}`, p: others[i] || { name: '', age: '' } })).filter((r) => r.k === 'adult'),
      ];
      const childRows = otherSlots
        .map((k, i) => ({ k, label: `Traveller ${i + 2}`, p: others[i] || { name: '', age: '' } }))
        .filter((r) => r.k === 'child');
      const problem = eligibilityProblem(activity, adultRows, childRows, emergency);
      if (problem) {
        Toast.show({ type: 'error', text1: problem.title, text2: problem.text });
        return false;
      }
    }
    return true;
  };

  const handleCreateBooking = async () => {
    if (boardingPoints.length > 0 && !boardingPointId) {
      Toast.show({
        type: 'error',
        text1: 'Choose a boarding point',
        text2: 'Pick where you will board — it is on the Options step.',
      });
      return;
    }
    if (!validateStep3()) return;
    // Terms last, after the fields above them. The button stays tappable so
    // this says what's missing: greyed out with the hint below the fold, it
    // looked like the optional Special requests box was blocking.
    if (!isAcceptanceComplete(acceptedLegalDocs, 'activity', {
      waiverRequired: !!(activity as any)?.safetyDeclarations?.requiresWaiver,
    })) {
      setFieldErr({ terms: 'Tick the box to agree before you continue' });
      scrollRef.current?.scrollToEnd({ animated: true });
      return;
    }
    setBookingLoading(true);

    try {
      const payload = {
        activityId,
        bookingDate: new Date(
          selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), 12, 0, 0,
        ).toISOString(),
        participants: { adults, children },
        // Lead first (with the contact details), then everyone else: name + age.
        participantDetails: (() => {
          const split = (full: string) => {
            const parts = full.trim().split(/\s+/);
            return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
          };
          const rows = otherSlots.map((kind, i) => ({
            kind,
            ...split(others[i]?.name || ''),
            age: Number(others[i]?.age) || undefined,
            ...travellerExtras(others[i], tFields, kind === 'adult'),
          }));
          // Traveller 1: the person booking (with the contact details), or
          // whoever they named when they're not going themselves
          const first = {
            ...(bookerTravels || !showTravellers
              ? { ...split(name), email: email.trim(), phone: phone.trim() }
              : split(lead.name)),
            age: Number(lead.age) || undefined,
            ...travellerExtras(lead, tFields, true),
            ...(tFields.emergency && emergency.name.trim()
              ? { emergencyContact: { name: emergency.name.trim(), phone: emergency.phone.trim() } }
              : {}),
          };
          return {
            adults: [
              first,
              ...rows.filter((r) => r.kind === 'adult').map(({ kind, ...r }) => r),
            ],
            children: rows.filter((r) => r.kind === 'child').map(({ kind, ...r }) => r),
          };
        })(),
        timeSlot: selectedSlot
          ? {
              timeSlotId: selectedSlot._id,
              startTime: selectedSlot.startTime,
              endTime: selectedSlot.endTime,
              label: selectedSlot.label,
            }
          : null,
        variantId: selectedVariant?._id || null,
        customerName: name.trim(),
        customerEmail: email.trim(),
        customerPhone: phone.trim(),
        specialRequests: specialRequests.trim() || undefined,
        acceptedLegalDocs,
        // Server: "Please choose a boarding point." when the listing has them.
        boardingPointId: boardingPointId || undefined,
        // Persist the applied coupon so payment charges the discounted amount.
        couponCode: appliedCoupon || undefined,
      };

      const res = await bookingAPI.createBooking(payload);

      if (res?.success && res.data) {
        const booking = res.data;
        setBookingId(booking._id);
        setBookingRef(booking.bookingReference || booking.referenceNumber || null);
        setBookingData(booking);
        goNext();
      } else if (isAffiliateRedirect(res)) {
        await openAffiliateRedirect(res);
      } else {
        Toast.show({
          type: 'error',
          text1: 'Booking failed',
          text2: res?.message || 'Could not create booking. Please try again.',
        });
      }
    } catch (err: any) {
      // The server answers 409 + a deepLink for affiliate inventory
      // (HEADOUT_AFFILIATE_REDIRECT / VIATOR_AFFILIATE_REDIRECT). That arrived
      // here as a thrown error and was shown as a bare "Booking failed", with
      // the deep link discarded — which is what made these bookings look broken.
      const payload = err?.response?.data || err?.data || err;
      if (isAffiliateRedirect(payload)) {
        await openAffiliateRedirect(payload);
      } else if (err?.status === 403 && /Preview mode/i.test(String(err?.message || ''))) {
        // A local price-preview build: the new prices show, booking stays off
        // until they are live. Say so plainly instead of a red error.
        Toast.show({
          type: 'info',
          text1: 'Preview only',
          text2: 'You are seeing the new trek prices. Booking opens once they go live.',
          visibilityTime: 5000,
        });
      } else {
        console.error('[Booking] create error:', err.message);
        Toast.show({
          type: 'error',
          text1: 'Booking error',
          text2: err.message || 'Something went wrong. Please try again.',
        });
      }
    } finally {
      setBookingLoading(false);
    }
  };

  // -------------------------------------------------------------------------
  // Step 4: Payment
  // -------------------------------------------------------------------------

  const handlePayOnline = async () => {
    if (!bookingId) return;
    setPaymentLoading(true);

    try {
      // Step 1: Server creates the Razorpay order. Returns { orderId, amount, currency, keyId }.
      const orderRes = await bookingAPI.createPaymentOrder(bookingId, 'razorpay');

      if (!orderRes?.success || !orderRes.data?.orderId) {
        Toast.show({
          type: 'error',
          text1: 'Payment unavailable',
          text2: orderRes?.message || 'Could not create order. Please try again.',
        });
        setPaymentLoading(false);
        return;
      }

      const { orderId, amount, currency, keyId } = orderRes.data;

      // Step 2: Open native Razorpay sheet. Server-issued keyId takes precedence
      // over the env value so live/test rotation is server-controlled.
      const result = await openCheckout({
        keyId: keyId || ENV.razorpayKeyId,
        orderId,
        amountInPaise: amount || toPaise(totalPrice),
        currency: currency || 'INR',
        description: activity?.title || 'Activity booking',
        prefill: { email, contact: phone, name },
        notes: { bookingId, activityId: String(activityId || '') },
      });

      // Backing out of the payment sheet is not an error — return quietly.
      if (result.status === 'cancelled') {
        setPaymentLoading(false);
        return;
      }

      if (result.status === 'failed') {
        Toast.show({
          type: 'error',
          text1: 'Payment failed',
          text2: result.reason || 'Please try again.',
        });
        setPaymentLoading(false);
        return;
      }

      // Step 3: Server verifies the signature and marks the booking confirmed.
      // Never trust client-side success — signature check is the source of truth.
      const verifyRes = await bookingAPI.verifyPayment(bookingId, {
        gateway: 'razorpay',
        razorpay_order_id: result.orderId,
        razorpay_payment_id: result.paymentId,
        razorpay_signature: result.signature,
      });

      if (verifyRes?.success) {
        Toast.show({
          type: 'success',
          text1: 'Payment successful',
          text2: 'Your booking is confirmed.',
        });
        setBookingComplete(true);
      } else {
        Toast.show({
          type: 'error',
          text1: 'Verification failed',
          text2:
            verifyRes?.message ||
            'Payment captured but verification failed. Our team will reconcile within 24 hours.',
        });
      }
    } catch (err: any) {
      console.warn('[Booking] payment flow error:', err?.message);
      Toast.show({
        type: 'error',
        text1: 'Something went wrong',
        text2: err?.message || 'Please try again or contact support.',
      });
    } finally {
      setPaymentLoading(false);
    }
  };

  const handlePayAtVenue = () => {
    setBookingComplete(true);
  };

  const handleConfirmPayment = () => {
    if (paymentMethod === 'online') {
      handlePayOnline();
    } else {
      handlePayAtVenue();
    }
  };

  // -------------------------------------------------------------------------
  // Date picker handler
  // -------------------------------------------------------------------------

  // Operators run these on fixed days — KODACHADRI TREK is Friday-only
  // (availabilitySchedule[].dayOfWeek === 5). The picker previously offered
  // every date, so a user could book a Tuesday the operator never runs and
  // reach payment before anything complained. Derive the real days here.
  const allowedDays = useMemo(() => {
    const sched = activity?.availabilitySchedule;
    if (!Array.isArray(sched) || sched.length === 0) return null; // no schedule = any day
    const days = sched
      .filter((sl: any) => !sl?.isBlocked && sl?.specificDate == null && typeof sl?.dayOfWeek === 'number')
      .map((sl: any) => sl.dayOfWeek);
    return days.length ? Array.from(new Set(days)) as number[] : null;
  }, [activity]);

  const isDateAllowed = useCallback(
    (d: Date) => !allowedDays || allowedDays.includes(d.getDay()),
    [allowedDays],
  );

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // The next dates it actually runs, shown as cards instead of a calendar
  // (an Android calendar cannot grey out the other days, so it offered all).
  const runDates = useMemo(() => {
    if (!allowedDays) return [] as Date[];
    const notice = Number(activity?.advanceBookingDays) || 1;
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + notice);
    const out: Date[] = [];
    for (let i = 0; i < 120 && out.length < 8; i++) {
      if (allowedDays.includes(d.getDay())) out.push(new Date(d));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }, [allowedDays, activity]);

  const allowedDaysLabel = allowedDays
    ? allowedDays.slice().sort().map((d) => DAY_NAMES[d]).join(', ')
    : '';

  // Snap the default to the first date the operator actually runs, honouring
  // the activity's own advanceBookingDays notice.
  useEffect(() => {
    if (!allowedDays || hasDepartures) return;
    if (isDateAllowed(selectedDate)) return;
    const notice = Number(activity?.advanceBookingDays) || 1;
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + notice);
    for (let i = 0; i < 60; i++) {
      if (allowedDays.includes(d.getDay())) break;
      d.setDate(d.getDate() + 1);
    }
    setSelectedDate(d);
    setSelectedSlot(null);
  }, [allowedDays, activity, hasDepartures]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDateChange = (_event: any, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (date) {
      if (!isDateAllowed(date)) {
        Toast.show({
          type: 'error',
          text1: 'Not available on that day',
          text2: `${activity?.title || 'This activity'} runs on ${allowedDaysLabel}.`,
        });
        return;
      }
      setSelectedDate(date);
      // Reset time slot selection when date changes
      setSelectedSlot(null);
    }
  };

  // -------------------------------------------------------------------------
  // Loading / Error
  // -------------------------------------------------------------------------

  if (pageLoading) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: themeColors.background }]} edges={['top']}>
        <LoadingSpinner fullScreen message="Loading booking details..." />
      </SafeAreaView>
    );
  }

  if (pageError || !activity) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: themeColors.background }]} edges={['top']}>
        <ErrorView
          fullScreen
          title="Could not load activity"
          message={pageError || 'Activity not found.'}
          onRetry={fetchActivity}
        />
      </SafeAreaView>
    );
  }

  // Derived
  const basePrice = activity.pricing?.basePrice ?? activity.pricing?.adultPrice ?? activity.price ?? 0;
  const totalPrice = priceBreakdown?.totalPayable ?? (basePrice * (adults + children));

  // When the bus leaves. Operators often list stops without a time each
  // (KODACHADRI TREK: four stops, no times), but the trip still has a set
  // departure: the chosen slot, else the weekly schedule for that weekday.
  const departureWindow = (() => {
    let st: string | undefined = selectedSlot?.startTime;
    let et: string | undefined = selectedSlot?.endTime;
    if (!st) {
      const sched: any[] = Array.isArray(activity?.availabilitySchedule) ? activity.availabilitySchedule : [];
      const open = sched.filter((sl) => !sl?.isBlocked && sl?.startTime);
      const dow = selectedDate ? selectedDate.getDay() : null;
      const row = open.find((sl) => sl.dayOfWeek === dow) || (open.length === 1 ? open[0] : null);
      st = row?.startTime; et = row?.endTime;
    }
    if (!st) return '';
    return et && et !== st ? `${formatTime(st)} – ${formatTime(et)}` : formatTime(st);
  })();
  const stopsMissingTime = boardingPoints.some((bp) => !String(bp?.pickupTime || '').trim());

  const chosenBoardingPoint = boardingPoints.find((bp) => bp._id === boardingPointId);
  const boardingSummaryRow = chosenBoardingPoint ? (
    <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
      <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Boarding</Text>
      <Text style={[styles.summaryValue, { flex: 1, textAlign: 'right', color: themeColors.text }]} numberOfLines={2}>
        {chosenBoardingPoint.name}
        {chosenBoardingPoint.pickupTime
          ? ` · ${formatTime(chosenBoardingPoint.pickupTime)}`
          : departureWindow ? ` · Departs ${departureWindow}` : ''}
      </Text>
    </View>
  ) : null;
  const maxGroupSize = activity.groupSize?.max || 20;
  const isMultiDay = activity.duration?.unit === 'days';
  // Nothing to choose beyond pickup and price (no tiers, at most one slot):
  // pickup and price sit on the first step, and checkout is three steps.
  const simpleOptions = !variantsLoading && variants.length === 0 && (hasDepartures || timeSlots.length <= 1);
  simpleOptionsRef.current = simpleOptions;
  const childPrice = Number(activity.pricing?.childPrice) || 0;
  const peopleLine = [
    `${adults} adult${adults !== 1 ? 's' : ''}`,
    children > 0 ? `${children} child${children !== 1 ? 'ren' : ''}` : null,
    selectedDate ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][selectedDate.getDay()]} ${selectedDate.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][selectedDate.getMonth()]}` : null,
  ].filter(Boolean).join(' · ');

  // =========================================================================
  // RENDER STEPS
  // =========================================================================

  // Pickup choice and the price card: on Options, or on the first step when
  // there is nothing else to choose (simpleOptions).
  const renderBoarding = () => (
    <>
      {/* Boarding point — REQUIRED by the server when the listing has pickup
          points ("Please choose a boarding point."). Mobile never collected
          one, so bookings on treks with pickups were rejected outright. */}
      {boardingPoints.length > 0 && (
        <View style={{ marginBottom: spacing.xl }}>
          <Text style={[styles.fieldLabel, { color: themeColors.text, marginBottom: spacing.sm }]}>
            Boarding point
          </Text>
          {stopsMissingTime && (
            <View style={[styles.departNote, { backgroundColor: themeColors.card, borderColor: themeColors.border }]}>
              <Ionicons name="time-outline" size={18} color={themeColors.text} />
              <View style={{ flex: 1 }}>
                {departureWindow ? (
                  <Text style={[styles.departNoteTitle, { color: themeColors.text }]}>
                    Bus departs {departureWindow}
                  </Text>
                ) : null}
                <Text style={[styles.departNoteSub, { color: themeColors.textSecondary }]}>
                  The organiser hasn't listed a time for each stop. Be at your stop by the start time, or ask the organiser for the exact time.
                </Text>
              </View>
            </View>
          )}
          {/* One card of radio rows, the time first, so it's quick to scan and
              plain which pickup is picked. */}
          <View style={[styles.pickupCard, { borderColor: themeColors.border, backgroundColor: themeColors.card }]}>
            {boardingPoints.map((bp: any, i: number) => {
              const on = boardingPointId === bp._id;
              const lat = bp?.coordinates?.lat, lng = bp?.coordinates?.lng;
              const mapUrl = bp?.mapsUrl
                || (lat && lng ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null)
                || (bp?.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(bp.address))}` : null);
              return (
                <TouchableOpacity
                  key={bp._id}
                  onPress={() => setBoardingPointId(bp._id)}
                  activeOpacity={0.7}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={[
                    styles.pickupRow,
                    i > 0 && { borderTopWidth: 1, borderTopColor: themeColors.border },
                    on && { backgroundColor: bk.tint },
                  ]}
                >
                  <View style={[styles.radio, { borderColor: on ? bk.border : themeColors.textTertiary }]}>
                    {on ? <View style={[styles.radioDot, { backgroundColor: bk.border }]} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.pickupName, { color: themeColors.text }]} numberOfLines={1}>
                      {bp.pickupTime ? `${formatTime(bp.pickupTime)} · ` : ''}{String(bp.name || '').trim()}
                    </Text>
                    {!!bp.address && (
                      <Text style={[styles.pickupAddr, { color: themeColors.textTertiary }]} numberOfLines={1}>
                        {String(bp.address).trim()}
                      </Text>
                    )}
                  </View>
                  {mapUrl ? (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(mapUrl).catch(() => {})}
                      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                      accessibilityRole="link"
                      accessibilityLabel={`Map for ${bp.name}`}
                    >
                      <Text style={[styles.pickupMap, { color: isDarkMode ? '#2DD4BF' : '#0F766E' }]}>Map</Text>
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

    </>
  );
  const renderPriceCard = () => (
    <>
      {/* Price Preview */}
      <Card bordered style={{ marginBottom: spacing.lg, backgroundColor: themeColors.card, borderColor: themeColors.border }}>
        <Text style={[styles.fieldLabel, { color: themeColors.text }]}>Price Estimate</Text>

        {/* Coupon (web parity: CouponInput) */}
        {appliedCoupon ? (
          <View style={styles.couponApplied}>
            <Ionicons name="pricetag" size={15} color="#059669" />
            <Text style={styles.couponAppliedText}>
              {priceBreakdown?.coupon?.discountAmount > 0
                ? `${appliedCoupon} applied · you save ${formatCurrency(priceBreakdown.coupon.discountAmount)}`
                : `Checking ${appliedCoupon}…`}
            </Text>
            <TouchableOpacity
              onPress={() => { setAppliedCoupon(null); setCouponInput(''); setCouponError(''); }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.couponRemove}>Remove</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.couponRow}>
            <TextInput
              value={couponInput}
              accessibilityLabel="Promo code"
              returnKeyType="done"
              onChangeText={(t) => { setCouponInput(t.toUpperCase()); setCouponError(''); }}
              placeholder="Promo code"
              placeholderTextColor={themeColors.textTertiary}
              autoCapitalize="characters"
              // This TextInput is the shared-ui wrapper, not RN's: it renders an
              // outer container View around the real input, so `style` lands on
              // the INNER element. Putting flex:1 there sized the input while
              // its unsized wrapper stayed content-width — which is why the
              // field rendered as a sliver with Apply overlapping it. The width
              // has to go on containerStyle.
              containerStyle={styles.couponInputWrap}
              style={{ color: themeColors.text }}
            />
            <TouchableOpacity
              onPress={() => couponInput.trim() && setAppliedCoupon(couponInput.trim())}
              disabled={!couponInput.trim()}
              style={[styles.couponApply, { opacity: couponInput.trim() ? 1 : 0.5 }]}
            >
              <Text style={styles.couponApplyText}>Apply</Text>
            </TouchableOpacity>
          </View>
        )}
        {!!couponError && <Text style={styles.couponErrorText}>{couponError}</Text>}

        {priceLoading ? (
          <ActivityIndicator color={colors.primary[500]} style={{ paddingVertical: spacing.md }} />
        ) : priceBreakdown?.totalPayable != null ? (
          <PriceDetails breakdown={priceBreakdown} />
        ) : (
          <View style={styles.priceSimple}>
            <Text style={[styles.priceSimpleLabel, { color: themeColors.textSecondary }]}>Estimated total</Text>
            <Text style={styles.priceSimpleValue}>{formatCurrency(totalPrice)}</Text>
          </View>
        )}
      </Card>

    </>
  );

  // --------------- STEP 1: Date & Participants ---------------
  const renderStep1 = () => (
    <View style={styles.stepContent}>
      <Text style={[styles.stepTitle, { color: themeColors.text }]}>
        When are you going?
      </Text>

      {/* Date selector: departure batches for multi-day treks (as on the
          web), the calendar for everything else or when a trek has none. */}
      <Card bordered style={{ marginBottom: spacing.lg, backgroundColor: themeColors.card, borderColor: themeColors.border }}>
        {isMultiDay && (
          <DeparturePicker
            activityId={String(activity._id || activityId)}
            value={toLocalISODate(selectedDate)}
            onChange={(key) => {
              const [y, m, d] = key.split('-').map(Number);
              setSelectedDate(new Date(y, m - 1, d));
              setSelectedSlot(null);
            }}
            onHasDepartures={setHasDepartures}
          />
        )}

        {!(isMultiDay && hasDepartures) && runDates.length > 0 && (
          <>
            <Text style={[styles.fieldLabel, { color: themeColors.text }]}>Pick a date</Text>
            <Text style={[styles.dateHint, { color: themeColors.textTertiary }]}>Runs every {allowedDaysLabel}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={runDateStyles.row}>
              {runDates.map((d) => (
                <RunDateCard
                  key={d.toISOString()}
                  activityId={String(activity._id || activityId)}
                  date={d}
                  selected={toLocalISODate(d) === toLocalISODate(selectedDate)}
                  onPick={() => { setSelectedDate(d); setSelectedSlot(null); }}
                />
              ))}
            </ScrollView>
          </>
        )}

        {!(isMultiDay && hasDepartures) && runDates.length === 0 && (
        <>
        <Text style={[styles.fieldLabel, { color: themeColors.text }]}>Booking Date</Text>

        {Platform.OS === 'android' && (
          <TouchableOpacity
            style={[styles.dateButton, { borderColor: themeColors.border }]}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="calendar-outline" size={20} color={colors.primary[500]} />
            <Text style={[styles.dateButtonText, { color: themeColors.text }]}>{formatDate(selectedDate)}</Text>
            <Ionicons name="chevron-down" size={18} color={themeColors.textTertiary} />
          </TouchableOpacity>
        )}

        {showDatePicker && (
          <DateTimePicker
            value={selectedDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            // The iOS calendar colours its digits from the SYSTEM appearance,
            // not the app's — in dark mode it drew white day numbers on this
            // white card, leaving only "today" visible. Same defect as the eSIM
            // date wheel; pin the variant to the surface it sits on.
            themeVariant={isDarkMode ? 'dark' : 'light'}
            minimumDate={TOMORROW}
            onChange={onDateChange}
            style={Platform.OS === 'ios' ? { height: 320 } : undefined}
          />
        )}
        </>
        )}
      </Card>

      {/* Participant counters */}
      <Card bordered style={{ backgroundColor: themeColors.card, borderColor: themeColors.border }}>
        <View style={styles.participantsHead}>
          <Text style={[styles.fieldLabel, { color: themeColors.text, marginBottom: 0 }]}>Participants</Text>
          {maxGroupSize ? (
            <Text style={[styles.maxGroupText, { color: themeColors.textTertiary }]}>Max {maxGroupSize} per group</Text>
          ) : null}
        </View>
        {/* Treks price by age (GST ₹100 at 15+, ₹50 at 5–14). */}
        <Counter
          label="Adults"
          sublabel={isTrekListing(activity) ? 'Age 15+' : 'Age 18+'}
          value={adults}
          min={1}
          max={maxGroupSize - children}
          onChange={setAdults}
        />
        <Counter
          label="Children"
          sublabel={`${isTrekListing(activity) ? 'Age 5–14' : 'Under 18'} · ${childPrice > 0 ? `${formatCurrency(childPrice)} each` : 'same price as adults'}`}
          value={children}
          min={0}
          max={maxGroupSize - adults}
          onChange={setChildren}
          last
        />
      </Card>

      {simpleOptions && (
        <View style={{ marginTop: spacing.lg }}>
          {renderBoarding()}
          {renderPriceCard()}
        </View>
      )}

    </View>
  );

  // --------------- STEP 2: Time Slots & Variants ---------------
  const renderStep2 = () => (
    <View style={styles.stepContent}>
      <Text style={[styles.stepTitle, { color: themeColors.text }]}>
        {/* With no slot or tier to pick, this step is just pickup and price. */}
        {variants.length === 0 && (hasDepartures || timeSlots.length === 0)
          ? (boardingPoints.length > 0 ? 'Choose Boarding Point' : 'Review Price')
          : 'Choose Your Experience'}
      </Text>

      {/* Time Slots — not shown for batch treks: the departure picked in step 1
          already says when it runs, and its slot is chosen automatically. */}
      {hasDepartures ? null : slotsLoading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={colors.primary[500]} />
          <Text style={[styles.loadingText, { color: themeColors.textSecondary }]}>Loading time slots...</Text>
        </View>
      ) : timeSlots.length > 0 ? (
        <View style={{ marginBottom: spacing.xl }}>
          <Text style={[styles.fieldLabel, { color: themeColors.text }]}>Available Time Slots</Text>
          {timeSlots.map((slot) => {
            const isSoldOut = (slot.capacity?.booked ?? 0) >= (slot.capacity?.total ?? Infinity);
            const spotsLeft = (slot.capacity?.total ?? 0) - (slot.capacity?.booked ?? 0);
            const isSelected = selectedSlot?._id === slot._id;

            return (
              <SelectableCard
                key={slot._id}
                selected={isSelected}
                disabled={isSoldOut}
                onPress={() => setSelectedSlot(slot)}
              >
                <View style={styles.slotRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.slotLabel, { color: themeColors.text }]}>{slot.label || 'Time Slot'}</Text>
                    <Text style={[styles.slotTime, { color: themeColors.textSecondary }]}>
                      {slotTimeLabel(slot)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {isSoldOut ? (
                      <Badge label="Sold Out" variant="error" />
                    ) : spotsLeft > 0 && spotsLeft <= 5 ? (
                      <Badge label={`${spotsLeft} spots left`} variant="warning" />
                    ) : spotsLeft > 0 ? (
                      <Text style={[styles.spotsText, { color: themeColors.textTertiary }]}>{spotsLeft} spots</Text>
                    ) : null}
                    {slot.priceModifier && slot.priceModifier !== 1 && (
                      <Badge
                        label={slot.priceModifier > 1 ? `${Math.round((slot.priceModifier - 1) * 100)}% extra` : `${Math.round((1 - slot.priceModifier) * 100)}% off`}
                        variant={slot.priceModifier > 1 ? 'warning' : 'success'}
                        style={{ marginTop: spacing.xs }}
                      />
                    )}
                  </View>
                </View>
              </SelectableCard>
            );
          })}
        </View>
      ) : null}

      {/* Variants */}
      {variantsLoading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={colors.primary[500]} />
          <Text style={[styles.loadingText, { color: themeColors.textSecondary }]}>Loading experience tiers...</Text>
        </View>
      ) : variants.length > 0 ? (
        <View style={{ marginBottom: spacing.xl }}>
          <Text style={[styles.fieldLabel, { color: themeColors.text }]}>Experience Tier</Text>
          {variants.map((variant) => {
            const isSelected = selectedVariant?._id === variant._id;
            const variantPrice = variant.pricing?.adultPrice ?? variant.price ?? basePrice;

            return (
              <SelectableCard
                key={variant._id}
                selected={isSelected}
                onPress={() => setSelectedVariant(variant)}
              >
                <View style={styles.variantHeader}>
                  <Text style={[styles.variantName, { color: themeColors.text }]}>{variant.name}</Text>
                  <Text style={styles.variantPrice}>{formatCurrency(variantPrice)}</Text>
                </View>
                {variant.description ? (
                  <Text style={[styles.variantDesc, { color: themeColors.textSecondary }]}>{variant.description}</Text>
                ) : null}
                {variant.highlights && variant.highlights.length > 0 && (
                  <View style={{ marginTop: spacing.sm }}>
                    {variant.highlights.slice(0, 3).map((h: string, i: number) => (
                      <View key={i} style={styles.variantHighlight}>
                        <Ionicons name="checkmark" size={14} color={colors.success} />
                        <Text style={[styles.variantHighlightText, { color: themeColors.textSecondary }]}>{h}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </SelectableCard>
            );
          })}
        </View>
      ) : null /* nothing to choose: say nothing rather than "no variant needed" */}

      {renderBoarding()}
      {renderPriceCard()}

    </View>
  );

  // --------------- STEP 3: Contact Details ---------------
  // A plain View: a KeyboardAvoidingView with flex:1 INSIDE the ScrollView was
  // capped at the screen's height on Android, so once the traveller cards made
  // the step taller, "Continue to payment" sat below the fold and could not be
  // scrolled to. The keyboard is handled around the whole ScrollView instead.
  const renderStep3 = () => (
    <View>
      <View style={styles.stepContent}>
        <Text style={[styles.stepTitle, { color: themeColors.text }]}>Contact Details</Text>
        {showTravellers && (
          <Text style={[styles.dateHint, { color: themeColors.textTertiary, marginTop: -6, marginBottom: 12 }]}>
            We send tickets and updates here.
          </Text>
        )}

        <TextInput
          label="Full Name"
          error={fieldErr.name}
          placeholder="Enter your full name"
          value={name}
          onChangeText={(v: string) => { setName(v); if (fieldErr.name) setFieldErr((e) => ({ ...e, name: undefined })); }}
          autoCapitalize="words"
          leftIcon={<Ionicons name="person-outline" size={18} color={themeColors.textTertiary} />}
        />

        <TextInput
          label="Email Address"
          error={fieldErr.email}
          placeholder="your@email.com"
          value={email}
          onChangeText={(v: string) => { setEmail(v); if (fieldErr.email) setFieldErr((e) => ({ ...e, email: undefined })); }}
          keyboardType="email-address"
          autoCapitalize="none"
          leftIcon={<Ionicons name="mail-outline" size={18} color={themeColors.textTertiary} />}
        />

        <TextInput
          label="Phone Number"
          error={fieldErr.phone}
          placeholder="+91 98765 43210"
          value={phone}
          onChangeText={phoneChange((v: string) => { setPhone(v); if (fieldErr.phone) setFieldErr((e) => ({ ...e, phone: undefined })); }, { allowPlus: true })}
          keyboardType="phone-pad"
          leftIcon={<Ionicons name="call-outline" size={18} color={themeColors.textTertiary} />}
        />

        {/* Who's going: traveller 1 (you, unless you untick it), then
            everyone else, each asked only what this trip needs */}
        {showTravellers && (
          <>
            <Text style={[styles.fieldLabel, { color: themeColors.text, marginTop: spacing.md, marginBottom: 4 }]}>
              Who&apos;s going?
            </Text>
            <Text style={[styles.dateHint, { color: themeColors.textTertiary, marginBottom: 12 }]}>
              The operator needs each traveller&apos;s name and age
              {tFields.gender ? ', gender' : ''}
              {tFields.govtId ? ' and a government ID for the permit' : ''}.
            </Text>
            <View style={[styles.travellerCard, { borderColor: themeColors.border, backgroundColor: themeColors.card }]}>
              <Text style={[styles.travellerTitle, { color: themeColors.text }]}>
                Traveller 1 {bookerTravels ? <Text style={{ color: themeColors.textTertiary, fontWeight: '600' }}>· you</Text> : null}
              </Text>
              <BookerTravelsRow value={bookerTravels} onChange={setBookerTravels} name={name} />
              {!bookerTravels ? (
                <View style={styles.travellerRow}>
                  <View style={{ flex: 1 }}>
                    <TextInput
                      label="Full name"
                      placeholder="As on their ID"
                      value={lead.name}
                      onChangeText={(v: string) => setLeadField({ name: v })}
                      autoCapitalize="words"
                    />
                  </View>
                  <View style={{ width: 84 }}>
                    <TextInput
                      label="Age"
                      placeholder="25"
                      value={lead.age}
                      onChangeText={(v: string) => setLeadField({ age: v.replace(/[^0-9]/g, '').slice(0, 3) })}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
              ) : tFields.age ? (
                <View style={{ width: 120 }}>
                  <TextInput
                    label="Your age"
                    placeholder="25"
                    value={lead.age}
                    onChangeText={(v: string) => setLeadField({ age: v.replace(/[^0-9]/g, '').slice(0, 3) })}
                    keyboardType="number-pad"
                  />
                </View>
              ) : null}
              <TravellerExtraFields fields={tFields} adult person={lead} onChange={setLeadField} />
              {tFields.emergency && (
                <View style={{ marginTop: 2 }}>
                  <Text style={[styles.emergencyLabel, { color: themeColors.textSecondary }]}>
                    Emergency contact (not on the trip)
                  </Text>
                  <TextInput
                    label="Name"
                    placeholder="Their full name"
                    value={emergency.name}
                    onChangeText={(v: string) => setEmergency((e) => ({ ...e, name: v }))}
                    autoCapitalize="words"
                  />
                  <TextInput
                    label="Phone"
                    placeholder="98765 43210"
                    value={emergency.phone}
                    onChangeText={phoneChange((v: string) => setEmergency((e) => ({ ...e, phone: v })), { allowPlus: true })}
                    keyboardType="phone-pad"
                  />
                </View>
              )}
            </View>
          </>
        )}

        {/* Everyone else: a name and an age each, plus what the trip asks */}
        {otherSlots.map((kind, i) => (
          <View key={`t-${i}`} style={[styles.travellerCard, { borderColor: themeColors.border, backgroundColor: themeColors.card }]}>
            <Text style={[styles.travellerTitle, { color: themeColors.text }]}>
              Traveller {i + 2} <Text style={{ color: themeColors.textTertiary, fontWeight: '600' }}>· {kind === 'adult' ? `Adult${trekAges ? ' (15+)' : ''}` : `Child${trekAges ? ' (5–14)' : ''}`}</Text>
            </Text>
            <View style={styles.travellerRow}>
              <View style={{ flex: 1 }}>
                <TextInput
                  label="Full name"
                  placeholder="As on their ID"
                  value={others[i]?.name || ''}
                  onChangeText={(v: string) => setOther(i, { name: v })}
                  autoCapitalize="words"
                />
              </View>
              <View style={{ width: 84 }}>
                <TextInput
                  label="Age"
                  placeholder={kind === 'adult' ? '25' : '10'}
                  value={others[i]?.age || ''}
                  onChangeText={(v: string) => setOther(i, { age: v.replace(/[^0-9]/g, '').slice(0, 3) })}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <TravellerExtraFields fields={tFields} adult={kind === 'adult'} person={others[i]} onChange={(p) => setOther(i, p)} />
          </View>
        ))}

        <TextInput
          label="Special Requests (optional)"
          placeholder="Any special requirements or requests..."
          value={specialRequests}
          onChangeText={setSpecialRequests}
          multiline
          numberOfLines={3}
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />

        {/* Booking summary mini card */}
        <Card bordered style={{ marginBottom: spacing.lg, backgroundColor: themeColors.surface, borderColor: themeColors.border }}>
          <Text style={[styles.fieldLabel, { marginBottom: spacing.sm, color: themeColors.text }]}>Booking Summary</Text>
          <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
            <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Date</Text>
            <Text style={[styles.summaryValue, { color: themeColors.text }]}>{formatDate(selectedDate)}</Text>
          </View>
          <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
            <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Participants</Text>
            <Text style={[styles.summaryValue, { color: themeColors.text }]}>
              {adults} adult{adults > 1 ? 's' : ''}
              {children > 0 ? `, ${children} child${children > 1 ? 'ren' : ''}` : ''}
            </Text>
          </View>
          {selectedSlot && !hasDepartures && (
            <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
              <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Time</Text>
              <Text style={[styles.summaryValue, { color: themeColors.text }]}>
                {slotTimeLabel(selectedSlot)}
              </Text>
            </View>
          )}
          {selectedVariant && (
            <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
              <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Tier</Text>
              <Text style={[styles.summaryValue, { color: themeColors.text }]}>{selectedVariant.name}</Text>
            </View>
          )}
          {boardingSummaryRow}
          <View style={[styles.summaryRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <Text style={[styles.summaryLabel, { fontWeight: fontWeight.bold, color: themeColors.text }]}>Total</Text>
            <Text style={[styles.summaryValue, { color: colors.primary[500], fontWeight: fontWeight.bold }]}>
              {formatCurrency(totalPrice)}
            </Text>
          </View>
        </Card>

        {/* Versioned legal acceptance — the server requires the full set for
            booking:activity or the create call is rejected with 400. */}
        <View style={fieldErr.terms ? styles.termsErrBox : undefined}>
          <LegalAcceptanceBlock
            vertical="activity"
            waiverRequired={!!(activity as any)?.safetyDeclarations?.requiresWaiver}
            value={acceptedLegalDocs}
            onChange={(v: any) => { setAcceptedLegalDocs(v); if (fieldErr.terms) setFieldErr((e) => ({ ...e, terms: undefined })); }}
          />
        </View>
        {fieldErr.terms ? (
          <View style={styles.termsErrRow}>
            <Ionicons name="alert-circle" size={16} color="#DC2626" />
            <Text style={styles.termsErrText}>{fieldErr.terms}</Text>
          </View>
        ) : null}

        {/* "Continue to payment" lives in the bottom bar. */}
        <View style={styles.stepFooter}>
          {!bookingLoading && !fieldErr.terms && !isAcceptanceComplete(acceptedLegalDocs, 'activity', {
            waiverRequired: !!(activity as any)?.safetyDeclarations?.requiresWaiver,
          }) && (
            <Text style={[styles.termsHint, { color: themeColors.textTertiary }]}>Tick the terms above to continue</Text>
          )}
        </View>
      </View>
    </View>
  );

  // --------------- STEP 4: Payment & Confirmation ---------------
  const renderStep4 = () => {
    if (bookingComplete) {
      return renderSuccessScreen();
    }

    return (
      <View style={styles.stepContent}>
        <Text style={[styles.stepTitle, { color: themeColors.text }]}>Payment</Text>

        {/* Booking summary */}
        <Card bordered style={{ marginBottom: spacing.xl, backgroundColor: themeColors.card, borderColor: themeColors.border }}>
          <Text style={[styles.fieldLabel, { color: themeColors.text }]}>Booking Summary</Text>
          <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
            <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Activity</Text>
            <Text style={[styles.summaryValue, { flex: 1, textAlign: 'right', color: themeColors.text }]} numberOfLines={2}>
              {activity.title}
            </Text>
          </View>
          <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
            <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Date</Text>
            <Text style={[styles.summaryValue, { color: themeColors.text }]}>{formatDate(selectedDate)}</Text>
          </View>
          {selectedSlot && !hasDepartures && (
            <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
              <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Time</Text>
              <Text style={[styles.summaryValue, { color: themeColors.text }]}>
                {slotTimeLabel(selectedSlot)}
              </Text>
            </View>
          )}
          <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
            <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Participants</Text>
            <Text style={[styles.summaryValue, { color: themeColors.text }]}>
              {adults} adult{adults > 1 ? 's' : ''}
              {children > 0 ? `, ${children} child${children > 1 ? 'ren' : ''}` : ''}
            </Text>
          </View>
          {selectedVariant && (
            <View style={[styles.summaryRow, { borderBottomColor: themeColors.border }]}>
              <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Tier</Text>
              <Text style={[styles.summaryValue, { color: themeColors.text }]}>{selectedVariant.name}</Text>
            </View>
          )}
          {boardingSummaryRow}
          {bookingRef && (
            <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
              <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>Reference</Text>
              <Text style={[styles.summaryValue, { fontWeight: fontWeight.bold, color: colors.primary[500] }]}>
                {bookingRef}
              </Text>
            </View>
          )}
        </Card>

        {/* Total */}
        <View style={[styles.paymentTotalRow, isDarkMode && { backgroundColor: 'rgba(249,115,22,0.12)' }]}>
          <Text style={[styles.paymentTotalLabel, { color: themeColors.text }]}>Amount to Pay</Text>
          <Text style={styles.paymentTotalAmount}>{formatCurrency(totalPrice)}</Text>
        </View>

        {/* Payment method selection */}
        <Text style={[styles.fieldLabel, { marginBottom: spacing.md, color: themeColors.text }]}>Payment Method</Text>

        <SelectableCard
          selected={paymentMethod === 'online'}
          onPress={() => setPaymentMethod('online')}
        >
          <View style={styles.paymentOptionRow}>
            <View style={[styles.paymentOptionIcon, { backgroundColor: themeColors.surface }]}>
              <Ionicons name="card-outline" size={24} color={colors.primary[500]} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.paymentOptionTitle, { color: themeColors.text }]}>Pay Online</Text>
                <Badge label="Recommended" variant="primary" style={{ marginLeft: spacing.sm }} />
              </View>
              <Text style={[styles.paymentOptionDesc, { color: themeColors.textTertiary }]}>
                Credit/Debit Card, UPI, Net Banking, Wallets
              </Text>
            </View>
          </View>
        </SelectableCard>

        <SelectableCard
          selected={paymentMethod === 'venue'}
          onPress={() => setPaymentMethod('venue')}
        >
          <View style={styles.paymentOptionRow}>
            <View style={[styles.paymentOptionIcon, { backgroundColor: themeColors.surface }]}>
              <Ionicons name="cash-outline" size={24} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.paymentOptionTitle, { color: themeColors.text }]}>Pay at Venue</Text>
              <Text style={[styles.paymentOptionDesc, { color: themeColors.textTertiary }]}>
                Cash or card payment at the activity location
              </Text>
            </View>
          </View>
        </SelectableCard>

        <View style={styles.stepFooter}>
          <Button
            title={paymentMethod === 'online' ? `Pay ${formatCurrency(totalPrice)}` : 'Confirm Booking'}
            onPress={handleConfirmPayment}
            loading={paymentLoading}
            disabled={paymentLoading}
            size="lg"
            fullWidth
            icon={
              <Ionicons
                name={paymentMethod === 'online' ? 'lock-closed' : 'checkmark-circle'}
                size={18}
                color="#ffffff"
              />
            }
          />
        </View>
      </View>
    );
  };

  // --------------- Success Screen ---------------
  const renderSuccessScreen = () => {
    const imgs: any[] = Array.isArray(activity?.images) ? activity.images : [];
    const raw = imgs.find((i) => i?.isPrimary)?.url || imgs[0]?.url || (typeof imgs[0] === 'string' ? imgs[0] : null);
    const place = [activity?.location?.city, activity?.location?.state].filter(Boolean).join(', ');
    return (
      <BookingSuccess
        title={activity.title}
        image={raw ? normalizeImageUrl(raw) || raw : null}
        place={place || undefined}
        date={selectedDate}
        dateLabel={formatDate(selectedDate)}
        timeLabel={selectedSlot && !hasDepartures ? slotTimeLabel(selectedSlot) : null}
        guestsLabel={`${adults} adult${adults > 1 ? 's' : ''}${children > 0 ? `, ${children} child${children > 1 ? 'ren' : ''}` : ''}`}
        totalLabel={formatCurrency(totalPrice)}
        bookingRef={bookingRef}
        instant={!!bookingData?.isInstantBooking}
        payAtVenue={paymentMethod === 'venue'}
        onViewBookings={() => router.replace('/bookings')}
        onBackToActivity={() => router.replace(`/activity/${activityId}`)}
      />
    );
  };

  // =========================================================================
  // MAIN RENDER
  // =========================================================================

  const stepRenderers = [renderStep1, renderStep2, renderStep3, renderStep4];
  const barBottom = Math.max(12, insets.bottom + 6);

  // The bottom bar's button: the same checks each step's own Continue ran.
  const barAction = step === 2
    // "Continue", like the other steps: the stepper already says Payment is
    // next, and the longer label squeezed the total and dates off the bar.
    ? { title: 'Continue', onPress: handleCreateBooking, loading: bookingLoading, disabled: bookingLoading }
    : step === 1
      ? { title: 'Continue', onPress: () => { if (validateStep2()) goNext(); }, loading: false, disabled: false }
      : { title: 'Continue', onPress: () => { if (validateStep1() && (!simpleOptions || validateStep2())) goNext(); }, loading: false, disabled: false };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: themeColors.background }]} edges={['top']}>
      {/* Header */}
      {!bookingComplete && (
        <View style={[styles.header, { borderBottomColor: themeColors.border }]}>
          <TouchableOpacity
            onPress={backOneStep}
            style={styles.headerBack}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={22} color={themeColors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: themeColors.text }]} numberOfLines={1}>
            {step === 3 && bookingComplete ? 'Confirmed' : activity.title}
          </Text>
          <View style={{ width: 40 }} />
        </View>
      )}

      {/* Step indicator */}
      {!bookingComplete && (
        <Stepper
          steps={simpleOptions ? ['Trip', 'Travellers', 'Payment'] : ['Date', 'Options', 'Travellers', 'Payment']}
          currentStep={simpleOptions ? (step === 0 ? 0 : step - 1) : step}
        />
      )}

      {/* Step content. The keyboard is handled here, around the scroller: iOS
          pads it; Android resizes the window itself (adjustResize). */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
      >
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 100 }}
        >
          {stepRenderers[step]()}
        </ScrollView>

        {/* The live total, on every step before payment */}
        {!bookingComplete && step <= 2 && (
          <View style={[styles.totalBar, { backgroundColor: themeColors.card, borderTopColor: themeColors.border, paddingBottom: barBottom }]}>
            {/* The total and who it's for on the left; the step's one action on
                the right, always in reach (it used to sit below every pickup
                point, so people had to scroll to find it). */}
            <View style={{ flex: 1 }}>
              {priceLoading && priceBreakdown == null ? (
                <ActivityIndicator color={themeColors.textTertiary} style={{ alignSelf: 'flex-start' }} />
              ) : (
                <Text style={[styles.totalBarAmount, { color: themeColors.text }]}>{formatCurrency(totalPrice)}</Text>
              )}
              <Text style={[styles.totalBarPeople, { color: themeColors.textSecondary }]} numberOfLines={1}>{peopleLine}</Text>
              <Text style={[styles.totalBarHint, { color: themeColors.textTertiary }]} numberOfLines={1}>
                {priceBreakdown?.totalPayable != null ? 'incl. GST & fees' : 'estimate'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={barAction.onPress}
              disabled={barAction.disabled}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ disabled: barAction.disabled }}
              style={[styles.barBtn, { backgroundColor: bk.bg }, barAction.disabled && { opacity: 0.4 }]}
            >
              {barAction.loading ? (
                <ActivityIndicator color={bk.fg} />
              ) : (
                <>
                  <Text style={[styles.barBtnText, { color: bk.fg }]}>{barAction.title}</Text>
                  <Ionicons name="arrow-forward" size={17} color={bk.fg} />
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ===========================================================================
// Styles
// ===========================================================================

const styles = StyleSheet.create({
  dateHint: { fontSize: 12.5, marginTop: -4, marginBottom: 10 },
  termsHint: { fontSize: 12.5, textAlign: 'center', marginTop: 8 },
  totalBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.xl, paddingVertical: 12, borderTopWidth: 1 },
  totalBarPeople: { fontSize: 13, fontWeight: '600' },
  totalBarHint: { fontSize: 11.5, marginTop: 1 },
  totalBarAmount: { fontSize: 20, fontWeight: '800' },
  barBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, minHeight: 50, borderRadius: 999, justifyContent: 'center' },
  barBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  participantsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  pickupCard: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  pickupRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14, minHeight: 56 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  pickupName: { fontSize: 15, fontWeight: '700' },
  termsErrBox: { borderWidth: 1.5, borderColor: '#DC2626', borderRadius: 16 },
  termsErrRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  termsErrText: { fontSize: 13, color: '#DC2626', fontWeight: '600' },
  departNote: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  departNoteTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  departNoteSub: { fontSize: 12.5, lineHeight: 18 },
  pickupAddr: { fontSize: 12.5, marginTop: 2 },
  pickupMap: { fontSize: 13, fontWeight: '700' },
  travellerCard: { borderWidth: 1, borderRadius: 16, padding: 14, paddingBottom: 2, marginBottom: 14 },
  travellerTitle: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  travellerRow: { flexDirection: 'row', gap: 10 },
  emergencyLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  headerBack: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
    textAlign: 'center',
  },

  // Step content
  stepContent: {
    // Without an explicit width this plain View sizes to its widest child
    // instead of the screen, so Card shrinks and the flex:1 coupon input
    // collapsed to an unlabelled sliver next to the Apply button.
    width: '100%',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  stepTitle: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginBottom: spacing.xl,
  },
  stepFooter: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },

  // Field label
  fieldLabel: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  // alignSelf:'stretch' is the load-bearing bit: a row with no width sizes to
  // its content, so the flex:1 input had nothing to fill and collapsed to a
  // sliver with the Apply button overlapping it.
  couponRow: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.sm },
  // Sizes the shared-ui TextInput's OUTER container; the wrapper already draws
  // the border and padding, so this only needs to claim the row's free space.
  couponInputWrap: { flex: 1, marginBottom: 0 },
  couponApply: {
    backgroundColor: colors.primary[500],
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.md,
  },
  couponApplyText: { color: '#fff', fontSize: fontSize.sm, fontWeight: fontWeight.bold },
  couponApplied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(5,150,105,0.08)',
  },
  couponAppliedText: { flex: 1, color: '#059669', fontSize: fontSize.sm, fontWeight: fontWeight.bold },
  couponRemove: { color: colors.error, fontSize: fontSize.xs, fontWeight: fontWeight.semibold as any },
  couponErrorText: { color: colors.error, fontSize: fontSize.xs, marginBottom: spacing.sm },

  // Date button (Android)
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    marginTop: spacing.sm,
  },
  dateButtonText: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
    marginLeft: spacing.md,
  },

  // Total participants
  totalParticipants: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  totalParticipantsText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  maxGroupText: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
  },

  // Time slots
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slotLabel: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  slotTime: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  spotsText: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
  },

  // Variants
  variantHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  variantName: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  variantPrice: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },
  variantDesc: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  variantHighlight: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  variantHighlightText: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },

  // Loading & empty
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    marginBottom: spacing.lg,
  },
  loadingText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginLeft: spacing.md,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    backgroundColor: colors.gray[50],
    borderRadius: borderRadius.lg,
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    textAlign: 'center',
  },

  // Price
  divider: {
    height: 1,
    backgroundColor: colors.gray[200],
    marginVertical: spacing.sm,
  },
  priceSimple: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  priceSimpleLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  priceSimpleValue: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },

  // Summary rows
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  summaryLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: colors.text,
  },

  // Payment
  paymentTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.primary[50],
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.xl,
  },
  paymentTotalLabel: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  paymentTotalAmount: {
    fontSize: fontSize['2xl'],
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
  },
  paymentOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentOptionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.gray[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  paymentOptionTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  paymentOptionDesc: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 2,
  },

  // Success screen
  successContainer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing['4xl'],
    alignItems: 'center',
  },
  successIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  successTitle: {
    fontSize: fontSize['2xl'],
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  successSubtext: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  refContainer: {
    backgroundColor: colors.gray[50],
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    marginBottom: spacing.lg,
    width: '100%',
    borderWidth: 1,
    borderColor: colors.gray[200],
    borderStyle: 'dashed',
  },
  refLabel: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginBottom: spacing.xs,
  },
  refValue: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.primary[500],
    letterSpacing: 1,
  },
  venuePayNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.infoLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xl,
    width: '100%',
  },
  venuePayNoteText: {
    fontSize: fontSize.sm,
    color: colors.info,
    marginLeft: spacing.sm,
    flex: 1,
  },
});

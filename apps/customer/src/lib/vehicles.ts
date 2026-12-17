// Vehicle rentals: the rules the website's /transport pages follow, for the app.
//
// The server (server/controllers/vehicleListingController.js and
// transportBookingController.js) is the source of truth for names and prices.
// A listing has a title, a city inside `location` and a rate in
// `pricing.dailyRate`; a listing opens by its slug, never its _id; a self-drive
// booking must say who drives; and the price is the server's own estimate,
// which adds GST and the platform fee.
//
// Pure functions only, so they run in `npm test`.

export type ServiceType = 'self_drive_4wheeler' | 'self_drive_2wheeler' | 'chauffeur_driven';

export type PickupPoint = {
  _id?: string;
  name?: string;
  address?: string;
  coordinates?: { lat?: number; lng?: number } | null;
  isAirport?: boolean;
  isRailway?: boolean;
  deliveryCharge?: number;
  availableForPickup?: boolean;
  availableForDrop?: boolean;
  isActive?: boolean;
};

export type Vehicle = {
  _id: string;
  slug?: string;
  title?: string;
  description?: string;
  serviceType?: ServiceType | string;
  vehicleType?: string;
  primaryImage?: string;
  images?: { url?: string }[];
  business?: { businessName?: string } | null;
  location?: { city?: string; state?: string; pickupPoints?: PickupPoint[] } | null;
  vehicleDetails?: {
    make?: string;
    model?: string;
    year?: number;
    seatingCapacity?: number;
    luggageCapacity?: number;
    fuelType?: string;
    transmission?: string;
    acAvailable?: boolean;
    features?: string[];
  } | null;
  twoWheelerDetails?: { engineCC?: number; helmetProvided?: boolean; helmetCount?: number } | null;
  pricing?: {
    dailyRate?: number;
    originalDailyRate?: number;
    hourlyRate?: number;
    perKmRate?: number;
    minimumKm?: number;
    excessKmRate?: number;
    securityDeposit?: number;
    fuelPolicy?: string;
  } | null;
  customerRequirements?: { minimumAge?: number } | null;
  cancellationPolicy?: string;
  rating?: { average?: number; count?: number } | null;
  unitsLeft?: number;
};

export type PriceEstimate = {
  duration?: number;
  rentalAmount?: number;
  driverCharges?: number;
  deliveryCharges?: number;
  gstPercent?: number;
  gstAmount?: number;
  platformFee?: number;
  securityDeposit?: number;
  totalAmount?: number;
};

// ── Listing ────────────────────────────────────────────────────────────────

/** The list's filter chips. `serviceType` is the query the server reads. */
export const VEHICLE_FILTERS: { key: string; label: string; icon: string; serviceType?: ServiceType }[] = [
  { key: 'all', label: 'All', icon: 'apps-outline' },
  { key: 'cars', label: 'Self-drive cars', icon: 'car-outline', serviceType: 'self_drive_4wheeler' },
  { key: 'bikes', label: 'Bikes & scooters', icon: 'bicycle-outline', serviceType: 'self_drive_2wheeler' },
  { key: 'driver', label: 'With driver', icon: 'person-outline', serviceType: 'chauffeur_driven' },
];

export const rupees = (n?: number | null) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

const WORDS: Record<string, string> = {
  suv: 'SUV', muv: 'MUV', cng: 'CNG', ev: 'EV',
  self_drive_4wheeler: 'Self-drive car',
  self_drive_2wheeler: 'Self-drive bike',
  chauffeur_driven: 'With driver',
};
/** 'hatchback' → 'Hatchback', 'suv' → 'SUV'; '' for nothing. */
export function word(v?: string | null): string {
  if (!v) return '';
  if (WORDS[v]) return WORDS[v];
  const t = v.replace(/_/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const isTwoWheeler = (v?: { serviceType?: string } | null) => v?.serviceType === 'self_drive_2wheeler';
export const isSelfDrive = (v?: { serviceType?: string } | null) => /^self_drive/.test(v?.serviceType || '');

export const vehicleName = (v?: Vehicle | null) =>
  v?.title || [v?.vehicleDetails?.make, v?.vehicleDetails?.model].filter(Boolean).join(' ') || 'Vehicle';

export const vehiclePlace = (v?: Vehicle | null) =>
  [v?.location?.city, v?.location?.state].filter(Boolean).join(', ');

export function vehiclePhotos(v?: Vehicle | null): string[] {
  const all = [...(v?.images || []).map((i) => i?.url), v?.primaryImage].filter((u): u is string => !!u);
  return [...new Set(all)];
}

/** "₹1,900" and "a day", with the rate it was before a discount. */
export function vehicleRate(v?: Vehicle | null): { price: string; per: string; was?: string } | null {
  const p = v?.pricing || {};
  if (Number(p.dailyRate) > 0) {
    const was = Number(p.originalDailyRate) > Number(p.dailyRate) ? rupees(p.originalDailyRate) : undefined;
    return { price: rupees(p.dailyRate), per: 'a day', was };
  }
  if (Number(p.hourlyRate) > 0) return { price: rupees(p.hourlyRate), per: 'an hour' };
  if (Number(p.perKmRate) > 0) return { price: rupees(p.perKmRate), per: 'a km' };
  return null;
}

/** The app books by the day. A listing with no daily rate would come to ₹0. */
export const canBook = (v?: Vehicle | null) => Number(v?.pricing?.dailyRate) > 0 && !!v?.slug;

/** "250 km a day included, then ₹8 a km, paid at the shop"; '' when the shop set no limit. */
export function kmRule(v?: Vehicle | null): string {
  const km = Number(v?.pricing?.minimumKm) || 0;
  if (!(km > 0)) return '';
  const extra = Number(v?.pricing?.excessKmRate) || Number(v?.pricing?.perKmRate) || 0;
  return `${km} km a day included${extra > 0 ? `, then ${rupees(extra)} a km, paid at the shop` : ''}.`;
}

/** Same policy the server refunds by (transportPricingCalculator.calculateRefund). */
export function cancelRule(policy?: string | null): string {
  switch (policy) {
    case 'flexible': return 'Full refund up to 24 hours before pickup, half after that.';
    case 'moderate': return 'Full refund up to 48 hours before pickup, half up to 24 hours, nothing after that.';
    case 'strict': return 'Half the money back up to 72 hours before pickup, nothing after that.';
    case 'non_refundable': return 'No refund if you cancel.';
    default: return '';
  }
}

// ── Where ──────────────────────────────────────────────────────────────────

const usable = (v?: Vehicle | null) => (v?.location?.pickupPoints || []).filter((p) => p.isActive !== false && p._id);
export const pickupPointsOf = (v?: Vehicle | null) => usable(v).filter((p) => p.availableForPickup !== false);
export const dropPointsOf = (v?: Vehicle | null) => usable(v).filter((p) => p.availableForDrop !== false);

/** The first point with no charge: nobody should pay for delivery by accident. */
export const firstFreePoint = (points: PickupPoint[]) => points.find((p) => !(Number(p.deliveryCharge) > 0))?._id || '';

/** The shop's own place, for a listing with no pickup points. */
export const shopPlace = (v?: Vehicle | null) =>
  `${v?.business?.businessName || 'The rental shop'}${v?.location?.city ? `, ${v.location.city}` : ''}`;

export function pointName(v: Vehicle | null | undefined, id: string): string {
  const p = usable(v).find((x) => String(x._id) === String(id));
  return p ? [p.name, p.address].filter(Boolean).join(', ') : '';
}

// ── When ───────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
/** Local-time "YYYY-MM-DD"; toISOString() would shift the day east of UTC. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function dayToDate(iso?: string | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

export function addDays(iso: string, n: number): string {
  const d = dayToDate(iso);
  if (!d) return '';
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

/** "Sun, 10 Jan" */
export function shortDay(iso?: string | null): string {
  const d = dayToDate(iso);
  return d ? d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
}

/** "14:00" → "2 pm" */
export function clock(t?: string | null): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  if (!m) return '';
  const h = +m[1];
  return `${h % 12 || 12}${m[2] === '00' ? '' : `:${m[2]}`} ${h >= 12 ? 'pm' : 'am'}`;
}

/** Shop hours: 7 am to 9 pm, on the hour. */
export const RENTAL_TIMES = Array.from({ length: 15 }, (_, i) => `${pad(i + 7)}:00`);

/** Pickup times still to come: today's earlier hours can't be booked. */
export function pickupTimes(day: string, now: Date): string[] {
  if (day !== isoDay(now)) return RENTAL_TIMES;
  return RENTAL_TIMES.filter((t) => Number(t.slice(0, 2)) > now.getHours());
}

// ── Booking ────────────────────────────────────────────────────────────────

export type RentalForm = {
  pickupDate: string;
  dropDate: string;
  pickupTime: string;
  dropTime: string;
  /** Pickup point ids; '' is the shop's own place. */
  pickupPointId: string;
  dropPointId: string;
  /** Typed places, for a car that comes with a driver. */
  pickupText: string;
  dropText: string;
  name: string;
  age: string;
  phone: string;
  email: string;
};

export const minDriverAge = (v?: Vehicle | null) => Math.max(18, Number(v?.customerRequirements?.minimumAge) || 18);

/** What's still missing on the dates step, in words; null when it's fine. */
export function tripProblem(v: Vehicle | null | undefined, f: RentalForm, now: Date): string | null {
  if (!f.pickupDate) return 'Pick the day you collect it';
  if (f.pickupDate < isoDay(now)) return 'The pickup day has passed';
  if (!f.dropDate) return 'Pick the day you return it';
  if (f.dropDate < f.pickupDate) return 'The return day is before the pickup day';
  if (!pickupTimes(f.pickupDate, now).includes(f.pickupTime)) return 'Pick a time you collect it';
  if (f.dropDate === f.pickupDate && f.dropTime <= f.pickupTime) return 'The return time is before the pickup time';
  if (!isSelfDrive(v) && !f.pickupPointId && f.pickupText.trim().length < 3) return 'Add where the driver picks you up';
  return null;
}

/** The server's own checks on who drives, before it has to refuse the booking. */
export function driverProblem(v: Vehicle | null | undefined, f: RentalForm): string | null {
  const self = isSelfDrive(v);
  if (f.name.trim().length < 2) return self ? "Add the driver's full name, as on the licence" : 'Add your name';
  if (self) {
    const age = Number.parseInt(f.age, 10);
    const min = minDriverAge(v);
    if (!Number.isInteger(age)) return "Add the driver's age";
    if (age < min) return `This ${isTwoWheeler(v) ? 'bike' : 'car'} needs a driver aged ${min} or over`;
    if (age > 80) return "Check the driver's age";
  }
  if (f.phone.replace(/\D/g, '').length < 10) return 'Add a 10-digit phone number';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return 'Add an email address for the booking';
  return null;
}

/** Query for GET /vehicles/:id/price-estimate. */
export function estimateQuery(f: RentalForm) {
  return {
    bookingType: 'daily',
    pickupDate: f.pickupDate,
    dropDate: f.dropDate,
    pickupTime: f.pickupTime,
    dropTime: f.dropTime,
    pickupPointId: f.pickupPointId || undefined,
    dropPointId: f.dropPointId || undefined,
  };
}

/** Body for POST /transport-bookings. */
export function bookingBody(
  v: Vehicle,
  f: RentalForm,
  opts: { phone: string; legal: { slug: string; version: string }[] },
) {
  const place = (id: string, typed: string) => {
    if (id) return pointName(v, id);
    return isSelfDrive(v) ? shopPlace(v) : typed.trim();
  };
  const from = place(f.pickupPointId, f.pickupText);
  return {
    vehicleListingId: v._id,
    bookingType: 'daily',
    tripDetails: {
      pickupDate: f.pickupDate,
      dropDate: f.dropDate,
      pickupTime: f.pickupTime,
      dropTime: f.dropTime,
      pickupLocation: { name: from },
      // Left empty, it goes back to where it was collected
      dropLocation: { name: place(f.dropPointId, f.dropText) || from },
      ...(f.pickupPointId ? { pickupPointId: f.pickupPointId } : {}),
      ...(f.dropPointId ? { dropPointId: f.dropPointId } : {}),
    },
    passengers: { count: 1 },
    ...(isSelfDrive(v) ? { driver: { name: f.name.trim(), age: Number.parseInt(f.age, 10), phone: opts.phone } } : {}),
    customerName: f.name.trim(),
    customerEmail: f.email.trim(),
    customerPhone: opts.phone,
    acceptedLegalDocs: opts.legal,
  };
}

/** The lines of the bill; the total is the server's, never added up here. */
export function priceLines(e?: (PriceEstimate & { subtotal?: number; markupAmount?: number }) | null): { label: string; amount: number }[] {
  if (!e) return [];
  const days = Math.max(1, Number(e.duration) || 1);
  const rental = Number(e.rentalAmount ?? (Number(e.subtotal) || 0) + (Number(e.markupAmount) || 0)) || 0;
  const lines = [
    { label: `Rental for ${days} day${days === 1 ? '' : 's'}`, amount: rental },
    { label: `GST (${e.gstPercent || 5}%)`, amount: Number(e.gstAmount) || 0 },
    { label: 'Platform fee', amount: Number(e.platformFee) || 0 },
  ];
  return lines.filter((l) => l.amount > 0);
}

// ── A booking, once made ───────────────────────────────────────────────────

export type RideBooking = {
  _id: string;
  bookingReference?: string;
  status: string;
  bookingType?: string;
  serviceType?: string;
  createdAt?: string;
  paymentDeadlineAt?: string | null;
  tripDetails?: {
    pickupDate?: string;
    dropDate?: string;
    pickupTime?: string;
    dropTime?: string;
    pickupLocation?: { name?: string; address?: string; city?: string } | null;
    dropLocation?: { name?: string; address?: string; city?: string } | null;
  } | null;
  vehicleSnapshot?: { title?: string; make?: string; model?: string; primaryImage?: string; businessName?: string; cancellationPolicy?: string } | null;
  vehicleListing?: { slug?: string; title?: string; images?: { url?: string }[]; location?: Vehicle['location'] } | null;
  business?: { businessName?: string; contact?: { phone?: string } } | null;
  selfDriveDetails?: { driver?: { name?: string; age?: number; phone?: string } | null } | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  pricing?: (PriceEstimate & { subtotal?: number; markupAmount?: number; depositStatus?: string }) | null;
  payment?: { status?: string; paidAmount?: number; paidAt?: string | null } | null;
  cancellation?: { requestedBy?: string; reason?: string; refundStatus?: string } | null;
};

export type RideTone = 'good' | 'warn' | 'bad' | 'plain';

const CAB_TYPES = ['one_way', 'round_trip', 'airport_transfer_cab'];

/** Rentals only. Outstation cabs share the server's list but are paid and
 *  cancelled by other rules and have no booking page, on the website either. */
export const rentalsOnly = (list: RideBooking[]) => list.filter((b) => b && !CAB_TYPES.includes(b.bookingType || ''));

/** Held but unpaid, and the 15 minutes aren't up. */
export function canPayRide(b: RideBooking | null | undefined, now: Date): boolean {
  if (!b || !['pending', 'payment_pending'].includes(b.status) || b.payment?.status === 'paid') return false;
  return !b.paymentDeadlineAt || new Date(b.paymentDeadlineAt) > now;
}

export const canCancelRide = (b?: RideBooking | null) =>
  !!b && ['pending', 'payment_pending', 'confirmed', 'driver_assigned', 'vehicle_ready'].includes(b.status);

export function rideStatus(b: RideBooking, now: Date): { label: string; tone: RideTone } {
  const paid = b.payment?.status === 'paid';
  switch (b.status) {
    case 'pending':
    case 'payment_pending':
      if (paid) return { label: 'Confirming', tone: 'warn' };
      return canPayRide(b, now) ? { label: 'Not paid yet', tone: 'warn' } : { label: 'Expired', tone: 'plain' };
    case 'confirmed': return { label: 'Confirmed', tone: 'good' };
    case 'driver_assigned': return { label: 'Driver assigned', tone: 'good' };
    case 'vehicle_ready': return { label: 'Ready to collect', tone: 'good' };
    case 'in_progress': return { label: 'On the road', tone: 'good' };
    case 'completed': return { label: 'Completed', tone: 'plain' };
    case 'cancelled':
      // The server cancels a booking nobody paid for within 15 minutes
      return b.cancellation?.requestedBy === 'system' && !b.payment?.paidAt
        ? { label: 'Expired', tone: 'plain' }
        : { label: 'Cancelled', tone: 'bad' };
    case 'expired': return { label: 'Expired', tone: 'plain' };
    case 'refunded':
    case 'auto_refunded': return { label: 'Refunded', tone: 'plain' };
    case 'no_show': return { label: 'Not collected', tone: 'bad' };
    default: return { label: word(b.status) || 'In progress', tone: 'plain' };
  }
}

export function rideTitle(b: RideBooking): string {
  const s = b.vehicleSnapshot || {};
  return s.title || b.vehicleListing?.title || [s.make, s.model].filter(Boolean).join(' ') || 'Vehicle';
}

export const ridePhoto = (b: RideBooking) =>
  b.vehicleSnapshot?.primaryImage || b.vehicleListing?.images?.find((i) => i?.url)?.url || '';

/** "Sun, 10 Jan to Tue, 12 Jan" */
export function rideDates(b: RideBooking): string {
  const a = b.tripDetails?.pickupDate?.slice(0, 10);
  const z = b.tripDetails?.dropDate?.slice(0, 10);
  if (!a) return '';
  return z && z !== a ? `${shortDay(a)} to ${shortDay(z)}` : shortDay(a);
}

export const rideTotal = (b: RideBooking) => Number(b.payment?.paidAmount) || Number(b.pricing?.totalAmount) || 0;

type Tab = 'all' | 'upcoming' | 'confirmed' | 'completed' | 'cancelled';
const ACTIVE = ['confirmed', 'driver_assigned', 'vehicle_ready', 'in_progress'];

export function filterRides(list: RideBooking[], tab: Tab, now: Date = new Date()): RideBooking[] {
  if (tab === 'all') return list;
  return list.filter((b) => {
    if (tab === 'completed') return b.status === 'completed';
    if (tab === 'cancelled') {
      return ['cancelled', 'refunded', 'auto_refunded', 'expired', 'no_show'].includes(b.status)
        || rideStatus(b, now).label === 'Expired';
    }
    if (tab === 'confirmed') return ACTIVE.includes(b.status);
    const ends = (b.tripDetails?.dropDate || b.tripDetails?.pickupDate || '').slice(0, 10);
    return (ACTIVE.includes(b.status) || canPayRide(b, now)) && (!ends || ends >= isoDay(now));
  });
}

// The plain rules behind the hotel screens: the search and its route params,
// dates, rooms and guests, filters, sorting, and what a price line says. The
// website has the same in travel-ai-nextjs/components/hotelBooking
// (hotelFormat.js, HotelFilters.jsx, mixHotels.js); keep the two in step.
//
// Dates are calendar days ("2026-12-15"), read as text, so the phone's
// timezone can't move a check-in.

// ---- types --------------------------------------------------------------------

export type Party = { adults: number; childAges: number[] };

export type HotelQuery = {
  /** TBO's city code; '' searches partner hotels by place name only. */
  cityCode: string;
  cityName: string;
  /** A spot picked inside the city (area, landmark, hotel) and its "lat,lng". */
  place?: string | null;
  near?: string | null;
  checkIn: string;
  checkOut: string;
  rooms: Party[];
};

export type GoogleScore = { rating?: number | null; count?: number | null; url?: string | null };
export type HotelPrice = { total: number; perNight: number; nights?: number; roomName?: string; mealPlan?: string };

/** One of our partner hotels: rates we hold, booked on request. */
export type OwnHotel = {
  id: string;
  source: 'own';
  name: string;
  city?: string;
  area?: string | null;
  state?: string | null;
  address?: string | null;
  starRating?: number | null;
  mealPlans?: string[];
  mapsUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  pilgrim?: { lift?: boolean; stepFree?: boolean; veg?: boolean; pureVeg?: boolean; note?: string | null } | null;
  google?: GoogleScore | null;
  photoQuery?: string;
  price?: HotelPrice | null;
  distanceKm?: number | null;
  rooms?: OwnRoom[];
};
export type OwnOption = { mealPlan: string; label: string; total: number | null; perNight: number | null; instant?: boolean };
export type OwnRoom = { name: string; maxOccupancy?: number | null; options: OwnOption[] };

/** A TBO hotel in a live search: booked and paid for at once. */
export type TboHotel = {
  code: string;
  name: string;
  stars?: number | null;
  address?: string | null;
  area?: string | null;
  nearby?: string | null;
  lat?: number | null;
  lng?: number | null;
  image?: string | null;
  price: HotelPrice;
  refundable?: boolean;
  meals?: string[];
  cheapestMeal?: string;
  cheapestRefundable?: boolean;
  freeCancelUntil?: string | null;
  promotions?: string[];
  optionCount?: number;
  amenities?: Record<string, boolean>;
  google?: GoogleScore | null;
  distanceKm?: number | null;
};

export type HotelOption = {
  id: string;
  names: string[];
  meal: string;
  mealLabel: string;
  inclusions?: string[];
  refundable?: boolean;
  freeToCancel?: boolean;
  freeCancelUntil?: string | null;
  cancelText?: string[];
  promotions?: string[];
  payAtHotel?: PayAtHotelItem[];
  price: { total: number; perNight: number };
  room?: { photos?: string[]; size?: string | null; summary?: string | null; features?: { label: string; text: string }[] } | null;
  roomInfo?: { bed?: string | null; view?: string | null; amenities?: string[]; note?: string | null } | null;
};
export type PayAtHotelItem = { description?: string; price: number; currency?: string; room?: number };

export type ListItem = { kind: 'tbo'; hotel: TboHotel } | { kind: 'own'; hotel: OwnHotel };

// ---- money --------------------------------------------------------------------

/** 1234567 → "₹12,34,567" (grouped here: not every phone's JS engine groups the Indian way). */
export function inr(n: number | null | undefined): string {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v));
  const tail = s.slice(-3);
  const head = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${v < 0 ? '−' : ''}₹${head ? `${head},` : ''}${tail}`;
}

// ---- dates --------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;
const utc = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);

/** Today in India, where the hotels' day is counted from. */
export function todayIST(now = Date.now()): string {
  return new Date(now + 5.5 * 3600000).toISOString().slice(0, 10);
}
export function addDays(ymd: string, n: number): string {
  return new Date(utc(ymd) + n * DAY_MS).toISOString().slice(0, 10);
}
export function nightsBetween(a?: string | null, b?: string | null): number {
  if (!DATE.test(a || '') || !DATE.test(b || '')) return 0;
  return Math.round((utc(b as string) - utc(a as string)) / DAY_MS);
}
/** "Wed, 20 Jan" */
export function fmtDay(ymd?: string | null): string {
  const d = String(ymd || '').slice(0, 10);
  if (!DATE.test(d)) return '';
  return `${DOW[new Date(utc(d)).getUTCDay()]}, ${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
}
/** "Wed, 20 Jan 2027" */
export function fmtDayLong(ymd?: string | null): string {
  const s = fmtDay(ymd);
  return s ? `${s} ${String(ymd).slice(0, 4)}` : '';
}
/** "2026-12-14T00:00:00" → "14 Dec" */
export function fmtShort(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]}` : '';
}
/** "20–22 Jan", "30 Jan – 2 Feb" */
export function fmtRange(a?: string | null, b?: string | null): string {
  if (!DATE.test(a || '') || !DATE.test(b || '')) return '';
  return a!.slice(0, 7) === b!.slice(0, 7) ? `${+a!.slice(8)}–${fmtShort(b)}` : `${fmtShort(a)} – ${fmtShort(b)}`;
}
/**
 * "Fri, 18 Dec, 2:00 pm" in India time. The hotel's own deadlines come with no
 * zone and are India time already.
 */
export function fmtWhen(iso?: string | null): string {
  if (!iso) return '';
  const t = Date.parse(/[zZ]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso.length === 10 ? `${iso}T00:00:00` : iso}+05:30`);
  if (Number.isNaN(t)) return '';
  const s = new Date(t + 5.5 * 3600000).toISOString();
  const h = +s.slice(11, 13);
  return `${fmtDay(s.slice(0, 10))}, ${h % 12 || 12}:${s.slice(14, 16)} ${h < 12 ? 'am' : 'pm'}`;
}

export const MAX_NIGHTS = 30;
export const MAX_AHEAD_DAYS = 364;

/** The next Friday (today counts) and the Sunday after it. */
export function comingWeekend(today = todayIST()): { checkIn: string; checkOut: string } {
  let d = today;
  while (new Date(utc(d)).getUTCDay() !== 5) d = addDays(d, 1);
  return { checkIn: d, checkOut: addDays(d, 2) };
}

/** A stay that can still be searched: from today, 1 to 30 nights; else a week from now for two nights. */
export function usableStay(checkIn?: string | null, checkOut?: string | null, today = todayIST()): { checkIn: string; checkOut: string } {
  const n = nightsBetween(checkIn, checkOut);
  if (n >= 1 && n <= MAX_NIGHTS && checkIn! >= today && nightsBetween(today, checkIn) <= MAX_AHEAD_DAYS) return { checkIn: checkIn!, checkOut: checkOut! };
  return { checkIn: addDays(today, 7), checkOut: addDays(today, 9) };
}

/** The days of one month for the calendar: blanks up to the 1st, then every date. */
export function monthCells(year: number, month: number): (string | null)[] {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lead = new Date(utc(first)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${first.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)];
}

/**
 * A tap on the calendar. The first tap sets check-in, the next check-out; a tap
 * on or before check-in starts again; a stay longer than 30 nights stops at 30.
 */
export function pickDay(cur: { checkIn: string | null; checkOut: string | null }, day: string): { checkIn: string | null; checkOut: string | null } {
  if (!cur.checkIn || cur.checkOut || day <= cur.checkIn) return { checkIn: day, checkOut: null };
  return { checkIn: cur.checkIn, checkOut: nightsBetween(cur.checkIn, day) > MAX_NIGHTS ? addDays(cur.checkIn, MAX_NIGHTS) : day };
}

// ---- rooms and guests -----------------------------------------------------------

export const MAX_ROOMS = 6;
export const MAX_ADULTS = 8;
export const MAX_CHILDREN = 4;
export const MAX_CHILD_AGE = 12; // 13 and older count as adults
export const oneRoom = (): Party[] => [{ adults: 2, childAges: [] }];

/** [{ adults, childAges }] → "2,5:7|1" (the server reads the same). */
export function roomsParam(rooms: Party[]): string {
  return (rooms || []).map((r) => (r.childAges?.length ? `${r.adults},${r.childAges.join(':')}` : String(r.adults))).join('|');
}

/** "2,5:7|1" → rooms; bad input → one room for two adults. */
export function parseRooms(str?: string | null): Party[] {
  const rooms = String(str || '')
    .split('|')
    .filter(Boolean)
    .map((part) => {
      const [a, ages] = part.split(',');
      return {
        adults: Math.min(MAX_ADULTS, Math.max(1, parseInt(a, 10) || 1)),
        childAges: (ages || '')
          .split(':')
          .filter((x) => x !== '')
          .map((x) => Math.min(MAX_CHILD_AGE, Math.max(0, parseInt(x, 10) || 0)))
          .slice(0, MAX_CHILDREN),
      };
    })
    .slice(0, MAX_ROOMS);
  return rooms.length ? rooms : oneRoom();
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const nightsLabel = (n: number) => plural(n, 'night');

/** "2 adults, 1 child · 1 room" */
export function guestsLabel(rooms: Party[]): string {
  const adults = (rooms || []).reduce((s, r) => s + (r.adults || 0), 0);
  const children = (rooms || []).reduce((s, r) => s + (r.childAges || []).length, 0);
  return `${plural(adults, 'adult')}${children ? `, ${plural(children, 'child', 'children')}` : ''} · ${plural((rooms || []).length, 'room')}`;
}

// ---- the search in the route -----------------------------------------------------

const NEAR = /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/;
type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => String((Array.isArray(v) ? v[0] : v) ?? '');

/** Route params for a search (the website's own names: city, name, place, near, in, out, rooms). */
export function queryParams(q: HotelQuery): Record<string, string> {
  return {
    ...(q.cityCode ? { city: q.cityCode } : {}),
    name: q.cityName,
    ...(q.place && q.near ? { place: q.place, near: q.near } : {}),
    in: q.checkIn,
    out: q.checkOut,
    rooms: roomsParam(q.rooms),
  };
}

/** A search from route params; dates gone by are moved on, so an old link still works. */
export function parseQuery(p: Params, today = todayIST()): HotelQuery {
  const near = NEAR.test(one(p.near)) ? one(p.near) : null;
  const place = near ? one(p.place).slice(0, 120) || null : null;
  return {
    cityCode: /^\d{1,9}$/.test(one(p.city)) ? one(p.city) : '',
    cityName: one(p.name).trim().slice(0, 120),
    place,
    near: place ? near : null,
    ...usableStay(one(p.in), one(p.out), today),
    rooms: parseRooms(one(p.rooms) || '2'),
  };
}

/** "New Delhi / Delhi" → "Delhi"; "Mumbai/Bombay" → "Mumbai": the name partner hotels are listed under. */
export function placeName(name?: string | null): string {
  const s = String(name || '').split(',')[0].trim();
  const parts = s.split('/').map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return s;
  return /^new delhi$/i.test(parts[0]) ? parts[1] : parts[0];
}

/** Two searches for the same place, dates and guests. */
export const queryKey = (q: HotelQuery) => [q.cityCode || q.cityName.toLowerCase(), q.near || '', q.checkIn, q.checkOut, roomsParam(q.rooms)].join('|');

// ---- meals, stars, distance ---------------------------------------------------------

export const MEAL_LABEL: Record<string, string> = {
  room: 'Room only',
  breakfast: 'Breakfast included',
  half: 'Breakfast + dinner',
  full: 'All meals',
  all: 'All inclusive',
};
/** Our partner meal plans as TBO's meal kinds, to set like against like. */
export const PLAN_MEAL: Record<string, string> = { EP: 'room', CP: 'breakfast', MAP: 'half', AP: 'full' };
export const PLAN_LABEL: Record<string, string> = { EP: 'Room only', CP: 'Breakfast', MAP: 'Breakfast + lunch or dinner', AP: 'All meals' };

/** "Deluxe Room" twice → "2 × Deluxe Room". */
export function comboTitle(names?: string[]): string {
  const list = (names || []).filter(Boolean).map((n) => n.replace(/,(?=\S)/g, ', ')); // TBO: "Deluxe Room,1 Queen Bed"
  if (!list.length) return 'Room';
  const counts = new Map<string, number>();
  list.forEach((n) => counts.set(n, (counts.get(n) || 0) + 1));
  return [...counts].map(([n, c]) => (c > 1 ? `${c} × ${n}` : n)).join(' + ');
}

/** 0.35 → "350 m", 2.44 → "2.4 km", 12.6 → "13 km". */
export function distanceLabel(km?: number | null): string {
  if (km == null || !Number.isFinite(km)) return '';
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export type RoomGroup = { name: string; title: string; options: HotelOption[]; room: HotelOption['room']; roomInfo: HotelOption['roomInfo']; from: number };

/** Rates grouped by room type, cheapest type first; each type's rates cheapest first. */
export function groupOptions(options: HotelOption[] | null | undefined): RoomGroup[] {
  const map = new Map<string, HotelOption[]>();
  for (const o of options || []) {
    const key = (o.names || []).join(' + ') || 'Room';
    map.set(key, [...(map.get(key) || []), o]);
  }
  return [...map.entries()]
    .map(([name, list]) => {
      const sorted = [...list].sort((a, b) => a.price.total - b.price.total);
      return {
        name,
        title: comboTitle(list[0].names),
        options: sorted,
        room: list.find((o) => o.room)?.room || null,
        roomInfo: list.find((o) => o.roomInfo)?.roomInfo || null,
        from: sorted[0].price.total,
      };
    })
    .sort((a, b) => a.from - b.from);
}

// ---- filters and sorting --------------------------------------------------------------

export type HotelFilters = {
  sort: string;
  stars: number[];
  price: string;
  refundable: boolean;
  breakfast: boolean;
  lift: boolean;
  elderly: boolean;
  veg: boolean;
  amen: string[];
};

export const emptyFilters = (near?: string | null): HotelFilters => ({
  sort: near ? 'distance' : 'recommended', stars: [], price: '', refundable: false, breakfast: false, lift: false, elderly: false, veg: false, amen: [],
});

export const SORTS = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'price', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'rating', label: 'Top rated on Google' },
  { key: 'stars', label: 'Star rating' },
];
export const sortsFor = (near?: string | null) => (near ? [{ key: 'distance', label: 'Nearest first' }, ...SORTS] : SORTS);

export const PRICE_BANDS = [
  { key: '0-2000', label: 'Up to ₹2,000', min: 0, max: 2000 },
  { key: '2000-5000', label: '₹2,000 – ₹5,000', min: 2000, max: 5000 },
  { key: '5000-10000', label: '₹5,000 – ₹10,000', min: 5000, max: 10000 },
  { key: '10000-', label: '₹10,000 and more', min: 10000, max: 0 },
];

/** For pilgrims and older guests: hotels that say so. */
export const PILGRIM = [
  { key: 'lift', label: 'Lift' },
  { key: 'elderly', label: 'Elderly-friendly' },
  { key: 'veg', label: 'Veg food' },
] as const;

export const AMENITIES = [
  { key: 'pool', label: 'Swimming pool' },
  { key: 'wifi', label: 'Free Wi-Fi' },
  { key: 'parking', label: 'Parking' },
  { key: 'restaurant', label: 'Restaurant' },
  { key: 'spa', label: 'Spa' },
  { key: 'gym', label: 'Gym' },
  { key: 'shuttle', label: 'Airport transfer' },
  { key: 'pets', label: 'Pets allowed' },
];

/** Filters that make the server read every hotel's facilities first. */
export const needsFacilities = (f: HotelFilters) => f.lift || f.elderly || f.veg || f.amen.length > 0;

/** Filters → the results API's query. */
export function filterParams(f: HotelFilters, page = 1, near?: string | null): Record<string, any> {
  const band = PRICE_BANDS.find((b) => b.key === f.price);
  return {
    // Near a spot the server sorts nearest first unless told otherwise.
    sort: near ? (f.sort !== 'distance' ? f.sort : undefined) : f.sort !== 'recommended' ? f.sort : undefined,
    near: near || undefined,
    stars: f.stars.length ? f.stars : undefined,
    minPrice: band?.min || undefined,
    maxPrice: band?.max || undefined,
    refundable: f.refundable ? '1' : undefined,
    meal: f.breakfast ? 'breakfast' : undefined,
    lift: f.lift ? '1' : undefined,
    elderly: f.elderly ? '1' : undefined,
    veg: f.veg ? '1' : undefined,
    amen: f.amen.length ? f.amen : undefined,
    page: page > 1 ? page : undefined,
  };
}

export const activeFilters = (f: HotelFilters) =>
  (f.stars.length ? 1 : 0) + (f.price ? 1 : 0) + (f.refundable ? 1 : 0) + (f.breakfast ? 1 : 0) + (f.lift ? 1 : 0) + (f.elderly ? 1 : 0) + (f.veg ? 1 : 0) + f.amen.length;

const perNight = (h: any): number | null => (Number(h?.price?.perNight) > 0 ? Number(h.price.perNight) : null);
const ratingOf = (h: any): number | null => (Number(h?.google?.rating) > 0 ? Number(h.google.rating) : null);

/**
 * Does a partner hotel pass the filters? Only ones with a price for these
 * dates go in the list. The pilgrim filters were applied by the server.
 */
export function ownPasses(h: OwnHotel, f: HotelFilters): boolean {
  const p = perNight(h);
  if (!p || !(Number(h.price?.total) > 0)) return false;
  if (f.stars.length && !f.stars.includes(h.starRating || 0)) return false;
  const band = PRICE_BANDS.find((b) => b.key === f.price);
  if (band && (p < band.min || (band.max > 0 && p > band.max))) return false;
  // We don't hold these for partner hotels' rates.
  if (f.refundable || f.amen.length) return false;
  if (f.breakfast && !(h.mealPlans || []).some((m) => m === 'CP' || m === 'MAP' || m === 'AP')) return false;
  return true;
}

// sort → [key of a hotel, direction (1 small first, -1 big first)]
const KEYS: Record<string, [(h: any) => number | null, 1 | -1]> = {
  price: [perNight, 1],
  price_desc: [perNight, -1],
  rating: [(h) => (ratingOf(h) == null ? null : (ratingOf(h) as number) * 1e6 + (Number(h.google?.count) || 0)), -1],
  stars: [(h) => (h.source === 'own' ? h.starRating : h.stars) || null, -1],
  distance: [(h) => (h.distanceKm == null ? null : Number(h.distanceKm)), 1],
};

/**
 * TBO's hotels loaded so far + our partner hotels → one list. TBO's come from
 * the server a page at a time, already sorted; ours are few and come whole, so
 * they are slotted in by the same sort. One that sorts after the last TBO hotel
 * loaded waits for the next page (`complete`: no more pages to come), so
 * scrolling never shows a hotel out of order. "Recommended" puts a partner
 * hotel first and one about every third card after.
 */
export function mixHotels(tbo: TboHotel[], own: OwnHotel[], sort: string, { complete = false } = {}): ListItem[] {
  const t: ListItem[] = tbo.map((hotel) => ({ kind: 'tbo', hotel }));
  const o: ListItem[] = own.map((hotel) => ({ kind: 'own', hotel }));
  if (!o.length) return t;

  const spec = KEYS[sort];
  const list: ListItem[] = [];
  if (!spec) {
    let i = 0;
    let j = 0;
    while (i < t.length || (complete && j < o.length)) {
      if (j < o.length && list.length % 3 === 0) list.push(o[j++]);
      else if (i < t.length) list.push(t[i++]);
      else list.push(o[j++]);
    }
    return list;
  }

  const [keyOf, dir] = spec;
  const cmp = (a: number, b: number) => (a - b) * dir;
  const known = o.filter((x) => keyOf(x.hotel) != null).sort((a, b) => cmp(keyOf(a.hotel)!, keyOf(b.hotel)!));
  const unknown = o.filter((x) => keyOf(x.hotel) == null);
  let j = 0;
  for (const x of t) {
    const k = keyOf(x.hotel);
    while (j < known.length && (k == null || cmp(keyOf(known[j].hotel)!, k) <= 0)) list.push(known[j++]);
    list.push(x);
  }
  if (complete) list.push(...known.slice(j), ...unknown);
  return list;
}

// ---- errors ---------------------------------------------------------------------------

export const errorCode = (e: any): string => String(e?.code || e?.data?.code || '');

/** The server's own sentence when it sent one; ours for a dropped connection or a raw HTTP error. */
export function errorText(e: any, fallback = 'Something went wrong. Please try again.'): string {
  const m = String(e?.data?.message || e?.message || '');
  if (!e?.status && /network|fetch|timed out|abort/i.test(m)) return 'Check your connection and try again.';
  if (!m || /^HTTP error|undefined|JSON|Unexpected token/i.test(m)) return fallback;
  return m;
}

// ---- which hotels the app offers ---------------------------------------------------------

/**
 * TBO's hotels show when the server sells them for real. While it's in test
 * mode ("sandbox") their prices are test prices that only our testers can
 * book, so a public build shows partner hotels only; development builds (and
 * builds made with EXPO_PUBLIC_HOTELS_SANDBOX=1) show them, marked as a test.
 * The app asks on every launch: switching the server to live needs no update.
 */
export function showsTbo(mode: string | null | undefined, testBuild: boolean): boolean {
  return mode === 'live' || (mode === 'sandbox' && testBuild);
}

// ---- places to start from ------------------------------------------------------------------

export type StartPlace = { code: string; name: string; label?: string; note: string; photo: string; own?: boolean };

const C = '/images/place-names';
// `own`: we hold rates with hotels there, so it has something to book whatever
// TBO's mode. The rest show only with TBO's hotels on. Codes are TBO's.
export const START_PLACES: StartPlace[] = [
  { code: '126388', name: 'Manali', note: 'Himachal Pradesh', own: true, photo: `${C}/solang-valley-manali/solang-valley-manali/img-1_google_places_2e377953.jpg` },
  { code: '138673', name: 'Shimla', note: 'Himachal Pradesh', own: true, photo: `${C}/himachal-pradesh/shimla/img-1_google_places_741955ec.jpg` },
  { code: '134932', name: 'Rishikesh', note: 'Uttarakhand', own: true, photo: `${C}/rishikesh-ganga/rishikesh-ganga/img-1_google_places_4ecb03e2.jpg` },
  { code: '122175', name: 'Jaipur', note: 'Rajasthan', own: true, photo: '/images/destination-galleries/rajasthan-india/rajasthan-amer-fort-jaipur/gallery-1_google_places_47448f7e.jpg' },
  { code: '', name: 'Srinagar', note: 'Kashmir', own: true, photo: '/images/place-specific/ChIJ78XjhlaF4TgRxgXjwXxLJGY/img-1_google_places_6fc0ddb7.jpg' },
  { code: '', name: 'Dharamshala', note: 'Himachal Pradesh', own: true, photo: '/images/place-specific/ChIJEXO9Zd9QGzkRENzGALG9CD4/img-1_google_places_bbb19f63.jpg' },
  { code: '141618', name: 'Varanasi', note: 'Uttar Pradesh', own: true, photo: `${C}/varanasi-kashi-vishwanath-ganga-aarti-tourism/varanasi/img-1_google_places_2b0c8329.jpg` },
  { code: '140522', name: 'Udaipur', note: 'Rajasthan', own: true, photo: `${C}/rajasthan/lake-pichola-udaipur-sunset/img-1_google_places_4f5598d7.jpg` },
  { code: '', name: 'Ayodhya', note: 'Uttar Pradesh', own: true, photo: '/images/place-specific/ChIJIyhtfpMHmjkRKyJ_sYP2yF8/img-2_google_places_feb5cd1c.jpg' },
  { code: '119978', name: 'Havelock Island', label: 'Havelock', note: 'Andaman', own: true, photo: `${C}/andaman/havelock-island/img-1_google_places_28705b76.jpg` },
  { code: '', name: 'Dalhousie', note: 'Himachal Pradesh', own: true, photo: '/images/place-specific/ChIJ4Rp_YziRHDkRIIwZTJXxyLo/img-3_google_places_35b175c7.jpg' },
  { code: '', name: 'Jodhpur', note: 'Rajasthan', own: true, photo: '/images/place-specific/ChIJucwGqk6MQTkRuKvhClvqFIE/img-1_google_places_6c52a059.jpg' },
  { code: '', name: 'Port Blair', note: 'Andaman', own: true, photo: 'https://images.unsplash.com/photo-1579317363558-3b0cacdd70dc?w=640' },
  { code: '', name: 'Pahalgam', note: 'Kashmir', own: true, photo: '/images/place-specific/ChIJ3wmVeyo_4jgRxRj7AfDPwQg/img-3_google_places_80068ea5.jpg' },
  { code: '130341', name: 'Mussoorie', note: 'Uttarakhand', own: true, photo: `${C}/uttarakhand/mussoorie/img-1_google_places_48bc2d6a.jpg` },
  { code: '', name: 'Jaisalmer', note: 'Rajasthan', own: true, photo: `${C}/rajasthan/jaisalmer-fort/img-1_google_places_2cd193dc.jpg` },
  { code: '119805', name: 'Goa', note: 'Beaches', photo: `${C}/goa/palolem-beach/img-1_google_places_4703ce2d.jpg` },
  { code: '130443', name: 'New Delhi / Delhi', label: 'Delhi', note: 'The capital', photo: '/images/destination-galleries/jama-masjid-delhi-delhi-delhi-india/jama-masjid-delhi/gallery-1_google_places_76bfc166.jpg' },
  { code: '144306', name: 'Mumbai/Bombay', label: 'Mumbai', note: 'Maharashtra', photo: '/images/destination-galleries/haji-ali-rd-mahalaxmi-mumbai-maharashtra-400034/haji-ali-dargah/gallery-1_google_places_c9fe385e.jpg' },
  { code: '128573', name: 'Munnar', note: 'Kerala', photo: `${C}/kerala/munnar/img-1_google_places_003166de.jpg` },
  { code: '115936', name: 'Dubai', note: 'United Arab Emirates', photo: `${C}/uae/burj-khalifa-dubai/img-1_google_places_e934d4b7.jpg` },
  { code: '144092', name: 'Bangkok', note: 'Thailand', photo: `${C}/thailand-bangkok-phuket-tourism/thailand/img-1_google_places_188ea6b9.jpg` },
  { code: '138703', name: 'Singapore', note: 'Singapore', photo: `${C}/singapore/marina-bay-sands-singapore/img-1_google_places_9d9250ec.jpg` },
  { code: '110670', name: 'Bali', note: 'Indonesia', photo: `${C}/indonesia/ubud-bali-rice-terraces/img-1_google_places_d1aaa7a5.jpg` },
];
export const startPlaces = (tboOn: boolean) => (tboOn ? START_PLACES : START_PLACES.filter((p) => p.own));

// ---- My Bookings ---------------------------------------------------------------

/** What GET /hotels/bookings lists; the booking page reads the rest. */
export type HotelBooking = {
  id: string;
  reference?: string;
  status: string;
  hotel?: { name?: string; image?: string | null; address?: string | null; cityName?: string | null } | null;
  stay?: { checkIn?: string; checkOut?: string; nights?: number; rooms?: Party[] } | null;
  room?: { names?: string[] } | null;
  pricing?: { total?: number } | null;
  supplier?: string;
  payLater?: { due?: boolean } | null;
};

const HOTEL_GONE = new Set(['failed', 'expired', 'cancelling', 'cancelled']);
const HOTEL_OPEN = new Set(['payment_pending', 'booking']);

/** Which My Bookings tabs a hotel booking belongs under, besides All. */
export function hotelBookingTabs(b: HotelBooking, today = todayIST()): string[] {
  if (HOTEL_GONE.has(b.status)) return ['cancelled'];
  const over = !!b.stay?.checkOut && b.stay.checkOut < today;
  if (HOTEL_OPEN.has(b.status)) return over ? [] : ['upcoming'];
  if (b.status === 'confirmed') return over ? ['completed'] : ['upcoming', 'confirmed'];
  return [];
}

export const filterHotelBookings = (items: HotelBooking[], tab: string, today = todayIST()) =>
  tab === 'all' ? items : items.filter((b) => hotelBookingTabs(b, today).includes(tab));

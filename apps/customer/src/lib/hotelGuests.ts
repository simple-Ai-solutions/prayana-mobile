// The guest form's rules at hotel checkout: the same ones the server applies
// before payment, from the rate's own PreBook requirements, so a mistake shows
// next to the field instead of as a refusal after Pay. A port of the website's
// components/hotelBooking/hotelGuests.js and hotelTravel.js; keep in step.
//   - every guest of every room by name; a room's first adult is its lead;
//     children's ages come from the search and can't change here;
//   - names 2–50 letters unless the rate says otherwise, no spaces or symbols
//     unless it allows them;
//   - PAN for the first N adults (leads first) when the rate asks for it, each
//     different; a passport for everyone when it asks for that;
//   - some rates refuse two guests with the same name;
//   - some package rates ask how the guest arrives and leaves.
import { addDays, fmtDay, type Party } from './hotels';

export const ADULT_TITLES = ['Mr', 'Mrs', 'Ms', 'Miss'];
export const CHILD_TITLES = ['Mstr', 'Miss'];
export const TITLE_LABEL: Record<string, string> = { Mr: 'Mr', Mrs: 'Mrs', Ms: 'Ms', Miss: 'Miss', Mstr: 'Master' };

export const PHONE = /^[6-9]\d{9}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
const PASSPORT = /^[A-Z0-9]{6,12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type Requirements = {
  panMandatory?: boolean;
  panCount?: number;
  passportMandatory?: boolean;
  gstAllowed?: boolean;
  samePaxNameAllowed?: boolean;
  spaceAllowed?: boolean;
  specialCharAllowed?: boolean;
  nameMin?: number;
  nameMax?: number;
  arrivalDetails?: boolean;
  departureDetails?: boolean;
  domestic?: boolean;
};

export type GuestField = 'title' | 'firstName' | 'lastName' | 'pan' | 'passportNo' | 'passportIssueDate' | 'passportExpiry';
export type HotelGuest = { room: number; idx: number; type: 'adult' | 'child'; age: number | null; childNo: number | null } & Record<GuestField, string>;
export type GuestErrors = Partial<Record<GuestField, string>>;

export const GUEST_FIELDS: GuestField[] = ['title', 'firstName', 'lastName', 'pan', 'passportNo', 'passportIssueDate', 'passportExpiry'];

/** Name as typed, tidied: single spaces, no edge spaces. */
export const tidyName = (s?: string | null) => String(s || '').replace(/\s+/g, ' ').trim();
export const normalizePhone = (s?: string | null) =>
  String(s || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');

/** One empty guest per person the search asked for: each room's adults, then its children. */
export function blankGuests(rooms: Party[]): HotelGuest[] {
  const out: HotelGuest[] = [];
  (rooms || []).forEach((r, room) => {
    const make = (type: 'adult' | 'child', idx: number, age: number | null = null, childNo: number | null = null): HotelGuest => ({
      room, idx, type, age, childNo, title: '', firstName: '', lastName: '', pan: '', passportNo: '', passportIssueDate: '', passportExpiry: '',
    });
    for (let i = 0; i < (r.adults || 0); i++) out.push(make('adult', i));
    (r.childAges || []).forEach((age, j) => out.push(make('child', (r.adults || 0) + j, age, j + 1)));
  });
  return out;
}

/** Whether what was typed still fits when the guest list is built again. */
export const sameShape = (a: HotelGuest[], b: HotelGuest[]) =>
  a.length === b.length && a.every((g, i) => g.room === b[i].room && g.type === b[i].type && g.age === b[i].age);

export const isLead = (g: HotelGuest) => g.type === 'adult' && g.idx === 0;

/** "Lead guest", "Adult 2", "Child 1 · 6 years". */
export function guestLabel(g: HotelGuest): string {
  if (g.type === 'child') return `Child ${g.childNo || 1} · ${g.age === 0 ? 'under 1' : `${g.age} year${g.age === 1 ? '' : 's'}`}`;
  return isLead(g) ? 'Lead guest' : `Adult ${g.idx + 1}`;
}

/** Which guests (list positions) must give a PAN: the first max(1, panCount) adults, leads first. */
export function panRequiredSet(guests: HotelGuest[], req: Requirements = {}): Set<number> {
  if (!req.panMandatory) return new Set();
  const need = Math.max(1, Number(req.panCount) || 0);
  const adults = guests
    .map((g, i) => ({ g, i }))
    .filter((x) => x.g.type === 'adult')
    .sort((a, b) => Number(isLead(b.g)) - Number(isLead(a.g)) || a.g.room - b.g.room);
  return new Set(adults.slice(0, need).map((x) => x.i));
}

function nameError(value: string, what: string, req: Requirements): string | null {
  const v = tidyName(value);
  const min = Math.max(2, Number(req.nameMin) || 2);
  const max = Number(req.nameMax) || 50;
  if (!v) return `Enter the ${what}`;
  if (v.length < min) return `At least ${min} letters`;
  if (v.length > max) return `At most ${max} letters`;
  if (!req.spaceAllowed && /\s/.test(v)) return 'No spaces for this hotel: write it as one word';
  if (!req.specialCharAllowed && /[^A-Za-z\s]/.test(v)) return 'Letters only, as on the ID';
  return null;
}

/** Field errors for every guest, in order; an empty object when that guest is fine. */
export function guestErrors(guests: HotelGuest[], req: Requirements = {}, { checkOut }: { checkOut?: string } = {}): GuestErrors[] {
  const panSet = panRequiredSet(guests, req);
  const errs = guests.map((g, i) => {
    const e: GuestErrors = {};
    if (!(g.type === 'child' ? CHILD_TITLES : ADULT_TITLES).includes(g.title)) e.title = 'Choose a title';
    const fn = nameError(g.firstName, 'first name', req);
    if (fn) e.firstName = fn;
    const ln = nameError(g.lastName, 'last name', req);
    if (ln) e.lastName = ln;

    const pan = g.pan.trim().toUpperCase();
    if (panSet.has(i) && !pan) e.pan = 'Enter the PAN';
    else if (pan && !PAN.test(pan)) e.pan = 'Like ABCDE1234F';

    if (req.passportMandatory) {
      const no = g.passportNo.trim().toUpperCase();
      if (!no) e.passportNo = 'Enter the passport number';
      else if (!PASSPORT.test(no)) e.passportNo = '6–12 letters and numbers';
      if (!DATE.test(g.passportIssueDate)) e.passportIssueDate = 'Enter the issue date';
      if (!DATE.test(g.passportExpiry)) e.passportExpiry = 'Enter the expiry date';
      else if (checkOut && g.passportExpiry <= checkOut) e.passportExpiry = 'Must be valid beyond check-out';
    }
    return e;
  });

  // Duplicates across guests: the later one gets the message.
  const pans = new Set<string>();
  guests.forEach((g, i) => {
    const pan = g.pan.trim().toUpperCase();
    if (!pan || errs[i].pan) return;
    if (pans.has(pan)) errs[i].pan = "Each guest's PAN must be different";
    else pans.add(pan);
  });
  if (req.samePaxNameAllowed === false) {
    const names = new Set<string>();
    guests.forEach((g, i) => {
      if (errs[i].firstName || errs[i].lastName) return;
      const k = `${tidyName(g.firstName)} ${tidyName(g.lastName)}`.toLowerCase();
      if (names.has(k)) errs[i].firstName = 'This hotel needs a different name for each guest';
      else names.add(k);
    });
  }
  return errs;
}

/** What goes to the server for one guest. */
export function guestPayload(g: HotelGuest, { panShown = false, req = {} as Requirements } = {}) {
  const pan = g.pan.trim().toUpperCase();
  const pass = !!req.passportMandatory;
  return {
    room: g.room,
    type: g.type,
    title: g.title,
    firstName: tidyName(g.firstName),
    lastName: tidyName(g.lastName),
    pan: panShown && pan ? pan : undefined,
    passportNo: pass ? g.passportNo.trim().toUpperCase() : undefined,
    passportIssueDate: pass ? g.passportIssueDate || undefined : undefined,
    passportExpiry: pass ? g.passportExpiry || undefined : undefined,
  };
}

// ---- how the guest arrives and leaves (some package rates) ---------------------------

export type Leg = 'arrival' | 'departure';
export type LegDetails = { type: 'flight' | 'surface'; number: string; date: string; clock: string };
export type Travel = Record<Leg, LegDetails>;
export type LegErrors = Partial<Record<'number' | 'time', string>>;

const blankLeg = (): LegDetails => ({ type: 'flight', number: '', date: '', clock: '' });
export const blankTravel = (): Travel => ({ arrival: blankLeg(), departure: blankLeg() });

/** Which legs this rate asks for, in order. */
export const legsNeeded = (req: Requirements = {}): Leg[] => [
  ...(req.arrivalDetails ? (['arrival'] as Leg[]) : []),
  ...(req.departureDetails ? (['departure'] as Leg[]) : []),
];

/** The days the server accepts: arriving from 2 days before check-in to check-out, leaving up to a day after. */
export const legLimits = (leg: Leg, stay: { checkIn: string; checkOut: string }) =>
  leg === 'arrival' ? { min: addDays(stay.checkIn, -2), max: stay.checkOut } : { min: stay.checkIn, max: addDays(stay.checkOut, 1) };

/** "9:30", "930", "21:05" → "09:30", "09:30", "21:05"; anything else → null. */
export function clockTime(s: string): string | null {
  const m = /^(\d{1,2})[:.\s]?(\d{2})$/.exec(String(s || '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

export function travelErrors(travel: Travel, req: Requirements, stay: { checkIn: string; checkOut: string }): Partial<Record<Leg, LegErrors>> {
  const out: Partial<Record<Leg, LegErrors>> = {};
  for (const leg of legsNeeded(req)) {
    const v = travel[leg];
    const e: LegErrors = {};
    if (v.number.trim().length < 2) e.number = v.type === 'surface' ? 'Enter the train, bus or car details' : 'Enter the flight number';
    const { min, max } = legLimits(leg, stay);
    if (!DATE.test(v.date) || !clockTime(v.clock)) e.time = 'Enter the date and time, like 13:30';
    else if (v.date < min || v.date > max) e.time = leg === 'arrival' ? 'Pick a day close to check-in' : 'Pick a day close to check-out';
    if (Object.keys(e).length) out[leg] = e;
  }
  return out;
}

/** The booking's `transport`, or undefined when the rate needs none. */
export function travelPayload(travel: Travel, req: Requirements) {
  const legs = legsNeeded(req);
  if (!legs.length) return undefined;
  return Object.fromEntries(
    legs.map((leg) => {
      const v = travel[leg];
      return [leg, { type: v.type, number: v.number.trim().slice(0, 40), time: `${v.date}T${clockTime(v.clock)}` }];
    }),
  );
}

/** "Flight 6E 2134 · Tue, 15 Dec, 13:30" */
export function legLine(v?: { type?: string; number?: string; time?: string } | null): string {
  if (!v?.number) return '';
  const how = v.type === 'surface' ? v.number : `Flight ${v.number}`;
  return v.time ? `${how} · ${fmtDay(v.time)}, ${String(v.time).slice(11, 16)}` : how;
}

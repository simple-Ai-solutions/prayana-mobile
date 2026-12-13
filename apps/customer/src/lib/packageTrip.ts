// Small shared rules for holiday packages, kept in step with the server.
//
//  - partySize: how many people the traveller is planning for (1 until picked
//    on the holidays list); the package page and checkout start with it.
//  - departures: which group-departure dates can still be booked. The server
//    sells "open" and "filling_fast" (80% sold) dates with seats left
//    (packageBookingController SELLABLE_DEPARTURE_STATUSES).
//  - refunds: what a cancellation gives back, mirroring
//    packagePricingCalculator.calculateCancellationRefund.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/* ─── Party size ─── */

export const MAX_PARTY = 10;

type PartyState = { size: number; setSize: (n: number) => void };

// Starts at 1 each time the app opens; the pick lasts while the app is open.
export const usePartySize = create<PartyState>((set) => ({
  size: 1,
  setSize: (n) => set({ size: Math.min(MAX_PARTY, Math.max(1, Math.floor(n) || 1)) }),
}));

// Earlier builds kept the pick on the phone; drop it so it can't come back.
AsyncStorage.removeItem('pkg_party_size_v1').catch(() => {});

/* ─── GST wording ─── */

/**
 * GST is charged once on the whole package (packagePricingCalculator: the
 * option's taxPercent, 5% by default, on the booking's taxable value), never
 * per traveller. Every "+ taxes" line says so.
 */
export const gstRate = (variant: any): number => {
  // Server: `taxPercent ?? 5` — null/unset means 5%. Number(null) is 0, so
  // test for a real value first or every screen says "0% GST" while 5% is charged.
  const raw = variant?.pricing?.taxPercent;
  if (raw === null || raw === undefined || raw === '') return 5;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 5;
};
// The ₹99 platform fee is once per booking, after GST (server PLATFORM_FEE).
export const PLATFORM_FEE = 99;
export const gstNote = (pct: number) => `+ ${pct}% GST & ₹${PLATFORM_FEE} platform fee`;

/* ─── Departures ─── */

/**
 * A departure's day in India. Operators enter "15 Dec" and it is stored as
 * midnight India time in UTC ("2026-12-14T18:30:00Z"), so cutting the string
 * at the "T" gave 14 Dec: the chip, the bar and the booking all said a day
 * early. The server and the web read these as India days too.
 */
const indiaDay = (iso?: string | null): string => {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return String(iso).slice(0, 10);
  return new Date(t + 330 * 60000).toISOString().slice(0, 10);
};
export { indiaDay };


const SELLABLE = ['open', 'filling_fast'];

export function seatsLeft(d: any): number {
  return (Number(d?.availableSlots) || 0) - (Number(d?.bookedSlots) || 0);
}

/** A date the server will still sell a seat on. */
export function isSellableDeparture(d: any): boolean {
  return !!d && SELLABLE.includes(d.status || 'open') && seatsLeft(d) > 0;
}

/**
 * A group trip with dates still on sale (past the notice period). A "fixed"
 * trip with none — no dates entered, or only past ones — is bookable any day,
 * like every other trip (the server agrees), so nobody sees "no departures".
 */
export function hasGroupDates(pkg: any): boolean {
  if (pkg?.packageType !== 'fixed') return false;
  const notice = Number(pkg?.availability?.advanceBookingDays) || 0;
  const earliest = new Date();
  earliest.setHours(0, 0, 0, 0);
  earliest.setDate(earliest.getDate() + notice);
  return (Array.isArray(pkg?.departures) ? pkg.departures : [])
    .some((d: any) => isSellableDeparture(d) && new Date(d.startDate) >= earliest);
}

/* ─── Refunds ─── */

export type RefundTier = {
  /** Last day (inclusive) this tier applies; null = up to the trip. */
  until: Date | null;
  /** First day it applies; null = from now. */
  from: Date | null;
  percent: number;
};

// The server's fallback when a package has no rules of its own.
const DEFAULT_RULES: Record<string, { daysBeforeTravel: number; refundPercent: number }[]> = {
  flexible: [{ daysBeforeTravel: 7, refundPercent: 100 }, { daysBeforeTravel: 3, refundPercent: 50 }, { daysBeforeTravel: 0, refundPercent: 0 }],
  moderate: [{ daysBeforeTravel: 14, refundPercent: 75 }, { daysBeforeTravel: 7, refundPercent: 50 }, { daysBeforeTravel: 0, refundPercent: 0 }],
  strict: [{ daysBeforeTravel: 30, refundPercent: 50 }, { daysBeforeTravel: 14, refundPercent: 25 }, { daysBeforeTravel: 0, refundPercent: 0 }],
  non_refundable: [{ daysBeforeTravel: 0, refundPercent: 0 }],
};

const DAY = 86400000;

/**
 * The refund for cancelling on each stretch of days before the trip, from
 * now on. The server counts days as ceil((travel - now) / 1 day) and takes
 * the first rule (largest days first) that count reaches, so a rule of R days
 * holds until R days before the trip date, that day included.
 */
export function refundSchedule(policy: any, travelDate: Date, now = new Date()): RefundTier[] {
  const own = Array.isArray(policy?.rules) ? policy.rules : [];
  const rules = (own.length ? own : DEFAULT_RULES[policy?.type || 'moderate'] || DEFAULT_RULES.moderate)
    .map((r: any) => ({ days: Math.max(0, Number(r.daysBeforeTravel) || 0), pct: Math.min(100, Math.max(0, Number(r.refundPercent) || 0)) }))
    .sort((a: any, b: any) => b.days - a.days);
  // Anything nearer the trip than the smallest rule gets nothing.
  if (!rules.length || rules[rules.length - 1].days > 0) rules.push({ days: 0, pct: 0 });

  const start = new Date(travelDate);
  start.setHours(0, 0, 0, 0);
  const daysLeft = Math.ceil((travelDate.getTime() - now.getTime()) / DAY);
  const tiers: RefundTier[] = [];
  let prevEnd: Date | null = null;
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    // Last day of this tier: R days before the trip (R = 0 → the trip day).
    const until = new Date(start.getTime() - r.days * DAY);
    const from = prevEnd ? new Date(prevEnd.getTime() + DAY) : null;
    prevEnd = until;
    if (daysLeft < r.days) continue; // already past
    tiers.push({ from: tiers.length ? from : null, until: r.days === 0 ? null : until, percent: r.pct });
  }
  // Merge neighbours with the same percent.
  const merged: RefundTier[] = [];
  for (const t of tiers) {
    const last = merged[merged.length - 1];
    if (last && last.percent === t.percent) last.until = t.until;
    else merged.push({ ...t });
  }
  return merged;
}

/* ─── Saved travellers (on this phone only) ─── */

export type SavedPerson = { name: string; age: number; gender: '' | 'male' | 'female' | 'other'; year: number };
type SavedTravellers = { self: Omit<SavedPerson, 'name'> | null; people: SavedPerson[] };
const SAVED_KEY = 'pkg_saved_travellers_v1';
const MAX_SAVED = 12;

/** Age today from an age saved in an earlier year. */
export const ageNow = (p: { age: number; year: number }) => p.age + Math.max(0, new Date().getFullYear() - p.year);

export async function loadSavedTravellers(): Promise<SavedTravellers> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return { self: v?.self || null, people: Array.isArray(v?.people) ? v.people : [] };
  } catch {
    return { self: null, people: [] };
  }
}

/** Remember this booking's travellers for next time (newest first, one per name). */
export async function rememberTravellers(
  lead: { age: number; gender: SavedPerson['gender'] },
  others: { name: string; age: number; gender: SavedPerson['gender'] }[],
) {
  const year = new Date().getFullYear();
  const cur = await loadSavedTravellers();
  const fresh = others.filter((o) => o.name.trim()).map((o) => ({ ...o, name: o.name.trim(), year }));
  const key = (n: string) => n.trim().toLowerCase();
  const names = new Set(fresh.map((p) => key(p.name)));
  const people = [...fresh, ...cur.people.filter((p) => !names.has(key(p.name)))].slice(0, MAX_SAVED);
  await AsyncStorage.setItem(SAVED_KEY, JSON.stringify({ self: { ...lead, year }, people })).catch(() => {});
}

/* ─── Contact email ─── */
// A phone-OTP account often has no email; remember the one typed at the last
// checkout so the next booking doesn't ask again. On this phone only.
const EMAIL_KEY = 'checkout_email_v1';
export const loadSavedEmail = () => AsyncStorage.getItem(EMAIL_KEY).catch(() => null);
export const rememberEmail = (email: string) => {
  const e = email.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) AsyncStorage.setItem(EMAIL_KEY, e).catch(() => {});
};

/* ─── Closed dates ─── */

// The server reads a booking's "YYYY-MM-DD" start date as UTC midnight and
// refuses it inside a blackout (pricing.blackoutDates, both ends included) or
// after availability.availableTo (HolidayPackage.isAvailableForDate). Checkout
// used to offer those dates anyway and fail at Pay with "Package is not
// available for the selected date"; these mirror the rule so it never does.
const utcDay = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const ymdOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type ClosedDate = { reason: string; nextOpen: string | null };

function closedAt(pkg: any, ms: number): { reason: string } | null {
  for (const b of pkg?.pricing?.blackoutDates || []) {
    const from = Date.parse(b?.startDate);
    const to = Date.parse(b?.endDate);
    if (Number.isFinite(from) && Number.isFinite(to) && ms >= from && ms <= to) {
      return { reason: String(b?.reason || '').trim() || 'This trip is not running on these dates.' };
    }
  }
  const until = Date.parse(pkg?.availability?.availableTo);
  if (Number.isFinite(until) && ms > until) return { reason: 'This trip is not on sale for these dates yet.' };
  return null;
}

/** Why the server would refuse `ymd` as a start date (blackout or past the sale window), and the next day it would take. */
export function closedDate(pkg: any, ymd: string): ClosedDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const hit = closedAt(pkg, utcDay(ymd));
  if (!hit) return null;
  let ms = utcDay(ymd);
  for (let i = 0; i < 400; i++) {
    ms += DAY;
    if (!closedAt(pkg, ms)) return { reason: hit.reason, nextOpen: ymdOf(ms) };
  }
  return { reason: hit.reason, nextOpen: null };
}

/** The first day on or after `ymd` the server would take (skipping blackouts). */
export function firstOpenOnOrAfter(pkg: any, ymd: string): string {
  const c = closedDate(pkg, ymd);
  return c?.nextOpen || ymd;
}

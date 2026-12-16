// The 1-min plan form's rules, kept apart from the screen so they can be
// tested: the choices (the website's), the months, the way there, what's
// missing, the request body and the place picks for a month.
import { needsFlight, countryOfPlace } from './tripCountry';
import { POPULAR_DESTINATIONS } from './popularDestinations';
import type { PlanRequest, SeasonCalendar, SeasonHint, TransportMode } from './api';

export interface Option {
  value: string;
  label: string;
}

export const GROUP_OPTIONS: Option[] = [
  { value: 'general', label: 'Anyone' },
  { value: 'solo', label: 'Solo' },
  { value: 'couple', label: 'Couple' },
  { value: 'family-with-kids', label: 'Family + kids' },
  { value: 'friends', label: 'Friends' },
  { value: 'parents', label: 'Senior parents' },
];
export const BUDGET_OPTIONS: Option[] = [
  { value: 'frugal', label: 'Frugal' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'premium', label: 'Premium' },
  { value: 'luxury', label: 'Luxury' },
];
export const PACE_OPTIONS: Option[] = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'packed', label: 'Packed' },
];
export const VIBE_OPTIONS: Option[] = [
  { value: '', label: 'No preference' },
  { value: 'cultural', label: 'Cultural' },
  { value: 'nature', label: 'Nature' },
  { value: 'food', label: 'Food' },
  { value: 'adventure', label: 'Adventure' },
  { value: 'spiritual', label: 'Spiritual' },
  { value: 'nightlife', label: 'Nightlife' },
];
export const DIET_OPTIONS: Option[] = [
  { value: '', label: 'Any' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'jain', label: 'Jain' },
  { value: 'halal', label: 'Halal' },
  { value: 'non-veg', label: 'Non-veg' },
];

export const PERSONA_DEFAULTS = { groupType: 'general', budget: 'moderate', pace: 'balanced', vibe: '', diet: '' };

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export interface MonthChoice {
  /** 1–12 */
  month: number;
  year: number;
  short: string;
}

/** This month and the eleven after it, in order. */
export function upcomingMonths(now: Date = new Date()): MonthChoice[] {
  const out: MonthChoice[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    out.push({ month: d.getMonth() + 1, year: d.getFullYear(), short: MONTH_NAMES[d.getMonth()].slice(0, 3) });
  }
  return out;
}

export const DAY_CHOICES = [2, 3, 4, 5, 7, 10];
export const MIN_DAYS = 1;
export const MAX_DAYS = 14;

/** Flight when nothing else reaches it; else the choice; else the road once both ends are in. */
export function transportFor(from: string, to: string, chosen: TransportMode | ''): { mode: TransportMode | ''; flightOnly: boolean } {
  const flightOnly = !!(from.trim() && to.trim() && needsFlight(from, to));
  if (flightOnly) return { mode: 'flight', flightOnly };
  if (chosen) return { mode: chosen, flightOnly };
  return { mode: from.trim() && to.trim() ? 'car_bus' : '', flightOnly };
}

/** What the Create button still needs, in the order the form asks for it. */
export function missingField(from: string, to: string, mode: TransportMode | ''): 'from' | 'to' | 'transport' | null {
  if (!from.trim()) return 'from';
  if (!to.trim()) return 'to';
  if (!mode) return 'transport';
  return null;
}

export const MISSING_LABEL = {
  from: 'Add where you start from',
  to: 'Add where you want to go',
  transport: 'Choose how you get there',
} as const;

export interface FormState {
  from: string;
  to: string;
  days: number;
  /** 1–12, or null for flexible. */
  month: number | null;
  mode: TransportMode;
  groupType: string;
  budget: string;
  pace: string;
  vibe: string;
  diet: string;
}

/** The body for /itinerary/generate-markdown, as the website sends it. */
export function buildRequest(s: FormState, opts: { skipSeason?: boolean; forceRegenerate?: boolean } = {}): PlanRequest {
  return {
    destination: s.to.trim(),
    duration: Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(s.days))),
    startingPoint: s.from.trim(),
    transportMode: s.mode,
    travelMonth: !opts.skipSeason && s.month ? String(s.month).padStart(2, '0') : null,
    preferences: {
      groupType: s.groupType || 'general',
      budget: s.budget || 'moderate',
      pace: s.pace || 'balanced',
      travelStyle: s.pace || 'balanced',
      vibes: s.vibe ? [s.vibe] : [],
      diet: s.diet || null,
      interests: [],
    },
    ...(opts.forceRegenerate ? { forceRegenerate: true } : {}),
  };
}

export interface Pick {
  id: string;
  name: string;
  image: string;
}

const SITE = 'https://prayanaai.com';
const imageOf = (d: any) => (String(d.image || '').startsWith('http') ? d.image : `${SITE}${d.image}`);
const POPULAR_IDS = ['goa', 'jaipur', 'manali', 'hampi', 'kerala', 'bali', 'dubai', 'thailand'];

/**
 * Up to 8 places for a month: those in their best season first ("Good in
 * October"), then the favourites, leaving out any the month is wrong for.
 */
export function picksFor(month: number | null, calendar: SeasonCalendar | null): { title: string; picks: Pick[] } {
  const all: any[] = POPULAR_DESTINATIONS;
  const toPick = (d: any): Pick => ({ id: d.id, name: d.name, image: imageOf(d) });
  const popular = POPULAR_IDS.map((id) => all.find((d) => d.id === id)).filter(Boolean);
  if (!month || !calendar) return { title: 'Popular picks', picks: popular.map(toPick) };
  const profileOf = (d: any) => {
    const text = `${d.name} ${d.location}`.toLowerCase();
    return Object.entries(calendar).find(([key]) => text.includes(key))?.[1] || null;
  };
  const avoid = (d: any) => !!profileOf(d)?.avoid?.includes(month);
  const inSeason = all
    .filter((d) => profileOf(d)?.peak?.includes(month))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 6);
  const rest = popular.filter((d) => !avoid(d) && !inSeason.includes(d));
  return {
    title: inSeason.length >= 2 ? `Good in ${MONTH_NAMES[month - 1]}` : 'Popular picks',
    picks: [...inSeason, ...rest].slice(0, 8).map(toPick),
  };
}

export { countryOfPlace };

/** The hint under When, as short facts: verdict, weather, festival. */
export function hintLines(h: SeasonHint | null, month: number | null): { tone: 'good' | 'warn' | 'bad' | 'plain'; title: string; facts: string[] } | null {
  if (!h || !month) return null;
  const name = MONTH_NAMES[month - 1];
  const facts: string[] = [];
  const c = h.climate;
  if (c && typeof c.highC === 'number' && typeof c.lowC === 'number') facts.push(`${Math.round(c.lowC)}–${Math.round(c.highC)}°C`);
  if (c && typeof c.rainMm === 'number') facts.push(c.rainMm >= 150 ? 'Heavy rain' : c.rainMm >= 60 ? 'Some rain' : 'Mostly dry');
  const fest = (h.festivals || []).map((f: any) => (typeof f === 'string' ? f : f?.name)).filter(Boolean)[0];
  if (fest) facts.push(fest);
  const sev = String(h.severity || 'ok');
  if (!h.known) return facts.length ? { tone: 'plain', title: `Usual weather in ${name}`, facts } : null;
  if (sev === 'block') return { tone: 'bad', title: h.reason || `${name} is not a good time to go`, facts };
  if (sev === 'warn') return { tone: 'warn', title: h.reason || `${name} has some drawbacks`, facts };
  return { tone: 'good', title: sev === 'info' && h.reason ? h.reason : `${name} is a good time to go`, facts };
}

/** "October" → 10, for the season block's "Switch to" buttons. */
export function monthNumber(name: string): number | null {
  const i = MONTH_NAMES.findIndex((m) => m.toLowerCase() === String(name || '').trim().toLowerCase().slice(0, m.length));
  if (i >= 0) return i + 1;
  const j = MONTH_NAMES.findIndex((m) => m.slice(0, 3).toLowerCase() === String(name || '').trim().toLowerCase().slice(0, 3));
  return j >= 0 ? j + 1 : null;
}

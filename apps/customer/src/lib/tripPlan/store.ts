// What the 1-min plan keeps between screens and launches: the plan being
// shown (in memory: too big for route params), the last start city, the
// guest's free-plan count and the plan to "continue" (the website keeps the
// same in localStorage).
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PlanRequest } from './api';

export interface OpenPlan {
  key: string;
  request: PlanRequest;
  markdown: string;
  title: string;
  slug: string | null;
  seasonAdvice?: any;
  /** Its entry in the phone's saved plans (utils/recentItineraries). */
  recentId?: string | null;
}

const plans = new Map<string, OpenPlan>();
/** The free structured plan started beside the markdown, by held-plan key. */
export const pendingStructured = new Map<string, Promise<any>>();

/** Holds a plan for the result screen; returns its key for the route. */
export function holdPlan(p: Omit<OpenPlan, 'key'>): string {
  const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  plans.set(key, { ...p, key });
  return key;
}
export const heldPlan = (key?: string | null) => (key ? plans.get(key) || null : null);
export function updateHeldPlan(key: string, patch: Partial<OpenPlan>) {
  const cur = plans.get(key);
  if (cur) plans.set(key, { ...cur, ...patch });
}

const LAST_FROM = 'tripPlan:lastFrom';
const GUEST_COUNT = 'tripPlan:guestPlans';
const RECENT = 'tripPlan:recent';
const REQUESTS = 'tripPlan:requests';

export const GUEST_FREE_PLANS = 3;

export async function getLastFrom(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(LAST_FROM)) || '';
  } catch {
    return '';
  }
}
export async function setLastFrom(city: string) {
  try {
    if (city.trim()) await AsyncStorage.setItem(LAST_FROM, city.trim());
  } catch {
    /* best effort */
  }
}

export async function guestPlansUsed(): Promise<number> {
  try {
    return Number(await AsyncStorage.getItem(GUEST_COUNT)) || 0;
  } catch {
    return 0;
  }
}
export async function countGuestPlan() {
  try {
    await AsyncStorage.setItem(GUEST_COUNT, String((await guestPlansUsed()) + 1));
  } catch {
    /* best effort */
  }
}

export interface RecentPlan {
  destination: string;
  days: number;
  slug: string | null;
  at: number;
}
const WEEK = 7 * 24 * 3600 * 1000;

/** Remembered so the form can offer "Continue your Goa plan". */
export async function rememberPlan(p: Omit<RecentPlan, 'at'>) {
  try {
    // The same plan getting its link later (or reopened) keeps the day it was made.
    const raw = await AsyncStorage.getItem(RECENT);
    const prev = raw ? (JSON.parse(raw) as RecentPlan) : null;
    const same = prev && prev.destination === p.destination && prev.days === p.days && (!prev.slug || prev.slug === p.slug);
    await AsyncStorage.setItem(RECENT, JSON.stringify({ ...p, at: same ? prev!.at : Date.now() }));
  } catch {
    /* best effort */
  }
}
/** The plan made in the last 7 days, if any. */
export async function recentPlan(now = Date.now()): Promise<RecentPlan | null> {
  try {
    const raw = await AsyncStorage.getItem(RECENT);
    const p = raw ? (JSON.parse(raw) as RecentPlan) : null;
    return p && now - p.at < WEEK ? p : null;
  } catch {
    return null;
  }
}

/** The request behind a saved plan, by its history id — Regenerate needs it. */
export async function saveRequestFor(id: string, req: PlanRequest) {
  try {
    const raw = await AsyncStorage.getItem(REQUESTS);
    const all: Record<string, PlanRequest> = raw ? JSON.parse(raw) : {};
    all[id] = req;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete all[k];
    await AsyncStorage.setItem(REQUESTS, JSON.stringify(all));
  } catch {
    /* best effort */
  }
}
export async function requestFor(id: string): Promise<PlanRequest | null> {
  try {
    const raw = await AsyncStorage.getItem(REQUESTS);
    return raw ? JSON.parse(raw)[id] || null : null;
  } catch {
    return null;
  }
}

// ---- per plan, on the phone ----
// Plans are found again by their link (slug) or their saved-plans id; both
// are used as keys so either way of opening finds the same things.
const STARTS = 'prayana_plan_starts';
const OFFLINE = 'prayana_plan_offline_';
const OFFLINE_INDEX = 'prayana_plan_offline_index';
const OFFLINE_KEEP = 12;

/** The trip's start date ("YYYY-MM-DD") the traveller picked for a plan. */
export async function getTripStart(keys: (string | null | undefined)[]): Promise<string | null> {
  try {
    const all: Record<string, string> = JSON.parse((await AsyncStorage.getItem(STARTS)) || '{}');
    for (const k of keys) if (k && all[k]) return all[k];
  } catch {
    /* none */
  }
  return null;
}
export async function setTripStart(keys: (string | null | undefined)[], iso: string | null) {
  try {
    const all: Record<string, string> = JSON.parse((await AsyncStorage.getItem(STARTS)) || '{}');
    for (const k of keys) {
      if (!k) continue;
      if (iso) all[k] = iso;
      else delete all[k];
    }
    await AsyncStorage.setItem(STARTS, JSON.stringify(all));
  } catch {
    /* best effort */
  }
}

export interface OfflinePlan {
  markdown: string;
  record: any | null;
  coords: Record<string, { lat: number; lng: number }>;
  request: PlanRequest | null;
  /** Stop photos and the cover found for it (the images stay in the phone's image cache). */
  photos?: Record<string, string>;
  cover?: string | null;
  at: number;
}

/**
 * The plan as last shown — text, the detailed record and map positions — so
 * it opens instantly next time and with no signal. The last few plans only.
 */
export async function savePlanOffline(keys: (string | null | undefined)[], p: Omit<OfflinePlan, 'at'>) {
  const ks = keys.filter(Boolean) as string[];
  if (!ks.length || !p.markdown) return;
  try {
    const value = JSON.stringify({ ...p, at: Date.now() });
    await AsyncStorage.multiSet(ks.map((k) => [OFFLINE + k, value]));
    const index: string[] = JSON.parse((await AsyncStorage.getItem(OFFLINE_INDEX)) || '[]');
    const next = [...ks, ...index.filter((k) => !ks.includes(k))];
    const drop = next.slice(OFFLINE_KEEP * 2);
    if (drop.length) await AsyncStorage.multiRemove(drop.map((k) => OFFLINE + k));
    await AsyncStorage.setItem(OFFLINE_INDEX, JSON.stringify(next.slice(0, OFFLINE_KEEP * 2)));
  } catch {
    /* best effort: too big or storage full */
  }
}
export async function offlinePlan(keys: (string | null | undefined)[]): Promise<OfflinePlan | null> {
  for (const k of keys) {
    if (!k) continue;
    try {
      const raw = await AsyncStorage.getItem(OFFLINE + k);
      if (raw) return JSON.parse(raw) as OfflinePlan;
    } catch {
      /* next key */
    }
  }
  return null;
}

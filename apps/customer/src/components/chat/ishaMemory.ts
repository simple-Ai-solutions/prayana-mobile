// What Isha remembers between chats: the city you usually start from and how
// many of you usually travel. Learnt from the options you tap (never guessed
// from what you type), kept on this phone, sent with each message so Isha
// preselects them instead of asking again. "What Isha remembers" in the chat
// menu shows them and forgets them.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE = 'prayana.isha.memory.v1';

export type IshaPrefs = { homeCity: string | null; travellers: number | null };
const EMPTY: IshaPrefs = { homeCity: null, travellers: null };

/** A city worth remembering: letters, spaces, dots, hyphens; not "Your location" */
export function cleanCity(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!s || s.length > 60 || /^(unknown|your location|current location)$/i.test(s)) return null;
  return /^[\p{L}][\p{L} .'-]*$/u.test(s) ? s : null;
}

/** A whole number of people from 1 to 20 ("4"), not a range ("7+") */
export function cleanCount(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= 20 ? n : null;
}

/**
 * What a card's answers teach: the starting city of a cab or bus, and how
 * many people (cab), seats (bus), guests, adults or group-trip seats.
 */
export function learnFrom(service: string, answers: Record<string, unknown>): Partial<IshaPrefs> {
  const out: Partial<IshaPrefs> = {};
  if (service === 'cab' || service === 'bus' || service === 'flight' || service === 'trip') {
    const city = cleanCity(answers.from);
    if (city) out.homeCity = city;
  }
  const people = cleanCount(answers.people);
  if (people) out.travellers = people;
  // The trip planner says who rather than how many
  if (service === 'trip' && !people) {
    if (answers.who === 'Solo') out.travellers = 1;
    if (answers.who === 'Couple') out.travellers = 2;
  }
  return out;
}

/** The remembered details to send, or undefined when there are none */
export function prefsForServer(p: IshaPrefs) {
  return p.homeCity || p.travellers
    ? { homeCity: p.homeCity || undefined, travellers: p.travellers || undefined }
    : undefined;
}

type MemoryState = {
  prefs: IshaPrefs;
  load: () => Promise<void>;
  remember: (p: Partial<IshaPrefs>) => void;
  forget: (key?: keyof IshaPrefs) => void;
};

let loading: Promise<void> | null = null;

export const useIshaMemory = create<MemoryState>()((set, get) => ({
  prefs: EMPTY,
  load: () => {
    if (loading) return loading;
    loading = AsyncStorage.getItem(STORAGE)
      .then((raw) => {
        if (!raw) return;
        const v = JSON.parse(raw);
        set({ prefs: { homeCity: cleanCity(v?.homeCity), travellers: cleanCount(v?.travellers) } });
      })
      .catch(() => {});
    return loading;
  },
  remember: (p) => {
    const next = { ...get().prefs };
    if (p.homeCity !== undefined) next.homeCity = cleanCity(p.homeCity) ?? next.homeCity;
    if (p.travellers !== undefined) next.travellers = cleanCount(p.travellers) ?? next.travellers;
    if (next.homeCity === get().prefs.homeCity && next.travellers === get().prefs.travellers)
      return;
    set({ prefs: next });
    AsyncStorage.setItem(STORAGE, JSON.stringify(next)).catch(() => {});
  },
  forget: (key) => {
    const next = key ? { ...get().prefs, [key]: null } : EMPTY;
    set({ prefs: next });
    AsyncStorage.setItem(STORAGE, JSON.stringify(next)).catch(() => {});
  },
}));

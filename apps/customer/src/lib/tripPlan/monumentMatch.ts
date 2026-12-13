// Which stops of a 1-min plan are monuments we sell entry tickets for
// (lib/popularMonuments, booked in the app on /monuments/search). A stop
// matches by name, spelling-blind ("Qutb Minar" is our Qutub Minar), and only
// when it is the same place: within 25 km of our pin when the stop has one,
// otherwise in the plan's city or state. So "Red Fort" in an Agra plan never
// books Delhi's Red Fort.
import { POPULAR_MONUMENTS, fromPrice, type Monument } from '../popularMonuments';
import { MONUMENT_COORDS } from '../monumentCoords';
import { loose } from '../monumentSearch';

const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const NEAR_KM = 25;

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

function close(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length] <= (b.length >= 10 ? 2 : 1);
}

/** Whole words of `small` inside `big` ("agra fort" in "agra fort red fort of agra"). */
const hasWords = (big: string, small: string) => !!small && ` ${big} `.includes(` ${small} `);

// "Tipu Sultan's" and "Tipu Sultans" are the same name.
const key = (s: unknown) => loose(String(s || '').replace(/['’]s\b/gi, 's'));

// A stop named after a monument but not the monument itself: "Hauz Khas
// Village" (cafés, free), "Red Fort Metro Station", "Light and sound show at
// the Red Fort" (its own ticket). Only these words beside the name block it.
const ELSEWHERE = new Set(['village', 'market', 'bazar', 'bazaar', 'road', 'marg', 'station', 'metro', 'hotel', 'restaurant', 'cafe',
  'mall', 'chowk', 'colony', 'nagar', 'area', 'parking', 'stop', 'show', 'resort', 'lodge', 'hostel', 'viewpoint'].map((w) => key(w)));
const elsewhere = (stop: string, name: string) => {
  const own = new Set(name.split(' '));
  return stop.split(' ').some((w) => !own.has(w) && ELSEWHERE.has(w));
};

function nameScore(stop: string, m: Monument): number {
  const s = key(stop);
  let best = 0;
  for (const k of new Set([m.name, m.query].map(key).filter((x) => x.length >= 4))) {
    if (s === k) best = Math.max(best, 1000 + k.length);
    else if (hasWords(s, k) && !elsewhere(s, k)) best = Math.max(best, 500 + k.length);
    else if (s.length >= 6 && close(s, k)) best = Math.max(best, 400 + k.length);
  }
  return best;
}

function samePlace(m: Monument, at: { lat: number; lng: number } | null | undefined, place: string) {
  const pin = MONUMENT_COORDS[m.name];
  if (at && pin) return km(at, pin) <= NEAR_KM;
  const p = norm(place);
  return !!p && [m.city, m.searchCity, m.state].some((x) => {
    const k = norm(x);
    return !!k && (hasWords(p, k) || hasWords(k, p));
  });
}

/** Our monument for a plan's stop, or null. */
export function monumentForStop(
  name: string, at: { lat: number; lng: number } | null | undefined, place: string,
): Monument | null {
  if (!norm(name)) return null;
  let hit: Monument | null = null;
  let score = 0;
  for (const m of POPULAR_MONUMENTS) {
    const sc = nameScore(name, m);
    if (sc > score && samePlace(m, at, place)) {
      hit = m;
      score = sc;
    }
  }
  return hit;
}

/** Where "Book entry" goes: the live tickets for that monument on that day. */
export function monumentBooking(m: Monument, day?: string | null) {
  return {
    pathname: '/monuments/search',
    params: { name: m.query, city: m.searchCity || m.city, nationality: 'INDIAN', ...(day ? { day } : {}) },
  };
}

/** "from ₹50" from our list; the booking page shows the seller's live price. */
export function monumentFrom(m: Monument): string | null {
  const p = fromPrice(m, 'INDIAN');
  return p ? `from ₹${p.toLocaleString('en-IN')}` : null;
}

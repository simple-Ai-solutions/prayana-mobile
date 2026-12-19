// One number per place in a reply, shared by the map's pins, the reply text
// and the place cards, so "2" means the same place everywhere. Places named in
// the reply come first, in the order Isha mentions them; then the rest.
import type { Place } from './types';

export const MAX_PINS = 8;

export type NumberedPlace = { n: number; place: Place; lat: number; lng: number };

const coordsOf = (p: Place) => {
  const lat = Number(p?.latitude);
  const lng = Number(p?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { lat, lng } : null;
};

export function numberPlaces(content: string, places: Place[] | undefined | null): NumberedPlace[] {
  const text = String(content || '').toLowerCase();
  const located = (places || [])
    .filter((p) => p?.name)
    .map((p, i) => ({ p, i, at: coordsOf(p), mention: text.indexOf(String(p.name).toLowerCase()) }))
    .filter((x) => x.at);
  // A place far from all the others (a temple in the next state) would
  // stretch the map until nothing can be told apart: it keeps its card but
  // gets no pin
  const near = withoutOutliers(located.map((x) => x.at!));
  for (let i = located.length - 1; i >= 0; i--) if (!near[i]) located.splice(i, 1);
  // Mentioned ones by where they're mentioned, then the others in card order
  located.sort((a, b) => {
    const am = a.mention < 0 ? Infinity : a.mention;
    const bm = b.mention < 0 ? Infinity : b.mention;
    return am === bm ? a.i - b.i : am - bm;
  });
  const seen = new Set<string>();
  const out: NumberedPlace[] = [];
  for (const x of located) {
    const key = String(x.p.name).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ n: out.length + 1, place: x.p, lat: x.at!.lat, lng: x.at!.lng });
    if (out.length >= MAX_PINS) break;
  }
  // One pin isn't a map worth showing
  return out.length >= 2 ? out : [];
}

// Distance in km between two points
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const median = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Which points belong with the group: within 3× the typical distance from its middle (and at least 60 km). */
export function withoutOutliers(points: Array<{ lat: number; lng: number }>): boolean[] {
  if (points.length < 3) return points.map(() => true);
  const mid = { lat: median(points.map((p) => p.lat)), lng: median(points.map((p) => p.lng)) };
  const d = points.map((p) => km(mid, p));
  const limit = Math.max(60, median(d) * 3);
  return d.map((x) => x <= limit);
}

/** place name (lower case) → its number */
export const numberByName = (list: NumberedPlace[]) => new Map(list.map((x) => [String(x.place.name).toLowerCase(), x.n]));

/** A map region that fits every pin, with some room around them. */
export function regionFor(points: Array<{ lat: number; lng: number }>) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
    latitudeDelta: Math.max(Math.max(...lats) - Math.min(...lats), 0.02) * 1.5,
    longitudeDelta: Math.max(Math.max(...lngs) - Math.min(...lngs), 0.02) * 1.5,
  };
}

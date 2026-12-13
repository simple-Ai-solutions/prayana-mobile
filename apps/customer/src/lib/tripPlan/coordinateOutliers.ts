// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/coordinateOutliers.js, origin/main dd7ec0f2) — keep in step with it.
// Drop geographic outlier coordinates from a day's places.
//
// A single mis-geocoded stop — e.g. a place whose name also exists in another
// state, so a South-India day resolves one pin to a North-India namesake — will
// otherwise drag the whole map out to country scale and route "Open in Maps"
// through the wrong region. This mirrors the server's dropOutlierCoordinates,
// but runs per-day on the client: the map only ever shows one day's stops, so
// the day's own median is the right reference, and it also catches bad coords
// the background image re-geocode may have written back into the DB.
//
// Only finite-coordinate places are ever removed; anything without usable
// coordinates is left untouched for the caller's own guards to handle.

const toRad = (x) => (x * Math.PI) / 180;

function haversineKm(aLat, aLng, bLat, bLng) {
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Can this coordinate be plotted as a real place? Rejects non-numeric values,
 * out-of-range values, and Null Island — (0,0) and its immediate surroundings
 * are open ocean in the Gulf of Guinea and are the classic "geocoding failed"
 * fallback, which would otherwise render as a pin floating in the sea.
 * @returns {boolean}
 */
export function isPlottableCoordinate(lat, lng) {
  // Reject nullish/blank before coercion — Number(null) and Number('') are 0,
  // which would masquerade as a valid coordinate on the equator/prime meridian.
  if (lat == null || lng == null || lat === '' || lng === '') return false;
  const a = Number(lat);
  const o = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(o)) return false;
  if (Math.abs(a) > 90 || Math.abs(o) > 180) return false;
  if (Math.abs(a) <= 0.05 && Math.abs(o) <= 0.05) return false; // Null Island
  return true;
}

/**
 * @param {Array<{coordinates?: {lat: any, lng: any}}>} places
 * @param {{thresholdKm?: number, minPoints?: number}} [opts]
 * @returns {Array} plottable places with geographic outliers removed
 */
export function dropCoordinateOutliers(places, opts = {}) {
  const { thresholdKm = 250, minPoints = 3 } = opts;
  if (!Array.isArray(places)) return [];

  // First drop anything that can never be plotted (Null Island, out of range,
  // non-numeric) so a geocode-failure fallback can't surface as an ocean pin.
  const plottable = places.filter((p) =>
    isPlottableCoordinate(p.coordinates?.lat, p.coordinates?.lng)
  );

  // Need a few real points before a median is a trustworthy outlier reference.
  if (plottable.length < minPoints) return plottable;

  const medLat = median(plottable.map((p) => Number(p.coordinates.lat)));
  const medLng = median(plottable.map((p) => Number(p.coordinates.lng)));

  const filtered = plottable.filter(
    (p) => haversineKm(Number(p.coordinates.lat), Number(p.coordinates.lng), medLat, medLng) <= thresholdKm
  );

  // Never strip everything: if the median somehow flags every point, keep all.
  return filtered.length > 0 ? filtered : plottable;
}

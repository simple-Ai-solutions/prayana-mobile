// @ts-nocheck
// Ported from the website (prayana travel-ai-nextjs/utils/distanceHelpers.js, origin/main dd7ec0f2) — keep in step with it.
// utils/distanceHelpers.js - Distance and time calculation utilities

/**
 * Calculate distance between two coordinates using Haversine formula
 * @param {Object} a - First coordinate {lat, lng}
 * @param {Object} b - Second coordinate {lat, lng}
 * @returns {number} Distance in kilometers
 */
export function haversineKm(a, b) {
  if (!a || !b || !a.lat || !a.lng || !b.lat || !b.lng) return null;

  const R = 6371; // Earth's radius in km
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/**
 * Format distance for display
 * @param {number} km - Distance in kilometers
 * @returns {string} Formatted distance string
 */
export function formatDistance(km) {
  if (km == null) return null;
  if (km < 0.3) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

// ── Travel estimate ──────────────────────────────────────────────────────────
// What the planner shows until (or instead of) a real answer from the server's
// routing endpoint (via services/routingService.js): signed out, over the daily
// budget, or still loading.
//
// It used to be straight-line km at a flat 30 km/h. Checked against Google on ten
// legs in five Indian cities that was short on every leg, by 53% on average
// ("The 30 km/h Assumption" RCA, Oct 2026): roads are longer than the crow flies
// (1.59× on those legs) and a short city hop is slower than 30 km/h once signals,
// turns and parking are counted.
//
// Now: road ≈ straight line × a detour factor (easing from 1.5 in town to 1.25
// on inter-city highways). Time = a kerb-to-kerb overhead, then the first
// CITY_KM of road at city speed and anything beyond at highway speed — so a
// 2 km hop averages ~15 km/h, a 10 km cross-town run ~25, a 150 km leg ~55.
// On the RCA's ten legs that is within 11% of Google's typical time on average,
// and it errs long: one leg is under Google, by 8%, none under free-flow (the
// road at 50 km/h with no stops).
//
// Every figure from here is approximate and must read that way: formatLeg()
// prefixes "~". Keep in step with server/services/routingService.js
// (estimateLeg), which returns the same figure past the server's budget.
const DETOUR_FACTOR = 1.5;
const DETOUR_FACTOR_LONG = 1.25;
const OVERHEAD_MIN = 4.5;
const CITY_KM = 15;
const CITY_KMH = 26.5;
const HIGHWAY_KMH = 65;

/**
 * Estimated road distance for a straight-line distance.
 * @param {number} straightKm
 * @returns {number} km
 */
export function estimateRoadKm(straightKm) {
  if (straightKm == null) return null;
  // Full detour up to 20 km, easing to the highway figure by 100 km.
  const t = Math.min(1, Math.max(0, (straightKm - 20) / 80));
  return straightKm * (DETOUR_FACTOR - (DETOUR_FACTOR - DETOUR_FACTOR_LONG) * t);
}

// The overhead eases in over the first km, so stops across the street from each
// other don't read as a five-minute drive.
function driveMinutes(roadKm) {
  return (
    OVERHEAD_MIN * Math.min(1, roadKm) +
    (Math.min(roadKm, CITY_KM) / CITY_KMH) * 60 +
    (Math.max(0, roadKm - CITY_KM) / HIGHWAY_KMH) * 60
  );
}

/**
 * Estimated drive time for a road distance.
 * @param {number} roadKm
 * @returns {number} minutes (at least 1)
 */
export function estimateDriveMinutes(roadKm) {
  if (roadKm == null) return null;
  return Math.max(1, Math.round(driveMinutes(roadKm)));
}

/**
 * Estimated minutes between two points, unrounded — a cost for ordering stops
 * (rounding would turn near-ties into ties). Infinity without coordinates.
 */
export function estimatedMinutesBetween(a, b) {
  const km = haversineKm(a, b);
  return km == null ? Infinity : driveMinutes(estimateRoadKm(km));
}

/**
 * Estimated leg between two points, in the routing endpoint's shape.
 * @returns {{distanceKm:number, durationTypicalMin:number, durationInTrafficMin:null,
 *            basis:"estimate", straightKm:number}|null}
 */
export function estimateLeg(a, b) {
  const straightKm = haversineKm(a, b);
  if (straightKm == null) return null;
  const roadKm = estimateRoadKm(straightKm);
  return {
    distanceKm: Math.round(roadKm * 10) / 10,
    durationTypicalMin: estimateDriveMinutes(roadKm),
    durationInTrafficMin: null,
    basis: "estimate",
    straightKm,
  };
}

/**
 * Format minutes for display: "< 1 min", "17 min", "1h 5m".
 * @param {number} mins
 * @returns {string}
 */
export function formatMinutes(mins) {
  if (mins == null) return null;
  const m = Math.round(mins);
  if (m < 1) return "< 1 min";
  if (m < 60) return `${m} min`;
  const hours = Math.floor(m / 60);
  const remainingMins = m % 60;
  return `${hours}h ${remainingMins ? `${remainingMins}m` : ""}`.trim();
}

/**
 * Display strings for a leg — from the routing endpoint or estimateLeg().
 * An estimate reads "~": it is a guess from the straight line, not a route.
 * @param {Object|null} leg
 * @returns {{distance:string|null, time:string|null, minutes:number|null,
 *            basis:string, approximate:boolean, noRoute:boolean, title:string}|null}
 */
export function formatLeg(leg) {
  if (!leg) return null;
  if (leg.noRoute) {
    return {
      distance: null, time: null, minutes: null, basis: leg.basis, approximate: false, noRoute: true,
      title: "No road route between these places",
    };
  }
  const approximate = leg.basis === "estimate";
  const minutes = leg.basis === "traffic" && leg.durationInTrafficMin != null
    ? leg.durationInTrafficMin
    : leg.durationTypicalMin;
  const mark = approximate ? "~" : "";
  let title = "Approximate — estimated from the straight-line distance";
  if (leg.basis === "typical") title = "Drive time in typical traffic (Google Maps)";
  if (leg.basis === "traffic") {
    const at = leg.departureTime
      ? new Date(leg.departureTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : null;
    title = `Drive time in expected traffic${at ? `, leaving ${at}` : ""} (Google Maps)`;
  }
  return {
    distance: leg.distanceKm != null ? `${mark}${formatDistance(leg.distanceKm)}` : null,
    time: minutes != null ? `${mark}${formatMinutes(minutes)}` : null,
    minutes,
    basis: leg.basis,
    approximate,
    noRoute: false,
    title,
  };
}

/**
 * Estimated drive time for a straight-line distance, approximate ("~17 min").
 * @param {number} km - Straight-line distance in kilometers
 * @returns {string} Formatted time string
 */
export function formatTravelTime(km) {
  if (km == null) return null;
  return `~${formatMinutes(estimateDriveMinutes(estimateRoadKm(km)))}`;
}

/**
 * Estimated distance and time between two activities
 * @param {Object} activity - Current activity with coordinates
 * @param {Object} nextActivity - Next activity with coordinates
 * @returns {Object|null} formatLeg() fields + rawKm (straight line), or null
 */
export function calculateActivityDistance(activity, nextActivity) {
  if (!activity?.coordinates || !nextActivity?.coordinates) return null;

  const leg = estimateLeg(activity.coordinates, nextActivity.coordinates);
  if (!leg) return null;

  return { ...formatLeg(leg), rawKm: leg.straightKm };
}

/**
 * Check if coordinates are valid
 * @param {Object} coords - Coordinates object {lat, lng}
 * @returns {boolean} True if valid
 */
export function hasValidCoords(coords) {
  if (!coords) return false;
  const lat = coords.lat || coords.latitude;
  const lng = coords.lng || coords.longitude;
  return lat != null && lng != null && !(lat === 0 && lng === 0);
}

/**
 * Generate slug from place name for destination page URL
 * @param {string} name - Place name
 * @returns {string} URL-safe slug
 */
export function generateSlug(name) {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
}

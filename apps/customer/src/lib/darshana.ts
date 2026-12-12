// Helpers for the Divya Darshana yatra cards, ported from the web:
//   components/packages/DepartureChips.jsx   (upcomingDepartures, seatNote)
//   utils/departureStatus.js                 (departureStatus)
//   components/packages/PackageExperienceCard (inclusionsOf, photosOf)
//   components/divya-darshana/GroupDepartureRail + OvalCard (poster lettering)
// Keep in step with the web.

export const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type Departure = {
  _id?: string;
  startDate: string;
  status?: string;
  availableSlots?: number;
  bookedSlots?: number;
  variantOverrides?: { prices?: Record<string, { pricePerPerson?: number; mrpPerPerson?: number }> };
};

/** Bookable departures, soonest first: past dates and anything not open dropped. */
export function upcomingDepartures(pkg: any): Departure[] {
  const now = Date.now();
  return ((pkg?.departures || []) as Departure[])
    .filter((d) => (d?.status === 'open' || d?.status === 'filling_fast') && new Date(d.startDate).getTime() > now)
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
}

/**
 * How a departure is selling, as a label rather than a seat count. Urgency is
 * earned, never invented: "Filling fast" needs seats to have actually sold.
 */
export function departureStatus(dep: Departure, now = new Date()) {
  const total = dep?.availableSlots ?? 0;
  const booked = dep?.bookedSlots ?? 0;
  const left = total - booked;
  const closed = dep?.status && dep.status !== 'open' && dep.status !== 'filling_fast';
  const start = dep?.startDate ? new Date(dep.startDate) : null;
  const daysOut = start ? Math.round((start.getTime() - now.getTime()) / 86400000) : Infinity;

  if (closed || left <= 0) return { label: 'Sold out', tone: 'gone' as const, left };
  if (left <= 4) return { label: `Only ${left} ${left === 1 ? 'seat' : 'seats'} left`, tone: 'urgent' as const, left };
  if (booked > 0 && left <= 10) return { label: 'Filling fast', tone: 'urgent' as const, left };
  if (daysOut <= 7) return { label: 'Closing soon', tone: 'urgent' as const, left };
  return { label: 'Small group · confirmed', tone: 'calm' as const, left };
}

/** Real scarcity only; "Closing soon" is about the calendar, so it earns no badge. */
export function seatNote(dep: Departure) {
  const st = departureStatus(dep);
  if (st.tone === 'gone') return { text: st.label, tone: 'gone' as const };
  if (st.tone === 'urgent' && st.label !== 'Closing soon') return { text: st.label, tone: 'urgent' as const };
  return null;
}

export const priceOf = (dep: Departure | undefined, pkg: any): number | undefined =>
  Object.values(dep?.variantOverrides?.prices || {})[0]?.pricePerPerson ?? pkg.variants?.[0]?.pricing?.basePrice;

/** The list price a departure is discounted from, where one is set. */
export const mrpOf = (dep: Departure | undefined): number | null =>
  Object.values(dep?.variantOverrides?.prices || {})[0]?.mrpPerPerson ?? null;

// ─── What the price includes ─────────────────────────────────────────────
// Read from the package's own inclusions list — whole words, at most four, in
// the order a traveller weighs them.
export type PackagePerk = 'Camping' | 'Stay' | 'Meals' | 'Transfers' | 'Guide' | 'Sightseeing';
const INCLUDE_RULES: { test: RegExp; label: PackagePerk }[] = [
  { test: /\bcamping\b|\btents?\b/i, label: 'Camping' },
  { test: /accommodation|\bhotels?\b|\bstays?\b|\bnights? in\b|homestay|resort/i, label: 'Stay' },
  { test: /breakfast|dinner|lunch|\bmeals?\b/i, label: 'Meals' },
  { test: /transfer|vehicle|\bcab\b|coach|pickup|pick-up|\bdrop\b|traveller/i, label: 'Transfers' },
  { test: /\bguide\b|representative|assistance|tour manager/i, label: 'Guide' },
  { test: /sightseeing|excursion|tour of/i, label: 'Sightseeing' },
];

export function inclusionsOf(pkg: any): PackagePerk[] {
  const hay = ((pkg.inclusions || []) as string[]).join(' | ');
  if (!hay) return [];
  const hits = INCLUDE_RULES.filter((r) => r.test.test(hay)).map((r) => r.label);
  // Camping and Stay say the same thing twice when a trip has both.
  return hits.filter((l) => !(l === 'Stay' && hits.includes('Camping'))).slice(0, 4);
}

// ─── Cover photos ────────────────────────────────────────────────────────
// Checked by eye against the live Pilgrimage catalogue (Dec 2026). The same
// picture is stored under more than one file name, so photos are compared by
// what they show (photoKey), not by URL.
const SAME_PHOTO: Record<string, string> = {
  'img-1_google_places_c23968d6.jpg': 'google_places_60181a2b.jpg', // Varanasi ghats, colour
  'img-1_google_places_9644389c.jpg': 'img-1_google_places_540e3231.jpg', // byte-identical
};
// Not a cover: interiors, offices, a hotel render, a film-city sign, a child,
// a politician. Still in the package's own gallery, just never on a card.
const NOT_A_COVER = new Set([
  'img-1_google_places_6c31948e.jpg', 'img-1_google_places_f6eb175c.jpg',
  '6ac115082ac047c8c6f3dde0-1791038728858-7.jpg', 'img-1_google_places_7da73df3.jpg',
  'img-1_google_places_29336464.jpg', 'gallery-1_google_places_b7c4d46f.jpg',
  'img-1_google_places_7e535f5b.jpg',
]);
// Grey skies and dim shots: used only when a yatra has nothing better left.
const WEAK_COVER = new Set([
  'img-1_google_places_0fab6b8c.jpg', 'gallery-1_google_places_caa41944.jpg',
  'google_places_e0376882.jpg', 'img-1_google_places_839d5f31.jpg',
  'img-1_google_places_0e63c035.jpg', 'img-1_google_places_35b3333c.jpg',
]);
const fileOf = (u = '') => u.split('?')[0].split('/').pop() || u;
/** What a photo shows: two URLs with the same key are the same picture. */
export const photoKey = (u = '') => SAME_PHOTO[fileOf(u)] || fileOf(u);

/**
 * A package's photos for a card, best first: primary, then the rest, with
 * weak shots last; non-covers, repeats and expired Google links dropped.
 */
export function photosOf(pkg: any): string[] {
  const dead = (u = '') => /maps\.googleapis\.com\/maps\/api\/place\/photo/.test(u);
  const primary = pkg.images?.find((i: any) => i.isPrimary)?.url;
  const seen = new Set<string>();
  const list = ([primary, ...(pkg.images || []).map((i: any) => i.url)].filter(Boolean) as string[])
    .filter((u) => !dead(u) && !NOT_A_COVER.has(fileOf(u)))
    .filter((u) => { const k = photoKey(u); if (seen.has(k)) return false; seen.add(k); return true; });
  const weak = (u: string) => WEAK_COVER.has(fileOf(u));
  return [...list.filter((u) => !weak(u)), ...list.filter(weak)];
}

/**
 * One cover per package with no picture on two cards, across the whole
 * catalogue (so filters never bring a repeat back). A matching, not a greedy
 * pass: if a yatra's only photos are taken, the one holding it moves to its
 * next choice. Good photos are shared out first, grey ones only to yatras left
 * without; packages earlier in the list get first pick.
 */
export function assignCovers(pkgs: any[] = []): Record<string, string> {
  const owner = new Map<string, number>(); // photoKey -> package index
  const pick: (string | undefined)[] = [];
  const full = pkgs.map((p) => photosOf(p));
  const strong = full.map((l) => l.filter((u) => !WEAK_COVER.has(fileOf(u))));
  let opts = strong;
  const tryPlace = (i: number, seen: Set<string>): boolean => {
    // A free photo first, in order of preference; only then bump another yatra.
    const free = opts[i].find((u) => !owner.has(photoKey(u)) && !seen.has(photoKey(u)));
    if (free) { owner.set(photoKey(free), i); pick[i] = free; return true; }
    for (const u of opts[i]) {
      const k = photoKey(u);
      if (seen.has(k)) continue;
      seen.add(k);
      const j = owner.get(k);
      if (j === undefined || tryPlace(j, seen)) { owner.set(k, i); pick[i] = u; return true; }
    }
    return false;
  };
  // Good photos for as many yatras as possible; grey shots only for the rest.
  pkgs.forEach((_, i) => tryPlace(i, new Set()));
  opts = full;
  pkgs.forEach((_, i) => { if (!pick[i]) tryPlace(i, new Set()); });
  const out: Record<string, string> = {};
  pkgs.forEach((p, i) => { if (pick[i]) out[p._id] = pick[i]!; });
  return out;
}

/**
 * Hands each package photos no other card on the page uses: every card first
 * gets one lead photo, then the rest are shared out round-robin, so the
 * changing photos never repeat another card's temple.
 */
export function assignExclusiveFrames(pkgs: any[] = [], max = 4): Record<string, string[]> {
  const used = new Set<string>();
  const out: Record<string, string[]> = {};
  const pools = pkgs.map((p) => photosOf(p));
  pkgs.forEach((p) => { out[p._id] = []; });
  for (let round = 0; round < max; round++) {
    pkgs.forEach((p, i) => {
      const pick = pools[i].find((u) => !used.has(photoKey(u)));
      if (pick) { used.add(photoKey(pick)); out[p._id].push(pick); }
    });
  }
  return out;
}

// ─── Poster lettering ────────────────────────────────────────────────────

/** Group card: "Varanasi, Prayagraj & Ayodhya — …" -> Varanasi over "Prayagraj · Ayodhya". */
export function groupPosterNames(title = '') {
  const head = title.split(/\s+[—–]\s+/)[0].trim();
  const places = head.split(/,|&/).map((x) => x.trim()).filter(Boolean);
  if (places.length > 1) return { name: places[0], rest: places.slice(1).join(' · ') };
  return { name: head.replace(/\s+(soul )?journey$/i, '').trim() || head, rest: null as string | null };
}

/** "…Group Tour, 3N/4D" -> "Group tour · 3N/4D" */
export function groupStrapOf(title = '') {
  const tail = title.split(/\s+[—–]\s+/)[1] || '';
  return tail.replace(/,\s*/g, ' · ').replace(/group tour/i, 'Group tour') || 'Sacred journey';
}

/** Arch card: the place set big, the rest of the route on the small line. */
export function archPosterNames(pkg: any) {
  const head = String(pkg.title || '').split(/\s+[—–]\s+/)[0].replace(/\s+with\s+.*$/i, '').trim();
  const places = head.split(/,|&/).map((x) => x.trim()).filter(Boolean);
  if (places.length > 1) return { name: places[0], rest: places.slice(1).join(' · ') };
  const short = head.replace(/\s+(soul\s+)?(journey|yatra|darshan|pilgrimage|tour)$/i, '').trim();
  // "Do Dham Yatra — Kedarnath & Badrinath, 5N/6D …": the places after the
  // dash say which dhams, so they make the strap. Durations and "from …" don't.
  const tail = String(pkg.title || '').split(/\s+[—–]\s+/)[1]?.split(',')[0]?.trim() || '';
  const tailPlaces = /\d/.test(tail) || /^from\b/i.test(tail) ? [] : tail.split(/&|·/).map((x) => x.trim()).filter(Boolean);
  return {
    name: short.length > 18 ? pkg.primaryDestination || short : short || head,
    rest: tailPlaces.length > 1 ? tailPlaces.join(' · ') : (null as string | null),
  };
}

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

// ─── Circuits ────────────────────────────────────────────────────────────
// One list for the Divya Darshana home tiles and the All Yatras chips, matched
// over a package's title and destinations.
export const DARSHANA_CIRCUITS: { key: string; label: string; re: RegExp }[] = [
  { key: 'kashi', label: 'Kashi', re: /varanasi|kashi|sarnath/i },
  { key: 'ayodhya', label: 'Ayodhya', re: /ayodhya/i },
  { key: 'chardham', label: 'Char Dham', re: /char dham|do dham|kedarnath|badrinath|gangotri|yamunotri/i },
  { key: 'braj', label: 'Braj', re: /vrindavan|mathura|braj/i },
  { key: 'jyotirlinga', label: 'Jyotirlinga', re: /ujjain|omkareshwar|mahakal|baidyanath|deoghar|deogarh|somnath|jyotirlinga|srisailam|rameshwaram|trimbak/i },
  { key: 'buddhist', label: 'Buddhist', re: /bodhgaya|bodh gaya|sarnath/i },
];

export const circuitHay = (pkg: any) =>
  `${pkg?.title || ''} ${pkg?.primaryDestination || ''} ${(pkg?.destinations || []).map((d: any) => d?.name || d?.city).join(' ')}`;

/** "Srinagar International Airport (SXR)" → "Srinagar"; "Varanasi" stays. */
export function startCityOf(pkg: any): string {
  const raw = String(pkg?.startPoint || '').trim();
  if (!raw) return '';
  return raw.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+(international\s+)?(airport|railway station|junction).*$/i, '').split(',')[0].trim();
}

/** "Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D" → "Varanasi, Prayagraj & Ayodhya". */
export function shortTitle(title = ''): string {
  const head = title.split(/\s+[—–]\s+/)[0].replace(/\s+\d+N\s*\/\s*\d+D\b.*$/i, '').trim();
  return head || title;
}

// ─── Card lines (home rows and All Yatras) ───────────────────────────────
export const DD_PALETTE = {
  INK: '#2A1A12', SAFFRON: '#E8772E', RUST: '#B4441B', CREAM: '#FDF8F1',
  SAND: '#F1E6D6', PEACH: '#FBE3D2', MUTED: '#8A6E5A',
};

const tagText = (p: any) => (Array.isArray(p?.tags) ? p.tags.join(',') : String(p?.tags || '')).toLowerCase();
/** Tagged as a fixed-date group tour (it may still have no dates left). */
export const isGroupTour = (p: any) =>
  ['grouptour', 'fixeddeparture', 'group departure'].some((t) => tagText(p).includes(t));

/** "3N · 4D" */
export const nightsDays = (p: any) => {
  const d = p?.duration?.days;
  const n = p?.duration?.nights ?? (d ? d - 1 : 0);
  return d ? `${n}N · ${d}D` : '';
};

/** The lowest per-person price checkout will charge: open departures first, else the package price. */
export function fromPriceOf(p: any): number | undefined {
  const prices = upcomingDepartures(p).map((d) => priceOf(d, p)).filter((n): n is number => typeof n === 'number' && n > 0);
  if (prices.length) return Math.min(...prices);
  const base = p?.pricing?.startingFrom || p?.variants?.[0]?.pricing?.basePrice;
  return base > 0 ? base : undefined;
}

/**
 * The route under a short title, so look-alike yatras tell apart:
 * "Varanasi Pilgrimage — 4N/5D (2N Varanasi · 2N Ayodhya)" → "2N Varanasi · 2N Ayodhya";
 * "Char Dham Yatra — 9N/10D from Haridwar" → "From Haridwar"; else the main place.
 */
export function routeOf(p: any): string {
  const t = String(p?.title || '');
  const br = t.match(/\(([^)]+)\)\s*$/)?.[1];
  if (br && /\d+N\b/.test(br)) return br.replace(/\s*·\s*/g, ' · ').trim();
  const tail = (t.split(/\s+[—–]\s+/)[1] || '').replace(/\(.*?\)/g, '');
  const parts = tail.split(',')
    .map((s) => s.replace(/\b\d+N\s*\/\s*\d+D\b/i, '').replace(/\bgroup\s+(tour|departure)\b/i, '').trim())
    .filter(Boolean);
  const r = parts.join(' · ');
  return r ? r.charAt(0).toUpperCase() + r.slice(1) : p?.primaryDestination || '';
}

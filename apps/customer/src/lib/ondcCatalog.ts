// ONDC TRV14 catalogue helpers for monument tickets, ported from the web
// (travel-ai-nextjs on origin/main, 2026-12-08):
//   lib/ondcCatalog.js           groupMonuments, monumentName, passName, cheapestPass
//   lib/monumentMatch.js         matchScore, matchingMonuments
//   components/monuments/TicketPicker.jsx   slotRange, timedSlots
//   components/monuments/QuoteBreakdown.jsx quote lines
//   components/monuments/cancelReasons.js   cancellation terms and reasons
// Keep the two in step. Prices are always the seller's, never rounded or made up.
//
// A seller lists each monument as an ABSTRACT item; the tickets you can buy
// are its ENTRY_PASS children (adult, child…) and extras are ADD_ON children,
// all linked by parent_item_id. ASI puts a visitor category between the two:
// Kotla Firoz Shah → INDIAN / SAARC / BIMSTEC / FOREIGNER (ABSTRACT) → ADULT /
// CHILD passes. The customer's nationality picks the category.

export type OndcDescriptor = { name?: string; code?: string; short_desc?: string; long_desc?: string; images?: Array<{ url?: string }> };
export type OndcTag = { descriptor?: { code?: string }; code?: string; list?: Array<{ descriptor?: { code?: string }; code?: string; value?: string }> };
export type OndcItem = {
  id: string;
  parent_item_id?: string;
  descriptor?: OndcDescriptor;
  price?: { value?: string | number; currency?: string };
  quantity?: { minimum?: { count?: number }; maximum?: { count?: number } };
  fulfillment_ids?: string[];
  location_ids?: string[];
  category_ids?: string[];
  add_ons?: OndcItem[];
  tags?: OndcTag[];
  cancellation_terms?: any[];
};
export type OndcFulfillment = { id: string; stops?: Array<{ type?: string; time?: { range?: { start?: string; end?: string }; timestamp?: string } }> };
export type OndcLocation = { id: string; descriptor?: OndcDescriptor; city?: { code?: string; name?: string }; gps?: string };
export type OndcProvider = {
  id: string;
  bpp_id?: string;
  descriptor?: OndcDescriptor;
  items?: OndcItem[];
  fulfillments?: OndcFulfillment[];
  locations?: OndcLocation[];
  categories?: Array<{ id: string; parent_category_id?: string; descriptor?: OndcDescriptor }>;
};
export type SearchResults = { providers?: OndcProvider[] } | null | undefined;
export type Nationality = 'INDIAN' | 'FOREIGN';

export type MonumentGroup = {
  key: string;
  provider: OndcProvider;
  parent: OndcItem | null;
  passes: OndcItem[];
  mainPasses: OndcItem[];
  addOns: OndcItem[];
  location?: OndcLocation;
  tier: string | null;
  /** Pass id → visitor category ("Foreigner", "SAARC"), when the seller uses one. */
  categoryOf: Record<string, string>;
};

const code = (item?: OndcItem | null) => item?.descriptor?.code;
/** The seller's price as a number (NaN when missing). */
export const priceOf = (item?: OndcItem | null) => Number(item?.price?.value);

// Nationality chosen on the search → visitor categories it may buy
const CATEGORY_MATCH: Record<Nationality, RegExp> = {
  INDIAN: /^INDIAN/i,
  FOREIGN: /FOREIGN|SAARC|BIMSTEC/i,
};
// A foreign tourist is a FOREIGNER, not SAARC/BIMSTEC
const MAIN_CATEGORY: Record<Nationality, RegExp> = {
  INDIAN: /^INDIAN/i,
  FOREIGN: /^FOREIGN/i,
};
const ACRONYMS = new Set(['SAARC', 'BIMSTEC']);

/** The nationality a pass is for, from its FARE_POLICY tag, if it says. */
function tagNationality(pass: OndcItem): string | null {
  const tagCode = (x: any) => x?.descriptor?.code || x?.code;
  const policy = (pass?.tags || []).find((t) => tagCode(t) === 'FARE_POLICY');
  return (policy?.list || []).find((l) => tagCode(l) === 'NATIONALITY')?.value || null;
}

/**
 * Keep the passes for the chosen nationality (FARE_POLICY tag, else visitor
 * category); passes that say neither are for everyone. Sellers whose
 * nationality names we don't recognise keep every pass. Main category first.
 */
function forNationality(passes: OndcItem[], nationality?: Nationality, categoryOf: Record<string, string> = {}) {
  if (!nationality) return passes;
  const match = CATEGORY_MATCH[nationality];
  const nat = (p: OndcItem) => tagNationality(p) || categoryOf[p.id] || null;
  const known = passes.some((p) => {
    const n = nat(p);
    return !!n && Object.values(CATEGORY_MATCH).some((re) => re.test(n));
  });
  if (!known) return passes;
  const main = (p: OndcItem) => {
    const n = nat(p);
    return n && MAIN_CATEGORY[nationality].test(n) ? 0 : 1;
  };
  return passes
    .filter((p) => {
      const n = nat(p);
      return !n || match.test(n);
    })
    .sort((a, b) => main(a) - main(b));
}

function mainPassesOf(passes: OndcItem[], nationality?: Nationality, categoryOf: Record<string, string> = {}) {
  if (!nationality) return passes;
  const re = MAIN_CATEGORY[nationality];
  const main = passes.filter((p) => re.test(tagNationality(p) || categoryOf[p.id] || ''));
  return main.length ? main : passes;
}

/** "FOREIGNER" → "Foreigner"; acronyms and mixed-case names stay as sent. */
function tidy(name?: string) {
  const s = String(name || '').trim();
  if (!s || s !== s.toUpperCase() || ACRONYMS.has(s)) return s;
  return s.charAt(0) + s.slice(1).toLowerCase();
}

/**
 * One entry per monument (per seller, provider and top ABSTRACT item).
 * nationality keeps only that nationality's passes and drops monuments with
 * none; cityCode ("std:011") drops monuments placed in another city.
 * cityCodes: every city searched (a Madhya Pradesh town goes to its own code
 * and Bhopal's, as ASI and MP Heritage answer in different ones): all count.
 */
export function groupMonuments(
  searchResults: SearchResults,
  { nationality, cityCode, cityCodes }: { nationality?: Nationality; cityCode?: string; cityCodes?: string[] } = {},
): MonumentGroup[] {
  const searched = (cityCodes?.length ? cityCodes : cityCode ? [cityCode] : []).map((c) => String(c).toLowerCase());
  const monuments: MonumentGroup[] = [];
  for (const provider of searchResults?.providers || []) {
    const items = provider.items || [];
    const byId = new Map(items.map((i) => [i.id, i]));
    const isAbstract = (item?: OndcItem | null) => code(item) === 'ABSTRACT';
    const abstractParent = (item?: OndcItem | null) => {
      const p = item?.parent_item_id ? byId.get(item.parent_item_id) : undefined;
      return p && p !== item && isAbstract(p) ? p : null;
    };
    const topOf = (item: OndcItem) => {
      let top = isAbstract(item) ? item : abstractParent(item);
      for (let hops = 0; top && hops < 5; hops++) {
        const up = abstractParent(top);
        if (!up) break;
        top = up;
      }
      return top;
    };
    const locationOf = (item?: OndcItem | null) =>
      (provider.locations || []).find((l) => l.id === item?.location_ids?.[0]) || provider.locations?.[0];
    const tierOf = (item?: OndcItem | null) => {
      const cat = (provider.categories || []).find((c) => c.id === item?.category_ids?.[0]);
      return cat?.parent_category_id ? cat.descriptor?.name || null : null;
    };
    const keyOf = (id: string) => `${provider.bpp_id || ''}:${provider.id}:${id}`;
    const inOtherCity = (location?: OndcLocation) => {
      const where = location?.city?.code;
      return Boolean(searched.length && where && !searched.includes(String(where).toLowerCase()));
    };

    const groups = new Map<string, { parent: OndcItem; passes: OndcItem[]; addOns: OndcItem[]; categoryOf: Record<string, string> }>();
    const loose: OndcItem[] = [];
    for (const item of items) {
      const kind = code(item);
      if (kind !== 'ENTRY_PASS' && kind !== 'ADD_ON') continue;
      const top = topOf(item);
      if (!top) {
        if (kind === 'ENTRY_PASS') loose.push(item);
        continue;
      }
      if (!groups.has(top.id)) groups.set(top.id, { parent: top, passes: [], addOns: [], categoryOf: {} });
      const g = groups.get(top.id)!;
      const direct = abstractParent(item);
      if (direct && direct !== top) g.categoryOf[item.id] = tidy(direct.descriptor?.name || direct.id);
      (kind === 'ENTRY_PASS' ? g.passes : g.addOns).push(item);
    }

    for (const g of groups.values()) {
      const passes = forNationality(g.passes, nationality, g.categoryOf);
      if (!passes.length) continue;
      const location = locationOf(g.parent);
      if (inOtherCity(location)) continue;
      monuments.push({
        key: keyOf(g.parent.id),
        provider,
        parent: g.parent,
        passes,
        mainPasses: mainPassesOf(passes, nationality, g.categoryOf),
        addOns: g.addOns,
        location,
        tier: tierOf(g.parent),
        categoryOf: g.categoryOf,
      });
    }

    for (const pass of loose) {
      if (!forNationality([pass], nationality).length) continue;
      const location = locationOf(pass);
      if (inOtherCity(location)) continue;
      monuments.push({
        key: keyOf(pass.id),
        provider,
        parent: null,
        passes: [pass],
        mainPasses: [pass],
        addOns: [],
        location,
        tier: tierOf(pass),
        categoryOf: {},
      });
    }
  }
  return monuments;
}

/** "Parent Item for Taj Mahal" → "Taj Mahal", else its location, else the ticket's name. */
export function monumentName(m: MonumentGroup): string {
  const own = String(m.parent?.descriptor?.name || '').replace(/^parent item( for)?\s*/i, '').trim();
  return own || m.location?.descriptor?.name || m.passes[0]?.descriptor?.name || 'Monument';
}

/** A ticket's name with its visitor category: "Foreigner · Adult". */
export function passName(m: MonumentGroup | null, pass?: OndcItem | null): string {
  const name = tidy(pass?.descriptor?.name) || 'Entry ticket';
  const category = pass ? m?.categoryOf?.[pass.id] : undefined;
  return category ? `${category} · ${name}` : name;
}

/** Just the ticket's own name ("Adult"), for rows grouped under their category. */
export const passShortName = (pass?: OndcItem | null) => tidy(pass?.descriptor?.name) || 'Entry ticket';

/** "15 and above" / "Under 15", from the pass's FARE_POLICY ages, if given. */
export function ageHint(pass?: OndcItem | null): string | null {
  const tagCode = (x: any) => x?.descriptor?.code || x?.code;
  const list = (pass?.tags || []).find((t) => tagCode(t) === 'FARE_POLICY')?.list || [];
  const min = list.find((l) => tagCode(l) === 'MIN_AGE')?.value;
  const max = list.find((l) => tagCode(l) === 'MAX_AGE')?.value;
  if (min && max) return `Age ${min}–${max}`;
  if (min) return `${min} and above`;
  if (max) return `Under ${max}`;
  return null;
}

/** "Taj Mahal,Mausoleum" → "Taj Mahal, Mausoleum" for display. */
export const displayName = (name: string) => name.replace(/,(?=\S)/g, ', ');

/** Cheapest paid ticket, for "from ₹…" (a free child pass isn't the price). */
export function cheapestPass(m: MonumentGroup): OndcItem {
  const byPrice = [...(m.mainPasses || m.passes)].filter((p) => priceOf(p) >= 0).sort((a, b) => priceOf(a) - priceOf(b));
  return byPrice.find((p) => priceOf(p) > 0) || byPrice[0] || m.passes[0];
}

/** Item id → ticket name, for labelling the seller's quote lines. */
export function itemNames(m: MonumentGroup | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of m?.passes || []) {
    out[p.id] = passName(m, p);
    for (const a of p.add_ons || []) out[a.id] = a.descriptor?.name || 'Add-on';
  }
  for (const x of m?.addOns || []) out[x.id] = x.descriptor?.name || 'Extra';
  return out;
}

/** The seller's per-ticket limits (ASI: adult 1–5, child 0–3). */
export const limitsOf = (item?: OndcItem | null) => ({
  min: item?.quantity?.minimum?.count ?? 1,
  max: item?.quantity?.maximum?.count ?? 10,
});

// ---------------------------------------------------------------------------
// Matching: sellers answer with everything they list in the city, whatever
// was searched ("Kotla Firoz Shah" brings Hauzkhas, Red Fort…).
// ---------------------------------------------------------------------------

const norm = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const GENERIC = new Set(
  'fort palace tomb temple museum museums mahal qila bagh garden gardens lake minar caves cave group monuments monument the and with of archaeological entry ticket tickets'.split(' ')
);
const consonants = (w: string) => w.replace(/[aeiou]/g, '');
const sameWord = (a: string, b: string) =>
  a === b ||
  (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) ||
  (a.length >= 4 && b.length >= 4 && consonants(a) === consonants(b));

/** 2 exact-ish, 1 shares a telling word, 0 none. */
export function matchScore(name: string, query: string): number {
  const n = norm(name);
  const q = norm(query);
  if (!q) return 0;
  const squash = (s: string) => s.replace(/ /g, '');
  if (n.includes(q) || q.includes(n) || squash(n).includes(squash(q))) return 2;
  const words = n.split(' ').filter((w) => !GENERIC.has(w));
  return q.split(' ').some((w) => w.length > 2 && !GENERIC.has(w) && words.some((x) => sameWord(w, x))) ? 1 : 0;
}

/** The monuments in the results that match the search, closest first. */
export function matchingMonuments(
  { searchResults, searchQuery, transaction }: { searchResults: SearchResults; searchQuery: string; transaction?: any },
  nationality: Nationality,
): MonumentGroup[] {
  const workbench = /workbench\.ondc\.tech/.test(transaction?.bppUri || '');
  return groupMonuments(searchResults, {
    nationality,
    cityCode: transaction?.searchIntent?.cityCode,
    cityCodes: transaction?.searchIntent?.cityCodes,
  })
    .map((m) => ({ m, score: matchScore(monumentName(m), searchQuery) }))
    .filter(({ score }) => workbench || score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ m }) => m);
}

/**
 * This monument's own tickets (web MonumentDetail): names that start with the
 * monument's name stay ("Taj Mahal", "Taj Mahal,Mausoleum"); tours that only
 * mention it go. If none start with it, the closest match.
 */
export function ownMonuments(all: MonumentGroup[], names: Array<string | undefined | null>): MonumentGroup[] {
  const keys = names.map(norm).filter(Boolean);
  const own = all.filter((g) => keys.some((k) => norm(monumentName(g)).startsWith(k)));
  return own.length ? own : all.slice(0, 1);
}

// ---------------------------------------------------------------------------
// Days and timed slots. India has no daylight saving: IST is UTC+5:30, so the
// arithmetic below needs no Intl time-zone support.
// ---------------------------------------------------------------------------

const IST_OFFSET = 5.5 * 3600 * 1000;
const istShift = (t: string | number | Date) => new Date(new Date(t).getTime() + IST_OFFSET);
/** "2026-12-09" for a moment, in India. */
export const istDay = (t: string | number | Date) => istShift(t).toISOString().slice(0, 10);
/** "09:30" for a moment, in India. */
export const istTime = (t: string | number | Date) => istShift(t).toISOString().slice(11, 16);
/** Today in India, and n days on. */
export const istToday = (plusDays = 0) => istDay(Date.now() + plusDays * 864e5);

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayParts = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
};
/** "Wed, 9 Dec" */
export function dayLabel(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return '';
  const { m, d, wd } = dayParts(day);
  return `${WEEKDAYS[wd]}, ${d} ${MONTHS[m - 1]}`;
}
/** Chip text: weekday and date on two lines, "Today"/"Tomorrow" for the first two. */
export function dayChip(day: string): { top: string; bottom: string } {
  const { m, d, wd } = dayParts(day);
  const top = day === istToday() ? 'Today' : day === istToday(1) ? 'Tomorrow' : WEEKDAYS[wd];
  return { top, bottom: `${d} ${MONTHS[m - 1]}` };
}

/**
 * The window of a fulfillment id. ASI repeats an id with different windows:
 * the hours shown are the part inside all of them, as the server sends.
 */
function slotRange(fulfillments: OndcFulfillment[], id: string): { start: string; end: string } | null {
  const windows = fulfillments
    .filter((x) => x.id === id)
    .map((f) => f.stops?.find((s) => s?.time?.range)?.time?.range)
    .filter((r): r is { start: string; end: string } => !!(r?.start && r?.end && new Date(r.end) > new Date(r.start)));
  if (!windows.length) return null;
  const start = Math.max(...windows.map((r) => new Date(r.start).getTime()));
  const end = Math.min(...windows.map((r) => new Date(r.end).getTime()));
  return end > start ? { start: new Date(start).toISOString(), end: new Date(end).toISOString() } : windows[0];
}

export type TimedSlot = { id: string; day: string; start: string; label: string; hours: string };

/** The seller sells timed slots for these tickets at all, ended ones included. */
export const sellsTimedSlots = (m: MonumentGroup | null) =>
  (m?.passes[0]?.fulfillment_ids || []).some((id) => slotRange(m?.provider?.fulfillments || [], id));

/** Slots still open (today's ended ones hidden), earliest first. */
export function timedSlots(m: MonumentGroup | null): TimedSlot[] {
  const today = istToday();
  const out: TimedSlot[] = [];
  for (const id of [...new Set(m?.passes[0]?.fulfillment_ids || [])]) {
    const range = slotRange(m?.provider?.fulfillments || [], id);
    if (!range || Number.isNaN(new Date(range.start).getTime())) continue;
    const day = istDay(range.start);
    // A past day, or today's slot that has already ended (ASI fails init with 93201)
    if (day < today || new Date(range.end).getTime() <= Date.now()) continue;
    const name = String(id).split('_')[0];
    out.push({
      id,
      day,
      start: range.start,
      label: name.charAt(0) + name.slice(1).toLowerCase(),
      hours: `${istTime(range.start)}–${istTime(range.end)}`,
    });
  }
  return out.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}

/** "FORENOON_2026-12-05" → "Forenoon" */
export function slotNameOf(id?: string | null): string | null {
  const n = String(id || '').split('_')[0];
  return /^[A-Z]+$/.test(n) && n !== 'F1' ? n.charAt(0) + n.slice(1).toLowerCase() : null;
}

// ---------------------------------------------------------------------------
// The seller's quote
// ---------------------------------------------------------------------------

const QUOTE_TITLES: Record<string, string> = {
  BASE_PRICE: 'Tickets',
  BASE_FARE: 'Tickets',
  ADD_ONS: 'Add-ons',
  TAX: 'Taxes',
  CONVENIENCE_FEE: 'Convenience fee',
  DISCOUNT: 'Discount',
  OFFER: 'Offer',
  REFUND: 'Refund',
  CANCELLATION_CHARGES: 'Cancellation charges',
};

/** ₹ as the seller sent it (up to paise; never rounded to rupees). */
export const money = (v: unknown) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export type QuoteLine = { key: string; label: string; amount: string | number };

/** quote.breakup in words; zero-value lines are left out except the tickets. */
export function quoteLines(quote: any, names: Record<string, string> = {}): QuoteLine[] {
  const lines = (quote?.breakup || []).filter((b: any) => Number(b?.price?.value) !== 0 || /^BASE_/.test(b?.title || ''));
  return lines.map((b: any, i: number) => {
    const id = b.item?.id;
    const qty = b.item?.quantity?.selected?.count;
    const label = QUOTE_TITLES[b.title] || String(b.title || 'Charge').replace(/_/g, ' ').toLowerCase();
    const what = id ? names[id] || id : null;
    return {
      key: `${b.title}-${id || ''}-${i}`,
      label: what ? `${what}${qty ? ` × ${qty}` : ''}${b.title === 'ADD_ONS' ? ' (add-ons)' : ''}` : label,
      amount: b.price?.value ?? 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Cancellation
// ---------------------------------------------------------------------------

export const CUSTOMER_CANCEL_REASONS = [
  { code: '001', label: 'Change in travel plans / change of mind' },
  { code: '002', label: 'Personal emergency' },
  { code: '003', label: 'Wrong date or time booked' },
  { code: '004', label: 'Duplicate booking (bought more tickets by mistake)' },
  { code: '005', label: 'Booked the wrong experience' },
  { code: '006', label: "Didn't receive the booking confirmation" },
  { code: '007', label: "Can't download or open the ticket" },
];

const durationWords = (d?: string) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(String(d || ''));
  if (!m) return null;
  const [days, h, min] = [m[1], m[2], m[3]].map((v) => Number(v) || 0);
  const parts = [days && `${days} day${days > 1 ? 's' : ''}`, h && `${h} h`, min && `${min} min`].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
};

/** "Cancellation fee 10% · cancel at least 1 h before your visit", or null. */
export function cancellationTermsText(order: any): string | null {
  const term = (order?.cancellation_terms || []).find((t: any) => t?.cancellation_eligible !== false && (t.cancellation_fee || t.cancel_by));
  if (!term) return null;
  const fee = term.cancellation_fee?.percentage
    ? `Cancellation fee ${Number(term.cancellation_fee.percentage)}%`
    : term.cancellation_fee?.amount?.value
      ? `Cancellation fee ${money(term.cancellation_fee.amount.value)}`
      : null;
  const by = durationWords(term.cancel_by?.duration);
  return [fee, by && `cancel at least ${by} before your visit`].filter(Boolean).join(' · ') || null;
}

/** The seller lists terms and none allows cancelling. */
export const notCancellable = (order: any) =>
  Array.isArray(order?.cancellation_terms) &&
  order.cancellation_terms.length > 0 &&
  !order.cancellation_terms.some((t: any) => t?.cancellation_eligible !== false);

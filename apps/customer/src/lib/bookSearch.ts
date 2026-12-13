// What we sell that matches a search: holiday packages, activities and treks,
// monuments and eSIM plans. The Home search shows these first ("On Prayana"),
// then places from the map. Every price is the live one the server sends; an
// item with no price above zero is left out rather than shown as ₹0.
import { holidayPackagesAPI, activityMarketplaceAPI, esimAPI } from '@prayana/shared-services';
import { resolveImageUrl } from '@prayana/shared-utils';
import { POPULAR_MONUMENTS, fromPrice, monumentSlug } from './popularMonuments';
import { searchMonuments } from './monumentSearch';
import { dataLabelFor, isSingleCountryPlan, type EsimBundle, type EsimCountry } from './esim';

export type BookItem = {
  id: string;
  title: string;
  sub?: string;
  image?: string | null;
  price?: number | null;
  href: string;
};

export type EsimHit = {
  iso: string;
  name: string;
  plans: { key: string; data: string; days: number | null; price: number; href: string }[];
  total: number;
  href: string;
};

export type BookResults = {
  packages: { items: BookItem[]; total: number; seeAll: string };
  activities: { items: BookItem[]; total: number; seeAll: string };
  monuments: BookItem[];
  esim: EsimHit | null;
  /** The search named eSIM or SIM, so the eSIM card goes first. */
  esimAsked: boolean;
};

export const EMPTY_RESULTS: BookResults = {
  packages: { items: [], total: 0, seeAll: '/packages' },
  activities: { items: [], total: 0, seeAll: '/activities' },
  monuments: [],
  esim: null,
  esimAsked: false,
};

const ESIM_WORDS = /\b(e-?sims?|sim\s*cards?|sims?|data\s*plans?|mobile\s*data|internet)\b/i;

// Places people type that the eSIM country list names differently.
const COUNTRY_ALIASES: Record<string, string> = {
  dubai: 'AE', 'abu dhabi': 'AE', uae: 'AE', emirates: 'AE',
  usa: 'US', us: 'US', america: 'US', 'united states': 'US',
  uk: 'GB', england: 'GB', london: 'GB', britain: 'GB',
  bali: 'ID', europe: 'EU', schengen: 'EU',
  bangkok: 'TH', phuket: 'TH', tokyo: 'JP', paris: 'FR',
  singapore: 'SG', 'hong kong': 'HK', kl: 'MY', 'kuala lumpur': 'MY',
};

// Words that say what kind of thing, not which one: "bali packages" is a
// search for Bali. The server matches any one word, so they would pull in
// every package that says "packages".
const FILLER = /\b(packages?|pkgs?|tickets?|tours?|trips?|holidays?|booking|book|deals?|offers?|best|cheap|near me)\b/gi;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** "esim dubai" → AE; "thailand" → TH; "goa" → null. Pure, so it is unit tested. */
export function esimCountryFor(query: string, countries: EsimCountry[]): { iso: string; name: string } | null {
  const q = norm(query);
  if (!q) return null;
  const wantsEsim = ESIM_WORDS.test(query);
  const rest = norm(q.replace(ESIM_WORDS, ' ').replace(/\b(for|in|to|plan|plans|card|buy)\b/g, ' '));
  const byIso = (iso: string) => countries.find((c) => c.iso === iso) || null;
  const named = (text: string) => {
    if (!text) return null;
    if (COUNTRY_ALIASES[text]) return byIso(COUNTRY_ALIASES[text]);
    return countries.find((c) => norm(c.name) === text) || null;
  };
  // A bare country name ("thailand") is enough; anything else needs an eSIM word.
  const exact = named(rest);
  if (exact && (wantsEsim || rest === q)) return { iso: exact.iso, name: exact.name };
  if (!wantsEsim) return null;
  for (const [alias, iso] of Object.entries(COUNTRY_ALIASES)) {
    if (new RegExp(`\\b${alias}\\b`).test(rest)) {
      const c = byIso(iso);
      if (c) return { iso: c.iso, name: c.name };
    }
  }
  const c = countries.find((x) => new RegExp(`\\b${norm(x.name)}\\b`).test(rest));
  return c ? { iso: c.iso, name: c.name } : null;
}

/** The three cheapest plans for one country, with a real price. */
export function pickEsimPlans(bundles: EsimBundle[], iso: string): EsimHit['plans'] {
  const priced = bundles.filter((b) => Number(b.sellingPrice) > 0);
  const local = priced.filter(isSingleCountryPlan);
  return (local.length ? local : priced)
    .slice()
    .sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice))
    .slice(0, 3)
    .map((b) => ({
      key: b.name,
      data: dataLabelFor(b),
      days: b.durationDays ?? null,
      price: Math.round(Number(b.sellingPrice)),
      href: `/esim/${iso}`,
    }));
}

const firstImage = (x: any): string | null => {
  const list = Array.isArray(x?.images) ? x.images : [];
  const img = list.find((i: any) => i?.isPrimary) || list[0];
  return resolveImageUrl(img?.url || x?.coverImage || x?.heroImage) || null;
};
const positive = (...vals: any[]) => {
  for (const v of vals) { const n = Number(v); if (Number.isFinite(n) && n > 0) return n; }
  return null;
};
const listOf = (res: any, key: string): any[] => {
  const d = res?.data;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.[key])) return d[key];
  return [];
};

const tokens = (words: string) => norm(words).split(' ').filter((w) => w.length >= 3);
/** Every word typed appears somewhere in what the item says about itself. */
const matchesAll = (haystack: string, words: string) => {
  const h = norm(haystack);
  return tokens(words).every((t) => h.includes(t));
};
const packageText = (p: any) => [p.title, p.country, p.state, ...(Array.isArray(p.destinations) ? p.destinations.map((d: any) => [d?.city, d?.name, d?.state].join(' ')) : [])].join(' ');
const activityText = (a: any) => [a.title, ...(Array.isArray(a.category) ? a.category : [a.category]), a.location?.city, a.location?.state, a.city].join(' ');

export function packageItems(res: any, words = ''): BookItem[] {
  return listOf(res, 'packages')
    .filter((p) => !words || matchesAll(packageText(p), words))
    .map((p) => ({
      id: String(p._id || p.slug),
      title: String(p.title || ''),
      image: firstImage(p),
      price: positive(p.pricing?.display?.amount, p.pricing?.startingFrom, p.platformSellingPrice),
      href: `/packages/${p._id || p.slug}`,
    }))
    .filter((p) => p.title && p.price);
}

export function activityItems(res: any, words = ''): BookItem[] {
  return listOf(res, 'activities')
    .filter((a) => !words || matchesAll(activityText(a), words))
    .map((a) => ({
      id: String(a._id || a.slug),
      title: String(a.title || ''),
      sub: [a.location?.city, a.duration?.label].filter(Boolean).join(' · ') || undefined,
      image: firstImage(a),
      price: positive(a.platformSellingPrice, a.pricing?.basePrice),
      href: `/activity/${a._id}`,
    }))
    .filter((a) => a.title && a.price);
}

export function monumentItems(query: string): BookItem[] {
  // The monuments page forgives spelling ("qutb" → Qutub Minar); here that
  // turned "bungee" into Bhangarh Fort, so every word typed must be there.
  return searchMonuments(POPULAR_MONUMENTS, query)
    .filter((m) => matchesAll([m.name, m.city, m.state].join(' '), query))
    .slice(0, 3)
    .map((m) => ({
      id: monumentSlug(m),
      title: m.name,
      sub: [m.city, m.state].filter(Boolean).join(', ') || undefined,
      image: m.image || null,
      price: fromPrice(m, 'INDIAN'),
      href: `/monuments/${monumentSlug(m)}`,
    }));
}

let countryCache: EsimCountry[] | null = null;
let countryLoad: Promise<EsimCountry[]> | null = null;
async function esimCountries(): Promise<EsimCountry[]> {
  if (countryCache) return countryCache;
  // One request however many searches ask at once.
  countryLoad ??= esimAPI.getCatalogue({})
    .then((res: any) => {
      const list = res?.data?.countries;
      countryCache = Array.isArray(list) ? list : [];
      return countryCache;
    })
    .finally(() => { countryLoad = null; });
  return countryLoad;
}

/** Call when the search screen opens: the eSIM country list (and the
 *  connection to the server) are ready before the first letter is typed. */
export function warmSearch(): void {
  esimCountries().catch(() => {});
}

// Finished searches, kept for five minutes: going back, backspacing or
// tapping a chip again shows them at once.
const RESULT_TTL = 5 * 60 * 1000;
const resultCache = new Map<string, { at: number; r: BookResults }>();
export function cachedBookables(query: string): BookResults | null {
  const hit = resultCache.get(norm(query));
  return hit && Date.now() - hit.at < RESULT_TTL ? hit.r : null;
}
export function clearSearchCache(): void {
  resultCache.clear();
}

/**
 * Runs every search at once and hands back what has arrived so far each time
 * one finishes, so the fastest section shows first instead of waiting for the
 * slowest. One failing just leaves its section empty. Resolves with the whole.
 */
export async function searchBookables(query: string, onUpdate?: (partial: BookResults) => void): Promise<BookResults> {
  const q = query.trim();
  if (q.length < 2) return EMPTY_RESULTS;
  const cached = cachedBookables(q);
  if (cached) { onUpdate?.(cached); return cached; }

  const noEsim = q.replace(ESIM_WORDS, ' ').replace(/\s+/g, ' ').trim();
  const words = noEsim.replace(FILLER, ' ').replace(/\s+/g, ' ').trim() || noEsim;
  const searchable = words.length >= 2;

  let r: BookResults = {
    ...EMPTY_RESULTS,
    packages: { items: [], total: 0, seeAll: `/packages?q=${encodeURIComponent(words)}` },
    activities: { items: [], total: 0, seeAll: `/global-experiences?q=${encodeURIComponent(words)}` },
    monuments: searchable ? monumentItems(words) : [],
    esimAsked: ESIM_WORDS.test(q),
  };
  const set = (patch: Partial<BookResults>) => { r = { ...r, ...patch }; onUpdate?.(r); };
  if (r.monuments.length) onUpdate?.(r); // local list: no wait at all

  const packagesJob = (async () => {
    if (!searchable) return;
    const all = packageItems(await holidayPackagesAPI.search({ q: words, limit: 12 }), words);
    set({ packages: { ...r.packages, items: all.slice(0, 3), total: all.length } });
  })();

  const activitiesJob = (async () => {
    if (!searchable) return;
    // "bungee jumping" finds nothing as a phrase while "bungee" finds 41. Ask
    // for the phrase and its words together, then keep the phrase if it
    // found something, else the first word, in the order typed, that did.
    const ts = tokens(words);
    const tries = [words, ...(ts.length >= 2 ? ts.slice(0, 3) : [])];
    const found = await Promise.all(tries.map((w) =>
      activityMarketplaceAPI.searchActivities({ query: w, limit: 20 })
        .then((res: any) => ({ w, items: activityItems(res, w) }))
        .catch(() => ({ w, items: [] as BookItem[] }))));
    const best = found.find((f) => f.items.length);
    if (!best) return;
    set({ activities: { items: best.items.slice(0, 3), total: best.items.length, seeAll: `/global-experiences?q=${encodeURIComponent(best.w)}` } });
  })();

  const esimJob = (async () => {
    const hit = esimCountryFor(q, await esimCountries());
    if (!hit) return;
    const res: any = await esimAPI.getCatalogue({ country: hit.iso });
    const bundles: EsimBundle[] = res?.data?.bundles || res?.data?.bundlesByCountry?.[hit.iso] || [];
    const plans = pickEsimPlans(bundles, hit.iso);
    if (!plans.length) return;
    set({ esim: { ...hit, plans, total: bundles.filter((b) => Number(b.sellingPrice) > 0).length, href: `/esim/${hit.iso}` } });
  })();

  const results = await Promise.allSettled([packagesJob, activitiesJob, esimJob]);
  // Keep it only if every search answered, so a failure is retried next time.
  if (results.every((x) => x.status === 'fulfilled')) resultCache.set(norm(q), { at: Date.now(), r });
  return r;
}

export const hasBookables = (r: BookResults) =>
  r.packages.items.length + r.activities.items.length + r.monuments.length > 0 || !!r.esim;

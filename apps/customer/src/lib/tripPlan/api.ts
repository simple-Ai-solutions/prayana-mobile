// The 1-min trip plan's server calls — the same endpoints, bodies and rules the
// website's planner uses (travel-ai-nextjs TripPlanningModal + the guide page).
import { makeAPICall } from '@prayana/shared-services';

export type TransportMode = 'car_bus' | 'bike' | 'flight';

export interface PlanPreferences {
  groupType: string;
  budget: string;
  pace: string;
  travelStyle: string;
  vibes: string[];
  diet: string | null;
  interests: string[];
}

export interface PlanRequest {
  destination: string;
  duration: number;
  startingPoint: string;
  transportMode: TransportMode;
  /** "01"–"12", or null for flexible. */
  travelMonth: string | null;
  preferences: PlanPreferences;
  forceRegenerate?: boolean;
}

export interface SeasonAdvice {
  severity: 'ok' | 'info' | 'warn' | 'block' | string;
  reason?: string;
  suggestedMonths?: string[];
  month?: string;
  festivals?: any[];
}

/** What the planner gets back, or why it didn't. */
export type GenerateOutcome =
  | { kind: 'ok'; markdown: string; title: string; slug: string | null; seasonAdvice: SeasonAdvice | null; creditsLeft: number | null }
  | { kind: 'lowQuality'; warnings: string[] }
  | { kind: 'season'; advice: SeasonAdvice }
  | { kind: 'noCredits'; message: string }
  | { kind: 'cancelled' }
  | { kind: 'timeout' }
  | { kind: 'error'; message: string };

const GENERATE_TIMEOUT_MS = 150_000;

/** A random id the server keys this generation's live progress by. */
export function newProgressId(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `${Date.now().toString(36)}-${r()}-${r()}`;
}

/**
 * POST /itinerary/generate-markdown. Aborting `controller` cancels it: the server sees the
 * connection close and doesn't charge (itineraryController, clientGone).
 */
export async function generatePlan(
  req: PlanRequest,
  progressId: string,
  controller: AbortController,
): Promise<GenerateOutcome> {
  const signal = controller.signal;
  let timedOut = false;
  // A signal turns off the API helper's own timeout, so it's kept here.
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, GENERATE_TIMEOUT_MS);
  try {
    const res: any = await makeAPICall('/itinerary/generate-markdown', {
      method: 'POST',
      body: JSON.stringify({ ...req, progressId }),
      signal,
    });
    const data = res?.data;
    if (!res?.success || !data) return { kind: 'error', message: res?.message || 'Could not make the plan. Please try again.' };
    if (data.isLowQuality) return { kind: 'lowQuality', warnings: data.warnings || [] };
    const markdown = typeof data.markdown === 'string' ? data.markdown : '';
    if (!markdown) return { kind: 'error', message: 'The plan came back empty. Please try again.' };
    const advice = data.seasonAdvice && data.seasonAdvice.severity !== 'ok' ? data.seasonAdvice : null;
    return {
      kind: 'ok',
      markdown,
      title: data.title || '',
      slug: data.slug || data.urlSlug || null,
      seasonAdvice: advice,
      creditsLeft: typeof data.aiCredits?.balance === 'number' ? data.aiCredits.balance : null,
    };
  } catch (e: any) {
    if (timedOut) return { kind: 'timeout' };
    if (e?.name === 'AbortError' || signal.aborted) return { kind: 'cancelled' };
    return errorOutcome(e);
  } finally {
    clearTimeout(timer);
  }
}

/** Turns a failed call into what the form shows (exported for tests). */
export function errorOutcome(e: any): GenerateOutcome {
  const body = e?.data || e?.response?.data || null;
  if (body?.error === 'SEASON_INFEASIBLE') {
    return {
      kind: 'season',
      advice: {
        severity: 'block',
        reason: body.message,
        suggestedMonths: body.suggestedMonths || [],
        month: body.travelMonth,
        festivals: [],
      },
    };
  }
  if (e?.status === 402 || body?.error === 'INSUFFICIENT_CREDITS') {
    return { kind: 'noCredits', message: body?.message || "You're out of Isha credits." };
  }
  if (e?.status === 429) return { kind: 'error', message: 'Too many plans in a short time. Please wait a minute and try again.' };
  return { kind: 'error', message: body?.message || 'Could not make the plan. Check your internet and try again.' };
}

export interface ProgressSnapshot {
  total: number;
  days: { day: number; title: string }[];
  done: boolean;
  /** The plan up to the end of Day 1, once Day 2 has started (newer servers). */
  preview?: string | null;
}

/** GET /itinerary/progress/:id — the day titles written so far, or null. */
export async function fetchProgress(id: string): Promise<ProgressSnapshot | null> {
  try {
    const res: any = await makeAPICall(`/itinerary/progress/${encodeURIComponent(id)}`, { timeout: 8000 });
    const d = res?.data;
    if (!d) return null;
    const snap: ProgressSnapshot = { total: Number(d.total) || 0, days: Array.isArray(d.days) ? d.days : [], done: !!d.done };
    if (typeof d.preview === 'string' && d.preview) snap.preview = d.preview;
    return snap;
  } catch {
    return null;
  }
}

export interface SeasonHint {
  severity: string;
  reason?: string;
  bestFor?: string[];
  month?: string;
  festivals?: any[];
  known: boolean;
  climate: { highC?: number; lowC?: number; rainMm?: number; source?: string } | null;
}

/** GET /itinerary/season-hint — the month's verdict + usual weather. No AI. */
export async function fetchSeasonHint(destination: string, month: number, country?: string | null, signal?: AbortSignal): Promise<SeasonHint | null> {
  const q = `destination=${encodeURIComponent(destination)}&month=${month}${country ? `&country=${encodeURIComponent(country)}` : ''}`;
  try {
    const res: any = await makeAPICall(`/itinerary/season-hint?${q}`, { timeout: 8000, ...(signal ? { signal } : {}) });
    const d = res?.data;
    return d && (d.known || d.climate) ? d : null;
  } catch {
    return null;
  }
}

export type SeasonCalendar = Record<string, { peak: number[]; avoid: number[]; bestFor?: string | null }>;
let calendarPromise: Promise<SeasonCalendar | null> | null = null;
/** GET /itinerary/season-calendar — fetched once per app run. */
export function loadSeasonCalendar(): Promise<SeasonCalendar | null> {
  if (!calendarPromise) {
    calendarPromise = (makeAPICall as any)('/itinerary/season-calendar', { timeout: 10000 })
      .then((r: any) => r?.data?.places || null)
      .catch(() => {
        calendarPromise = null;
        return null;
      }) as Promise<SeasonCalendar | null>;
  }
  return calendarPromise as Promise<SeasonCalendar | null>;
}

/**
 * POST /itinerary/generate — the structured plan (places with coordinates,
 * hours, photos; the record's slug). Free; the website runs it beside the
 * markdown call. Polls /status/:jobId when the server hands back a job.
 */
export async function fetchStructuredPlan(req: PlanRequest, isAlive: () => boolean = () => true): Promise<any | null> {
  const pick = (p: any) => {
    const it = p?.data?.data?.itinerary || p?.data?.itinerary || p?.itinerary || p?.data;
    if (it?.days) return it;
    if (it?.itinerary?.days) return it.itinerary;
    return null;
  };
  try {
    const { forceRegenerate, ...body } = req;
    const res: any = await makeAPICall('/itinerary/generate', {
      method: 'POST',
      body: JSON.stringify({ ...body, ...(forceRegenerate ? { forceRegenerate: true } : {}) }),
      timeout: 90000,
    });
    const inline = pick(res);
    if (inline) return inline;
    const pollUrl: string | undefined = res?.pollUrl || (res?.jobId ? `/itinerary/status/${res.jobId}` : undefined);
    if (!pollUrl) return null;
    const endpoint = pollUrl.replace(/^\/api/, '');
    const every = Number(res?.pollInterval) || 2000;
    for (let i = 0; i < 60 && isAlive(); i++) {
      await new Promise((r) => setTimeout(r, every));
      let poll: any;
      try {
        poll = await makeAPICall(endpoint, { timeout: 10000 });
      } catch {
        continue;
      }
      if (poll?.status === 'completed') return pick(poll);
      if (poll?.status === 'failed') return null;
    }
  } catch {
    /* the guide still works from the markdown alone */
  }
  return null;
}

/** A saved plan by slug: the record with its days and composed markdown. */
export async function fetchPlanBySlug(slug: string): Promise<any | null> {
  try {
    const res: any = await makeAPICall(`/itinerary/search?slug=${encodeURIComponent(slug)}`, { timeout: 20000 });
    const list = res?.data?.results || (Array.isArray(res?.data) ? res.data : null);
    return list?.[0] || null;
  } catch {
    return null;
  }
}

export interface RefineResult {
  ok: boolean;
  noChanges: boolean;
  summary: string;
}

/** POST /itinerary/:slug/refine — "make day 2 relaxed". */
/** The server's message when it's meant for people; never a raw provider error. */
export function friendlyMessage(msg: unknown, fallback: string): string {
  const m = typeof msg === 'string' ? msg.trim() : '';
  if (!m || m.length > 160) return fallback;
  if (/https?:\/\/|quota|429|5\d\d\b|error|exception|gemini|googleapis|stack|ECONN|timeout/i.test(m)) return fallback;
  return m;
}

const BUSY = 'Isha is busy right now. Please try again in a few minutes.';

export interface FillResult {
  ok: boolean;
  filled: number[];
  /** The server is still writing (it answers after 20 s and carries on). */
  pending?: boolean;
  message: string;
}
/** POST /itinerary/:slug/fill-missing-days — Isha writes the days a plan skipped (free). */
export async function fillMissingDays(slug: string): Promise<FillResult> {
  try {
    const res: any = await makeAPICall(`/itinerary/${encodeURIComponent(slug)}/fill-missing-days`, {
      method: 'POST',
      body: JSON.stringify({}),
      timeout: 90000,
    });
    const d = res?.data || res || {};
    const filled: number[] = Array.isArray(d.filled) ? d.filled.filter((n: unknown) => Number.isInteger(n)) : [];
    const out: FillResult = { ok: !!res?.success, filled, message: res?.success ? '' : friendlyMessage(res?.message, BUSY) };
    if (d.pending) out.pending = true;
    return out;
  } catch (e: any) {
    // 404 = a server without this yet; 5xx = it broke. Neither message is for people.
    const plain = e?.status && (e.status === 404 || e.status >= 500) ? '' : e?.data?.message;
    return { ok: false, filled: [], message: friendlyMessage(plain, BUSY) };
  }
}

export interface AccountPlan {
  slug: string;
  title: string;
  destination: string;
  days: number;
  cover: string | null;
  savedAt: number;
}
/** GET /itinerary/saved — the signed-in traveller's plans from any device, newest first. */
export async function fetchSavedPlans(): Promise<AccountPlan[]> {
  try {
    const res: any = await makeAPICall('/itinerary/saved', { timeout: 15000 });
    const list: any[] = Array.isArray(res?.data) ? res.data : [];
    return list
      .filter((p) => p && typeof p.slug === 'string' && p.slug && p.destination)
      .map((p) => ({
        slug: p.slug,
        title: String(p.title || ''),
        destination: String(p.destination),
        days: Number(p.duration) || 0,
        cover: typeof p.cover === 'string' && p.cover ? p.cover : null,
        savedAt: Date.parse(p.savedAt) || 0,
      }));
  } catch {
    return [];
  }
}
const savedOnce = new Set<string>();
/** POST /itinerary/saved — keep this plan with the account (once per session). */
export async function savePlanToAccount(slug: string): Promise<void> {
  if (!slug || savedOnce.has(slug)) return;
  savedOnce.add(slug);
  try {
    await makeAPICall('/itinerary/saved', { method: 'POST', body: JSON.stringify({ slug }), timeout: 15000 });
  } catch {
    savedOnce.delete(slug); // try again next time it's opened
  }
}

/** DELETE /itinerary/saved/:slug — take a plan off the account's list. */
export async function removeSavedPlan(slug: string): Promise<boolean> {
  try {
    const res: any = await makeAPICall(`/itinerary/saved/${encodeURIComponent(slug)}`, { method: 'DELETE', timeout: 15000 });
    savedOnce.delete(slug);
    return !!res?.success;
  } catch {
    return false;
  }
}

export async function refinePlan(slug: string, instruction: string): Promise<RefineResult> {
  try {
    const res: any = await makeAPICall(`/itinerary/${encodeURIComponent(slug)}/refine`, {
      method: 'POST',
      body: JSON.stringify({ instruction }),
      timeout: 90000,
    });
    const d = res?.data || {};
    const fallback = 'Isha could not change the plan just now. Please try again.';
    return { ok: !!res?.success, noChanges: !!d.noChanges, summary: friendlyMessage(d.summary || res?.message, res?.success ? '' : fallback) };
  } catch (e: any) {
    return { ok: false, noChanges: true, summary: friendlyMessage(e?.data?.message, 'Isha could not change the plan just now. Please try again.') };
  }
}

export interface Ticket {
  id: string;
  title: string;
  image?: string;
  price: number;
  currency: string;
  rating?: number;
  reviews?: number;
  source: string;
  url: string;
}

const ticketCache = new Map<string, Promise<Record<string, Ticket[]>>>();
/** GET /activities/itinerary-tickets — partner tickets for a day's stops. */
export function fetchDayTickets(place: string, stops: string[]): Promise<Record<string, Ticket[]>> {
  const key = `${place}|${stops.join('|')}`;
  if (!ticketCache.has(key)) {
    const q = `place=${encodeURIComponent(place)}&stops=${encodeURIComponent(stops.join('|'))}&limit=1`;
    ticketCache.set(
      key,
      makeAPICall(`/activities/itinerary-tickets?${q}`, { timeout: 15000 })
        .then((r: any) => (r?.success ? r.data || {} : {}))
        .catch(() => {
          ticketCache.delete(key);
          return {};
        }),
    );
  }
  return ticketCache.get(key)!;
}

/** POST /destinations/place-images-batch — a photo per place name (best effort). */
// Photos already found this session, by "location|name" (a miss is null).
const photoMemo = new Map<string, string | null>();

export async function fetchPlaceImages(names: string[], location: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const key = (n: string) => `${location.toLowerCase()}|${n.toLowerCase()}`;
  const unique = [...new Set(names.filter(Boolean))];
  const ask = unique.filter((n) => {
    const hit = photoMemo.get(key(n));
    if (hit) out[n] = hit;
    return hit === undefined;
  });
  // All batches at once — one slow batch shouldn't hold up the rest.
  const batches: string[][] = [];
  for (let i = 0; i < ask.length; i += 8) batches.push(ask.slice(i, i + 8));
  await Promise.all(
    batches.map(async (batch) => {
      try {
        // A place the server hasn't seen before is looked up on Google first,
        // which for a whole day's stops can pass 20 s (new destinations like
        // Port Blair timed out and their stops showed no photos at all).
        const res: any = await makeAPICall('/destinations/place-images-batch', {
          method: 'POST',
          body: JSON.stringify({ places: batch.map((n) => ({ placeName: n, location, count: 1 })) }),
          timeout: 45000,
        });
        const got = new Set<string>();
        for (const r of res?.data || []) {
          const url = r?.data?.[0]?.url;
          if (r?.ok && url && r.placeName) {
            out[r.placeName] = url;
            photoMemo.set(key(r.placeName), url);
            got.add(r.placeName);
          }
        }
        batch.forEach((n) => !got.has(n) && photoMemo.set(key(n), null));
      } catch {
        /* those stops go without a photo (and may be asked again) */
      }
    }),
  );
  return out;
}

export type LatLng = { lat: number; lng: number };
const coordMemo = new Map<string, LatLng | null>();

/**
 * Map positions for stops, by name — the website's geocode-batch (stored
 * coordinates, shared cache, Google/Apple, country-checked). One call per 25
 * stops, so a day's map can show seconds after the plan is written instead
 * of waiting for the full structured plan. Signed-in only on the server.
 */
export async function geocodePlaces(names: string[], city: string, country?: string | null): Promise<Record<string, LatLng>> {
  const out: Record<string, LatLng> = {};
  const key = (n: string) => `${city.toLowerCase()}|${n.toLowerCase()}`;
  const ask = [...new Set(names.filter(Boolean))].filter((n) => {
    const hit = coordMemo.get(key(n));
    if (hit) out[n] = hit;
    return hit === undefined;
  });
  const chunks: string[][] = [];
  for (let i = 0; i < ask.length; i += 25) chunks.push(ask.slice(i, i + 25));
  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const res: any = await makeAPICall('/destinations/geocode-batch', {
          method: 'POST',
          body: JSON.stringify({ places: chunk.map((name) => ({ name, city, ...(country ? { country } : {}) })) }),
          timeout: 45000,
        });
        chunk.forEach((n, i) => {
          const r = res?.data?.[i];
          const ok = r && typeof r.lat === 'number' && typeof r.lng === 'number' && !(r.lat === 0 && r.lng === 0);
          coordMemo.set(key(n), ok ? { lat: r.lat, lng: r.lng } : null);
          if (ok) out[n] = { lat: r.lat, lng: r.lng };
        });
      } catch {
        /* the structured plan's coordinates still come later */
      }
    }),
  );
  return out;
}

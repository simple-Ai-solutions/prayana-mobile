// 1-min trip plan — the guide. Cover, the trip's facts, day buttons that jump
// to each day, every day with its route map, stops (why, travel time, hours,
// Directions, tickets) and food; then book the trip, before you go, the tips,
// "change something" with Isha, and Regenerate. Opens a plan just made (key),
// a saved plan by its link (slug) or one from the phone's history (recentId).
// The website's /itinerary/[slug] guide, in black and white.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Share, ActivityIndicator, Alert, Linking } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as WebBrowser from 'expo-web-browser';
import { Image } from 'expo-image';
import { sizedImageUrl } from '../../lib/imageUrl';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { fonts } from '@prayana/shared-ui';
import { useAuth } from '@prayana/shared-hooks';
import { goBack } from '../../lib/goBack';
import { isGuest } from '../../lib/guestSession';
import { usePlanColors } from '../../components/tripPlan/colors';
import { DaySection } from '../../components/tripPlan/DaySection';
import { BeforeYouGo, ReminderSwitch } from '../../components/tripPlan/BeforeYouGo';
import { CompleteYourTrip } from '../../components/tripPlan/CompleteYourTrip';
import { RefineBox } from '../../components/tripPlan/RefineBox';
import { StopEditSheet, type StopTarget } from '../../components/tripPlan/StopEditSheet';
import { PlanLoader } from '../../components/tripPlan/PlanLoader';
import { buildGuide, transportLabel, directionsHref, stopNames, type Guide } from '../../lib/tripPlan/guide';
import { tripForecast, daysFromToday, ymd, type DayWeather } from '../../lib/tripPlan/weather';
import { dropCoordinateOutliers, dropStrayPins } from '../../lib/tripPlan/coordinateOutliers';
import {
  fetchStructuredPlan, fetchPlanBySlug, fetchPlaceImages, geocodePlaces, generatePlan, newProgressId, savePlanToAccount,
  fillMissingDays, fetchDayTickets, type PlanRequest, type LatLng,
  refinePlan,
} from '../../lib/tripPlan/api';
import { planReminderList, schedulePlanReminders, cancelPlanReminders, planRemindersOn } from '../../lib/tripPlan/reminders';
import {
  heldPlan, updateHeldPlan, pendingStructured, requestFor, rememberPlan, saveRequestFor,
  getTripStart, setTripStart, savePlanOffline, offlinePlan,
} from '../../lib/tripPlan/store';
import { getRecentItineraries, addRecentItinerary, setRecentItinerarySlug } from '../../utils/recentItineraries';
import { downloadItineraryPdf } from '../../utils/itineraryPdf';

const SITE = 'https://prayanaai.com';
const COST = 5;

const normMode = (t?: string | null): PlanRequest['transportMode'] => {
  const v = String(t || '').toLowerCase();
  return v.includes('flight') || v.includes('air') ? 'flight' : v.includes('bike') || v.includes('motor') ? 'bike' : 'car_bus';
};

/** A request good enough for the structured plan / Regenerate, from a saved record. */
function requestFromRecord(r: { destination?: string; duration?: any; startingPoint?: string; transportMode?: string }): PlanRequest | null {
  if (!r.destination) return null;
  return {
    destination: r.destination,
    duration: Math.max(1, Math.min(14, parseInt(String(r.duration), 10) || 3)),
    startingPoint: r.startingPoint || '',
    transportMode: normMode(r.transportMode),
    travelMonth: null,
    preferences: { groupType: 'general', budget: 'moderate', pace: 'balanced', travelStyle: 'balanced', vibes: [], diet: null, interests: [] },
  };
}

export default function QuickPlanResult() {
  const c = usePlanColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const guest = isGuest(user);
  const params = useLocalSearchParams<{ key?: string; slug?: string; recentId?: string }>();

  const [markdown, setMarkdown] = useState('');
  const [request, setRequest] = useState<PlanRequest | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [recentId, setRecentId] = useState<string | null>(null);
  const [record, setRecord] = useState<any | null>(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [coords, setCoords] = useState<Record<string, LatLng>>({});
  const [placePhoto, setPlacePhoto] = useState<string | null>(null);
  const [weather, setWeather] = useState<Record<number, DayWeather>>({});
  const [pickingDate, setPickingDate] = useState(false);
  const [filling, setFilling] = useState<number | null>(null);
  const [fillMsg, setFillMsg] = useState('');
  const [regen, setRegen] = useState<{ pid: string; ctrl: AbortController } | null>(null);
  const [regenMsg, setRegenMsg] = useState('');
  // A saved plan with no days in it: its title (or '' when it has none)
  const [unfinished, setUnfinished] = useState<string | null | undefined>(undefined);

  const scrollRef = useRef<ScrollView>(null);
  // A day's top in the days list: its wrapper's place plus the day's place
  // inside it (a "Day N is missing" card can sit above it in the wrapper).
  const wrapY = useRef<Record<number, number>>({});
  const innerY = useRef<Record<number, number>>({});
  const dayTop = (n: number) => (wrapY.current[n] == null ? undefined : wrapY.current[n] + (innerY.current[n] || 0));
  const daysTop = useRef(0);
  const [activeDay, setActiveDay] = useState(1);

  // ---- load ----
  const loadStructured = useCallback(async (req: PlanRequest, pending?: Promise<any> | null) => {
    setRecordLoading(true);
    const rec = (await (pending || fetchStructuredPlan(req)).catch(() => null)) || null;
    setRecordLoading(false);
    if (rec) {
      setRecord(rec);
      const s = rec.slug || rec.urlSlug || null;
      if (s) setSlug((cur) => cur || s);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      // The screen stays mounted when another plan is opened over it: clear
      // the last plan's own things (its start date showed on the next plan).
      setMarkdown('');
      setRecord(null);
      setSlug(null);
      setRecentId(null);
      setRequest(null);
      setStartDate(null);
      setPhotos({});
      setCoords({});
      setPlacePhoto(null);
      setWeather({});
      setFillMsg('');
      setRegenMsg('');
      setRemindMsg('');
      setUnfinished(undefined);
      if (params.key) {
        const held = heldPlan(params.key);
        if (!held) {
          setError('This plan is no longer open. Find it under Recent plans on Home.');
          setLoading(false);
          return;
        }
        setMarkdown(held.markdown);
        setRequest(held.request);
        setSlug(held.slug);
        setRecentId(held.recentId || null);
        setLoading(false);
        const pending = pendingStructured.get(params.key) || null;
        pendingStructured.delete(params.key);
        loadStructured(held.request, pending);
        return;
      }
      if (params.slug) {
        // The copy on the phone opens at once (and with no signal); the
        // server's copy replaces it when it arrives.
        const saved = await offlinePlan([params.slug]);
        if (!alive) return;
        if (saved) {
          setMarkdown(saved.markdown);
          setRecord(saved.record);
          setCoords(saved.coords || {});
          setPhotos(saved.photos || {});
          if (saved.cover) setPlacePhoto(saved.cover);
          setSlug(params.slug);
          setRequest(saved.request || (saved.record ? requestFromRecord(saved.record) : null));
          setLoading(false);
        }
        const rec = await fetchPlanBySlug(params.slug);
        if (!alive) return;
        if (!rec?.markdown) {
          // Found, but Isha never finished writing it (an old plan with no days)
          if (rec && !saved) {
            setRequest(requestFromRecord(rec));
            setUnfinished(rec.title || null);
          } else if (!saved) setError('Couldn’t open this plan. Check your internet and try again.');
          setLoading(false);
          return;
        }
        setMarkdown(rec.markdown);
        setRecord(rec);
        setSlug(rec.slug || params.slug);
        setRequest(requestFromRecord(rec));
        setLoading(false);
        return;
      }
      if (params.recentId) {
        const list = await getRecentItineraries();
        const it = list.find((x) => x.id === params.recentId);
        if (!alive) return;
        if (!it) {
          setError('This plan isn’t on your phone any more.');
          setLoading(false);
          return;
        }
        setMarkdown(it.markdown);
        setRecentId(it.id);
        setSlug(it.slug || null);
        const req = (await requestFor(it.id)) || requestFromRecord(it);
        setRequest(req);
        setLoading(false);
        const saved = await offlinePlan([it.slug, it.id]);
        if (alive && saved && saved.markdown === it.markdown) {
          if (saved.record) setRecord(saved.record);
          setCoords(saved.coords || {});
          setPhotos(saved.photos || {});
          if (saved.cover) setPlacePhoto(saved.cover);
        }
        if (it.slug) {
          const rec = await fetchPlanBySlug(it.slug);
          if (alive && rec) setRecord(rec);
        } else if (req) loadStructured(req);
        return;
      }
      setError('No plan to show.');
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [params.key, params.slug, params.recentId, loadStructured]);

  // Keep the link with the saved plan once the server has made one.
  useEffect(() => {
    if (!slug) return;
    if (recentId) setRecentItinerarySlug(recentId, slug);
    if (params.key) updateHeldPlan(params.key, { slug });
    if (request) rememberPlan({ destination: request.destination, days: request.duration, slug });
    if (!guest) savePlanToAccount(slug);
  }, [slug, recentId, params.key, request, guest]);

  // The trip's start date, kept with the plan on the phone.
  useEffect(() => {
    let alive = true;
    getTripStart([slug, recentId]).then((iso) => {
      if (!alive || !iso) return;
      const [y, m, d] = iso.split('-').map(Number);
      setStartDate((cur) => cur || new Date(y, m - 1, d));
    });
    return () => {
      alive = false;
    };
  }, [slug, recentId]);
  const pickStart = useCallback(
    (d: Date | null) => {
      setStartDate(d);
      setTripStart([slug, recentId], d ? ymd(d) : null);
      // No date, no trip days to remind of
      const key = slug || recentId;
      if (!d && key) {
        cancelPlanReminders(key);
        setRemindOn(false);
      }
    },
    [slug, recentId],
  );

  const guide: Guide | null = useMemo(() => (markdown ? buildGuide(markdown, record) : null), [markdown, record]);
  const destination = guide?.meta.destination || request?.destination || '';
  const title = guide?.meta.title || `${request?.duration || ''}-day ${destination} trip`;

  // A photo for stops the record has none for.
  useEffect(() => {
    if (!guide || !destination) return;
    // One request per day, all at once: Day 1's few stops come back first
    // and show, instead of every photo waiting for the slowest of the trip.
    const perDay = guide.days
      .map((d) => d.slots.flatMap((s) => s.places).filter((p) => !p.image).map((p) => p.name))
      .filter((names) => names.length);
    if (!perDay.length) return;
    let alive = true;
    // A day whose lookup failed (the server was slow) is asked once more:
    // by then the server has usually finished and cached those places.
    perDay.forEach((names) =>
      fetchPlaceImages(names, destination).then(async (m) => {
        if (!alive) return;
        setPhotos((cur) => ({ ...cur, ...m }));
        const left = names.filter((n) => !m[n]);
        if (!left.length) return;
        await new Promise((r) => setTimeout(r, 5000));
        if (!alive) return;
        const again = await fetchPlaceImages(left, destination);
        if (alive) setPhotos((cur) => ({ ...cur, ...again }));
      }),
    );
    return () => {
      alive = false;
    };
    // once per plan, not per photo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markdown, destination, !!record]);

  // Map pins straight away: the structured plan (with coordinates) can take a
  // minute or more, so look the stops up by name as soon as the text is here —
  // the website does the same. Signed-in only (guests get Day 1's map later).
  // Per day, so Day 1's map can draw as soon as its own stops are found.
  const missingCoords = useMemo(
    () => (guide ? guide.days.map((d) => d.slots.flatMap((s) => s.places).filter((p) => !p.coordinates).map((p) => p.name)).filter((n) => n.length) : []),
    [guide],
  );
  useEffect(() => {
    if (guest || !destination || !missingCoords.length) return;
    let alive = true;
    missingCoords.forEach((names) =>
      geocodePlaces(names, destination).then(async (m) => {
        if (!alive) return;
        setCoords((cur) => ({ ...cur, ...m }));
        const left = names.filter((n) => !m[n]);
        if (!left.length) return;
        await new Promise((r) => setTimeout(r, 5000));
        if (!alive) return;
        const again = await geocodePlaces(left, destination);
        if (alive) setCoords((cur) => ({ ...cur, ...again }));
      }),
    );
    return () => {
      alive = false;
    };
  }, [guest, destination, missingCoords.map((n) => n.join('|')).join('/')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each photo once: a stop whose photo already showed goes without one
  // (the record sometimes gives two stops the same picture).
  const days = useMemo(() => {
    if (!guide) return [];
    const used = new Set<string>();
    const once = (url?: string | null) => {
      if (!url || used.has(url)) return null;
      used.add(url);
      return url;
    };
    return guide.days.map((d) => {
      const slots = d.slots.map((sl) => ({
        ...sl,
        places: sl.places.map((p) => ({
          ...p,
          image: once(p.image || photos[p.name] || null),
          coordinates: p.coordinates || coords[p.name] || null,
        })),
      }));
      const stops = slots.flatMap((sl) => sl.places);
      // A stop placed at a far-off namesake would zoom the map out to the
      // whole country — drop it from the map, as the website does.
      // Positions looked up by name are checked harder: one far from the
      // day's other stops is a namesake elsewhere, not the stop.
      const recordStops = stops.filter((p) => !coords[p.name] || p.coordinates !== coords[p.name]);
      const looked = stops.filter((p) => !recordStops.includes(p));
      const kept = [...recordStops, ...(dropCoordinateOutliers(looked.length >= 3 ? looked : stops, { thresholdKm: 100 }) as typeof stops).filter((p) => looked.includes(p))];
      const plotted = stops.filter((p) => kept.includes(p));
      const onMap = dropStrayPins(plotted) as typeof stops;
      // A pin that's off the map is wrong for Directions too ("Chandni Chowk"
      // in Jaipur): those stops go by name instead.
      const wrong = new Set(stops.filter((p) => p.coordinates && !onMap.includes(p)));
      if (wrong.size) {
        for (const sl of slots) sl.places = sl.places.map((p) => (wrong.has(p) ? { ...p, coordinates: null as unknown as LatLng } : p));
      }
      const route = onMap.map((p) => ({
        name: p.name,
        lat: Number(p.coordinates!.lat),
        lng: Number(p.coordinates!.lng),
      }));
      return { ...d, slots, route, image: stops.find((p) => p.image)?.image || null };
    });
  }, [guide, photos, coords]);

  // Keep the plan as shown on the phone — opens instantly and offline.
  useEffect(() => {
    if (!markdown || (!slug && !recentId)) return;
    const t = setTimeout(() => savePlanOffline([slug, recentId], { markdown, record, coords, request, photos, cover: placePhoto }), 1500);
    return () => clearTimeout(t);
  }, [markdown, record, coords, request, slug, recentId, photos, placePhoto]);

  // Each day's forecast once there's a start date (16 days ahead at most).
  const dayPoints = useMemo(() => {
    const out: Record<number, { lat: number; lng: number } | undefined> = {};
    days.forEach((d) => (out[d.dayNumber] = d.route[0] ? { lat: d.route[0].lat, lng: d.route[0].lng } : undefined));
    return out;
  }, [days]);
  const pointsKey = JSON.stringify(dayPoints);
  useEffect(() => {
    if (!startDate || !destination || !days.length) {
      setWeather({});
      return;
    }
    let alive = true;
    tripForecast(destination, startDate, days.map((d) => d.dayNumber), dayPoints).then((w) => alive && setWeather(w));
    return () => {
      alive = false;
    };
  }, [startDate, destination, pointsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Morning and ticket-time reminders, once there's a start date. Kept in step
  // with the date and the days: a new date moves them, no date drops them.
  const remKey = slug || recentId;
  const [remindOn, setRemindOn] = useState(false);
  const [remindMsg, setRemindMsg] = useState('');
  useEffect(() => {
    if (remKey) planRemindersOn(remKey).then(setRemindOn);
  }, [remKey]);
  const syncReminders = useCallback(async (): Promise<number | false> => {
    if (!remKey || !startDate || !days.length) return 0;
    const found = await Promise.all(days.map((d) => fetchDayTickets(destination, stopNames(d)).catch(() => ({} as Record<string, unknown[]>))));
    const ticketed = new Set<string>();
    found.forEach((m) => Object.entries(m || {}).forEach(([name, list]) => list?.length && ticketed.add(name)));
    const route = slug ? `/quick-itinerary/result?slug=${encodeURIComponent(slug)}` : `/quick-itinerary/result?recentId=${encodeURIComponent(recentId || '')}`;
    return schedulePlanReminders(remKey, planReminderList(remKey, days, startDate, destination, ticketed), route);
  }, [remKey, startDate, days, destination, slug, recentId]);
  const daysKey = days.map((d) => `${d.dayNumber}:${d.slots.flatMap((x) => x.places).map((p) => `${p.name}@${p.time || ''}`).join(',')}`).join('|');
  // (No date yet is not "date cleared": on open the date loads after this.
  // Clearing it drops the reminders in pickStart.)
  useEffect(() => {
    if (!remindOn || !remKey || !startDate) return;
    syncReminders();
  }, [remindOn, startDate, daysKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleReminders = useCallback(async () => {
    if (!remKey) return;
    if (remindOn) {
      await cancelPlanReminders(remKey);
      setRemindOn(false);
      setRemindMsg('Reminders off.');
      return;
    }
    const n = await syncReminders();
    if (n === false) {
      setRemindMsg('Allow notifications for Prayana in your phone’s Settings to get reminders.');
      return;
    }
    setRemindOn(true);
    setRemindMsg(n ? `${n} reminder${n > 1 ? 's' : ''} set, one each trip morning and an hour before ticketed stops.` : 'Nothing left to remind you of on these dates.');
  }, [remKey, remindOn, syncReminders]);

  // The cover is the place itself, not the first stop (on a road trip that's
  // somewhere on the way, or the start city).
  const coverPlace = request?.destination || destination;
  useEffect(() => {
    if (!coverPlace) return;
    let alive = true;
    fetchPlaceImages([coverPlace], coverPlace).then((m) => alive && m[coverPlace] && setPlacePhoto(m[coverPlace]));
    return () => {
      alive = false;
    };
  }, [coverPlace]);
  const cover = placePhoto || days[days.length - 1]?.image || days[0]?.image || null;
  const shownDays = guest ? days.slice(0, 1) : days;
  const countryCode: string | null = record?.emergencyContacts?.countryCode ? String(record.emergencyContacts.countryCode).toUpperCase() : null;

  // ---- actions ----
  const share = useCallback(async () => {
    try {
      const link = slug ? `${SITE}/itinerary/${slug}` : null;
      const lines = [
        `${title}`,
        guide?.meta.tagline || '',
        ...days.map((d) => `Day ${d.dayNumber}: ${d.title}`),
        link ? `\nOpen the full plan: ${link}` : '\nMade with Prayana — prayanaai.com',
      ].filter(Boolean);
      await Share.share({ title, message: lines.join('\n'), ...(link ? { url: link } : {}) });
    } catch {
      /* closed */
    }
  }, [slug, title, guide, days]);

  const pdf = useCallback(async () => {
    const res = await downloadItineraryPdf({ markdown, title, destination, duration: String(request?.duration || days.length) });
    if (!res.ok) Alert.alert('Download failed', res.error || 'Could not make the PDF. Please try again.');
  }, [markdown, title, destination, request, days.length]);

  const newTrip = () => router.replace('/quick-itinerary' as any);
  const openPlace = (name: string) => {
    const stop = days.flatMap((d) => d.slots.flatMap((x) => x.places)).find((p) => p.name === name);
    router.push({
      pathname: '/destination/[location]/[place]',
      params: {
        location: encodeURIComponent(destination),
        place: encodeURIComponent(name),
        preview: JSON.stringify({ name, category: '', rating: stop?.rating ?? null, shortDescription: stop?.description || '', image: stop?.image || '', duration: stop?.duration || '' }),
      },
    } as any);
  };

  const regenerate = useCallback(async () => {
    if (!request || regen) return;
    if (guest) {
      router.push('/(auth)/login' as any);
      return;
    }
    const pid = newProgressId();
    const ctrl = new AbortController();
    setRegen({ pid, ctrl });
    setRegenMsg('');
    const req = { ...request, forceRegenerate: true };
    const structured = fetchStructuredPlan(req);
    const out = await generatePlan(req, pid, ctrl);
    setRegen(null);
    if (out.kind === 'ok') {
      setMarkdown(out.markdown);
      setRecord(null);
      setPhotos({});
      setSlug(out.slug);
      const id = await addRecentItinerary({
        title: out.title || title,
        destination: request.destination,
        duration: String(request.duration),
        markdown: out.markdown,
        startingPoint: request.startingPoint,
        transportMode: request.transportMode,
      });
      if (id) {
        setRecentId(id);
        saveRequestFor(id, request);
      }
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      loadStructured(request, structured);
    } else if (out.kind === 'noCredits') setRegenMsg(`${out.message} A new plan uses ${COST} credits.`);
    else if (out.kind === 'cancelled') setRegenMsg('');
    else if (out.kind === 'error') setRegenMsg(out.message);
    else if (out.kind === 'timeout') setRegenMsg('This is taking longer than usual. Please try again.');
    else setRegenMsg('Isha couldn’t write a better plan just now. Please try again.');
  }, [request, regen, guest, title, loadStructured]);

  const refetchAfterRefine = useCallback(async () => {
    if (!slug) return;
    const rec = await fetchPlanBySlug(slug);
    if (rec?.markdown) {
      setMarkdown(rec.markdown);
      setRecord(rec);
      if (recentId) {
        // keep the phone's copy in step
        addRecentItinerary({
          title: rec.title || title,
          destination: rec.destination || destination,
          duration: String(rec.duration || request?.duration || ''),
          markdown: rec.markdown,
          startingPoint: rec.startingPoint || request?.startingPoint,
          transportMode: rec.transportMode || request?.transportMode,
          slug,
        });
      }
    }
  }, [slug, recentId, title, destination, request]);

  // One-tap edits on a stop (swap, move, remove), through refine: saved
  // plans only, and refine needs an account.
  const [editTarget, setEditTarget] = useState<StopTarget | null>(null);
  const onEditStop = useCallback((day: number, name: string) => setEditTarget({ day, name }), []);
  const sendStopEdit = useCallback(
    async (instruction: string) => {
      if (!slug) return { ok: false, text: 'This plan can’t be edited.' };
      const r = await refinePlan(slug, instruction);
      const changed = r.ok && !r.noChanges;
      if (changed) await refetchAfterRefine();
      return { ok: changed, text: r.summary || (changed ? 'Done.' : 'Isha couldn’t make that change. Try “Change something” below.') };
    },
    [slug, refetchAfterRefine],
  );

  // Old plans can skip a day: Isha writes the missing ones (free). Runs on
  // its own once per visit; the card's button tries again.
  const fillDay = useCallback(
    async (n: number) => {
      if (!slug || filling) return;
      setFilling(n);
      setFillMsg('');
      const res = await fillMissingDays(slug);
      if (res.ok && res.pending) {
        // Still writing on the server: look every 10 s (up to 2 min) and keep
        // the card in its "Writing Day N…" state meanwhile.
        for (let i = 0; i < 12; i++) {
          await new Promise((r) => setTimeout(r, 10000));
          const rec = await fetchPlanBySlug(slug);
          const nums = new Set<number>((rec?.days || []).map((x: any) => Number(x.dayNumber)));
          if (rec && nums.has(n)) {
            await refetchAfterRefine();
            break;
          }
        }
      } else if (res.ok && res.filled.length) await refetchAfterRefine();
      else if (!res.ok) {
        setFillMsg(res.message || `Isha couldn’t add Day ${n} just now. Please try again.`);
        // A slow write can outlast the gateway (504) and still be saved:
        // look again shortly, which clears the card if the day arrived.
        setTimeout(() => refetchAfterRefine(), 25000);
      }
      setFilling(null);
    },
    [slug, filling, refetchAfterRefine],
  );
  const autoFilled = useRef<string | null>(null);
  const planDays = Number(String(guide?.meta.duration || '').match(/\d+/)?.[0]) || request?.duration || 0;
  const firstGap = useMemo(() => {
    if (guest || !days.length) return null;
    const last = Math.max(planDays, ...days.map((d) => d.dayNumber));
    for (let n = 1; n <= last; n++) if (!days.some((d) => d.dayNumber === n)) return n;
    return null;
  }, [guest, days, planDays]);
  useEffect(() => {
    if (!slug || firstGap == null || autoFilled.current === slug) return;
    autoFilled.current = slug;
    fillDay(firstGap);
  }, [slug, firstGap, fillDay]);

  const jumpTo = (n: number) => {
    const y = dayTop(n);
    if (y == null) return;
    setActiveDay(n);
    scrollRef.current?.scrollTo({ y: Math.max(0, daysTop.current + y - 64), animated: true });
  };
  // Past the cover photo the page runs under the clock and battery icons;
  // a strip of page colour behind them keeps text from writing over them.
  const [underBar, setUnderBar] = useState(false);
  const onScroll = (y: number) => {
    const past = y > 270 - insets.top;
    if (past !== underBar) setUnderBar(past);
    let cur = 1;
    for (const d of shownDays) {
      const top = dayTop(d.dayNumber);
      if (top != null && daysTop.current + top - 90 <= y) cur = d.dayNumber;
    }
    if (cur !== activeDay) setActiveDay(cur);
  };

  const dateFor = (n: number) => {
    if (!startDate) return null;
    const d = new Date(startDate);
    d.setDate(d.getDate() + n - 1);
    return d;
  };

  // ---- render ----
  if (loading || error || !guide) {
    return (
      <SafeAreaView style={[s.root, { backgroundColor: c.bg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={s.topBar}>
          <Pressable onPress={() => goBack()} accessibilityRole="button" accessibilityLabel="Back" style={[s.round, { borderColor: c.line, backgroundColor: c.bg }]}>
            <Ionicons name="chevron-back" size={20} color={c.ink} />
          </Pressable>
        </View>
        <View style={s.center}>
          {loading ? (
            <ActivityIndicator color={c.ink} />
          ) : (
            <>
              {unfinished !== undefined && !error && request ? (
                <>
                  <Ionicons name="document-text-outline" size={34} color={c.ink} />
                  <Text style={[s.errTitle, { color: c.ink, marginTop: 10 }]}>
                    {unfinished || `${request.duration}-day ${request.destination} trip`}
                  </Text>
                  <Text style={[s.unfinishedSub, { color: c.muted }]}>
                    Isha didn’t finish writing this plan, so there are no days to show. She can write it again for you.
                  </Text>
                  <Pressable
                    onPress={() => router.replace({
                      pathname: '/quick-itinerary',
                      params: { to: request.destination, days: String(request.duration), from: request.startingPoint || '', mode: request.transportMode || '' },
                    } as any)}
                    accessibilityRole="button"
                    style={[s.primary, { backgroundColor: c.ink, marginTop: 16 }]}
                  >
                    <Text style={[s.primaryText, { color: c.onInk }]}>Write this plan again</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[s.errTitle, { color: c.ink }]}>{error || 'This plan is empty.'}</Text>
                  <Pressable onPress={newTrip} accessibilityRole="button" style={[s.primary, { backgroundColor: c.ink, marginTop: 16 }]}>
                    <Text style={[s.primaryText, { color: c.onInk }]}>Plan a new trip</Text>
                  </Pressable>
                </>
              )}
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // The length the trip was planned for (same as the Duration box), not how
  // many day sections came back — Isha now and then skips one.
  const tripDays = Number(String(guide?.meta.duration || '').match(/\d+/)?.[0]) || request?.duration || days.length;
  const facts = [
    { icon: 'calendar-outline' as const, label: 'Duration', value: guide.meta.duration || `${tripDays} days` },
    { icon: 'sunny-outline' as const, label: 'Best time', value: guide.meta.bestTime },
    { icon: 'wallet-outline' as const, label: 'Budget', value: guide.meta.budget },
    { icon: 'navigate-outline' as const, label: 'Getting there', value: guide.meta.transport || transportLabel(request?.transportMode) },
  ].filter((f) => f.value);

  // Where the trip stands against today, once it has a start date.
  const offset = startDate ? daysFromToday(startDate) : null; // days until it starts
  const todayDay = offset != null && offset <= 0 && -offset < tripDays ? 1 - offset : null;
  const endDate = startDate ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + tripDays - 1) : null;
  const rangeLabel = (a: Date, b: Date | null) => {
    const md = (d: Date, month = true) => d.toLocaleDateString('en-IN', month ? { day: 'numeric', month: 'short' } : { day: 'numeric' });
    if (!b) return a.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    return a.getMonth() === b.getMonth() ? `${md(a, false)} – ${md(b)}` : `${md(a)} – ${md(b)}`;
  };
  const shortDate = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const dateNote =
    offset == null ? 'See dates and weather for each day'
    : todayDay ? `You’re on Day ${todayDay} today`
    : offset > 0 ? (offset === 1 ? 'Starts tomorrow' : `Starts in ${offset} days`)
    : 'This trip is over — pick new dates to go again';
  const today = todayDay ? days.find((d) => d.dayNumber === todayDay) || null : null;
  const todayFirst = today?.slots.flatMap((x) => x.places)[0] || null;
  const openUrl = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url));

  // Book from the plan: a cab on the route (dates filled in), tickets, packages.
  const fromCity = guide.meta.from || request?.startingPoint || '';
  const abroad = !!countryCode && countryCode !== 'IN';
  const cabHref = {
    pathname: '/outstation-cabs',
    params: {
      from: fromCity,
      to: destination,
      ...(startDate ? { date: ymd(startDate) } : {}),
      ...(endDate && tripDays > 1 ? { returnDate: ymd(endDate) } : {}),
    },
  };
  const place = destination.split(',')[0].trim();
  const book = [
    ...(!abroad && fromCity ? [{ key: 'cab', icon: 'car-outline' as const, label: 'Cab', sub: fromCity.split(',')[0], go: () => router.push(cabHref as any) }] : []),
    ...(abroad && countryCode ? [{ key: 'esim', icon: 'cellular-outline' as const, label: 'eSIM', sub: 'Data abroad', go: () => router.push(`/esim/${countryCode}` as any) }] : []),
    { key: 'do', icon: 'ticket-outline' as const, label: 'Tickets', sub: 'Things to do', go: () => router.push({ pathname: '/global-experiences', params: { q: place } } as any) },
    { key: 'pkg', icon: 'gift-outline' as const, label: 'Packages', sub: 'Holidays', go: () => router.push({ pathname: '/packages', params: { q: place } } as any) },
  ];

  // Day numbers in order, with any Isha skipped (signed-in only — guests see Day 1).
  const lastDay = Math.max(tripDays, ...days.map((d) => d.dayNumber));
  const missing = guest ? [] : Array.from({ length: lastDay }, (_, i) => i + 1).filter((n) => !days.some((d) => d.dayNumber === n));

  return (
    <View style={[s.root, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        ref={scrollRef}
        stickyHeaderIndices={[2]}
        onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={64}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
      >
        {/* 0 — cover */}
        <View style={[s.cover, { backgroundColor: '#111111' }]}>
          {cover ? <Image source={{ uri: sizedImageUrl(cover, 400) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" /> : null}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.85)']} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
          <View style={[s.coverBar, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={() => goBack()} accessibilityRole="button" accessibilityLabel="Back" style={s.glass}>
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={pdf} accessibilityRole="button" accessibilityLabel="Download PDF" style={s.glass}>
                <Ionicons name="download-outline" size={19} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="Share plan" style={s.glass}>
                <Ionicons name="share-outline" size={19} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
          <View style={s.coverText}>
            <View style={s.sticker}>
              <Text style={s.stickerText}>
                {tripDays}-DAY TRIP{guide.meta.from ? ` · FROM ${guide.meta.from.toUpperCase()}` : ''}
              </Text>
            </View>
            <Text style={s.coverTitle} numberOfLines={3}>{title}</Text>
            {!!guide.meta.tagline && <Text style={s.coverTag} numberOfLines={2}>{guide.meta.tagline}</Text>}
          </View>
        </View>

        {/* 1 — dates, today, facts, actions, book */}
        <View style={s.pad}>
          {/* start date: dates on the days, weather, today */}
          <Pressable
            onPress={() => setPickingDate(true)}
            accessibilityRole="button"
            accessibilityLabel={startDate ? `Trip dates ${shortDate(startDate)} to ${endDate ? shortDate(endDate) : ''}. Change` : 'Add your start date'}
            style={[s.dateCard, { borderColor: c.line, backgroundColor: c.card }]}
          >
            <View style={[s.dateIcon, { backgroundColor: c.soft }]}>
              <Ionicons name="calendar" size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.dateTitle, { color: c.ink }]} numberOfLines={1}>
                {startDate ? rangeLabel(startDate, endDate && tripDays > 1 ? endDate : null) : 'When do you go?'}
              </Text>
              <Text style={[s.dateSub, { color: c.muted }]} numberOfLines={2}>{dateNote}</Text>
            </View>
            <View style={[s.dateBtn, startDate ? { borderColor: c.line, borderWidth: 1 } : { backgroundColor: c.ink }]}>
              <Text style={[s.dateBtnText, { color: startDate ? c.ink : c.onInk }]}>{startDate ? 'Change' : 'Add date'}</Text>
            </View>
          </Pressable>
          {startDate && remKey && offset != null && offset > -tripDays && (
            <ReminderSwitch c={c} reminders={{ on: remindOn, message: remindMsg, toggle: toggleReminders }} />
          )}
          {pickingDate && (
            <DateTimePicker
              value={startDate || new Date()}
              mode="date"
              minimumDate={new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - tripDays + 1)}
              onChange={(e: any, d?: Date) => {
                setPickingDate(false);
                if (e?.type === 'set' && d) pickStart(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
              }}
            />
          )}

          {/* on the trip: today's day first */}
          {today && (
            <View style={[s.todayCard, { backgroundColor: c.ink }]}>
              <Text style={[s.todayKicker, { color: c.onInk }]}>TODAY · DAY {today.dayNumber}</Text>
              <Text style={[s.todayTitle, { color: c.onInk }]} numberOfLines={2}>{today.title}</Text>
              {weather[today.dayNumber] && (
                <Text style={[s.todaySub, { color: c.onInk }]}>
                  {weather[today.dayNumber].label} · {weather[today.dayNumber].hi}° / {weather[today.dayNumber].lo}°
                  {weather[today.dayNumber].rain != null && weather[today.dayNumber].rain! >= 40 ? ` · ${weather[today.dayNumber].rain}% rain` : ''}
                </Text>
              )}
              <View style={s.todayRow}>
                <Pressable onPress={() => jumpTo(today.dayNumber)} accessibilityRole="button" style={[s.todayBtn, { backgroundColor: c.onInk }]}>
                  <Text style={[s.todayBtnText, { color: c.ink }]}>Today’s plan</Text>
                </Pressable>
                {todayFirst && (
                  <Pressable onPress={() => openUrl(directionsHref(todayFirst, destination))} accessibilityRole="link" style={[s.todayBtn, { borderColor: c.onInk, borderWidth: 1 }]}>
                    <Ionicons name="navigate" size={14} color={c.onInk} />
                    <Text style={[s.todayBtnText, { color: c.onInk }]} numberOfLines={1}>First stop</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          <View style={s.factGrid}>
            {facts.map((f) => (
              <View key={f.label} style={[s.fact, { borderColor: c.line, backgroundColor: c.card }]}>
                <View style={s.factHead}>
                  <Ionicons name={f.icon} size={13} color={c.muted} />
                  <Text style={[s.factLabel, { color: c.muted }]}>{f.label}</Text>
                </View>
                <Text style={[s.factValue, { color: c.ink }]} numberOfLines={2}>{f.value}</Text>
              </View>
            ))}
          </View>
          <View style={s.actionRow}>
            <Pressable onPress={share} accessibilityRole="button" style={[s.action, { backgroundColor: c.ink }]}>
              <Ionicons name="share-social-outline" size={15} color={c.onInk} />
              <Text style={[s.actionText, { color: c.onInk }]}>Share</Text>
            </Pressable>
            <Pressable onPress={pdf} accessibilityRole="button" style={[s.action, { borderColor: c.line, borderWidth: 1 }]}>
              <Ionicons name="document-outline" size={15} color={c.ink} />
              <Text style={[s.actionText, { color: c.ink }]}>PDF</Text>
            </Pressable>
            <Pressable onPress={newTrip} accessibilityRole="button" style={[s.action, { borderColor: c.line, borderWidth: 1 }]}>
              <Ionicons name="add" size={16} color={c.ink} />
              <Text style={[s.actionText, { color: c.ink }]}>New trip</Text>
            </Pressable>
          </View>
          {/* book the trip, right here */}
          <Text style={[s.bookHead, { color: c.ink }]}>Book this trip</Text>
          <View style={s.bookRow}>
            {book.map((b) => (
              <Pressable key={b.key} onPress={b.go} accessibilityRole="button" accessibilityLabel={`${b.label}: ${b.sub}`} style={[s.bookTile, { borderColor: c.line, backgroundColor: c.card }]}>
                <Ionicons name={b.icon} size={20} color={c.ink} />
                <Text style={[s.bookLabel, { color: c.ink }]}>{b.label}</Text>
                <Text style={[s.bookSub, { color: c.muted }]} numberOfLines={1}>{b.sub}</Text>
              </Pressable>
            ))}
          </View>

          {recordLoading && (
            <View style={s.loadingLine}>
              <ActivityIndicator size="small" color={c.faint} />
              <Text style={[s.loadingText, { color: c.faint }]}>Adding opening hours and travel times…</Text>
            </View>
          )}
        </View>

        {/* 2 — day buttons (sticky) */}
        <View style={[s.pillsBar, { backgroundColor: c.bg, borderBottomColor: c.line, paddingTop: Math.max(16, insets.top + 6) }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
            {days.map((d) => {
              const on = activeDay === d.dayNumber;
              const locked = guest && d.dayNumber > 1;
              return (
                <Pressable
                  key={d.dayNumber}
                  onPress={() => (locked ? jumpTo(1) : jumpTo(d.dayNumber))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Day ${d.dayNumber}: ${d.title}`}
                  style={[s.pill, { borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card }]}
                >
                  {locked && <Ionicons name="lock-closed" size={11} color={c.muted} />}
                  <Text style={[s.pillText, { color: on ? c.onInk : c.ink }]}>Day {d.dayNumber}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* 3 — the days */}
        <View style={s.pad} onLayout={(e) => (daysTop.current = e.nativeEvent.layout.y)}>
          {shownDays.map((d, i) => (
            <View key={d.dayNumber} onLayout={(e) => (wrapY.current[d.dayNumber] = e.nativeEvent.layout.y)}>
              {missing
                .filter((n) => n > (shownDays[i - 1]?.dayNumber || 0) && n < d.dayNumber)
                .map((n) => (
                  <MissingDay key={`m${n}`} n={n} c={c} canFill={!!slug} busy={filling === n} msg={filling == null ? fillMsg : ''} onFill={() => fillDay(n)} onRegenerate={regenerate} />
                ))}
              <View onLayout={(e) => (innerY.current[d.dayNumber] = e.nativeEvent.layout.y)}>
                <DaySection
                  day={d}
                  place={destination}
                  weekday={dateFor(d.dayNumber)?.getDay() ?? null}
                  dateLabel={dateFor(d.dayNumber)?.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) || null}
                  dayIso={dateFor(d.dayNumber) ? ymd(dateFor(d.dayNumber)!) : null}
                  weather={weather[d.dayNumber] || null}
                  isToday={todayDay === d.dayNumber}
                  c={c}
                  onOpenPlace={openPlace}
                  onEditStop={slug && !guest ? onEditStop : undefined}
                />
              </View>
            </View>
          ))}
          {missing
            .filter((n) => n > (shownDays[shownDays.length - 1]?.dayNumber || 0))
            .map((n) => (
              <MissingDay key={`m${n}`} n={n} c={c} canFill={!!slug} busy={filling === n} msg={filling == null ? fillMsg : ''} onFill={() => fillDay(n)} onRegenerate={regenerate} />
            ))}

          {guest && days.length > 1 && (
            <View style={[s.gate, { borderColor: c.ink }]}>
              <Ionicons name="lock-closed" size={22} color={c.ink} />
              <Text style={[s.gateTitle, { color: c.ink }]}>See all {days.length} days</Text>
              <Text style={[s.gateSub, { color: c.muted }]}>Sign in free to open the full plan, share it and get 100 Isha credits.</Text>
              <Pressable onPress={() => router.push('/(auth)/login' as any)} accessibilityRole="button" style={[s.primary, { backgroundColor: c.ink, marginTop: 14, alignSelf: 'stretch' }]}>
                <Text style={[s.primaryText, { color: c.onInk }]}>Sign in to continue</Text>
              </Pressable>
            </View>
          )}

          {!guest && (
            <>
              {/* finale */}
              <View style={[s.finale, { backgroundColor: c.ink }]}>
                <Text style={[s.finaleKicker, { color: c.onInk }]}>THAT’S YOUR TRIP</Text>
                <Text style={[s.finaleTitle, { color: c.onInk }]}>
                  {days.length} days in {destination}, ready to go.
                </Text>
                <View style={s.finaleRow}>
                  <Pressable onPress={share} accessibilityRole="button" style={[s.finaleBtn, { backgroundColor: c.onInk }]}>
                    <Text style={[s.finaleBtnText, { color: c.ink }]}>Share with friends</Text>
                  </Pressable>
                  <Pressable onPress={newTrip} accessibilityRole="button" style={[s.finaleBtn, { borderColor: c.onInk, borderWidth: 1 }]}>
                    <Text style={[s.finaleBtnText, { color: c.onInk }]}>Plan another</Text>
                  </Pressable>
                </View>
              </View>

              <CompleteYourTrip c={c} destination={destination} countryCode={countryCode} cabHref={fromCity ? cabHref : undefined} />

              <BeforeYouGo c={c} destination={destination} days={days} record={record} startDate={startDate} onPickDate={pickStart} />

              {guide.tips.length > 0 && <Tips c={c} sections={guide.tips} />}

              <RefineBox
                c={c}
                slug={slug}
                enabled={!!slug}
                disabledNote={recordLoading ? 'Isha is still saving this plan — you can change it in a moment.' : 'This plan can’t be edited. Regenerate it to get one Isha can change.'}
                onChanged={refetchAfterRefine}
              />

              <StopEditSheet c={c} target={editTarget} days={days.map((d) => d.dayNumber)} onClose={() => setEditTarget(null)} onSend={sendStopEdit} />

              {request && (
                <View style={[s.regen, { borderColor: c.line }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.regenTitle, { color: c.ink }]}>Not quite right?</Text>
                    <Text style={[s.regenSub, { color: c.muted }]}>Isha writes a fresh plan with the same choices. Uses {COST} credits.</Text>
                  </View>
                  <Pressable onPress={regenerate} accessibilityRole="button" style={[s.regenBtn, { borderColor: c.ink }]}>
                    <Ionicons name="refresh" size={15} color={c.ink} />
                    <Text style={[s.regenBtnText, { color: c.ink }]}>Regenerate</Text>
                  </Pressable>
                </View>
              )}
              {!!regenMsg && <Text style={[s.regenMsg, { color: c.bad }]}>{regenMsg}</Text>}
            </>
          )}
        </View>
      </ScrollView>
      {underBar ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.bg }} /> : null}

      <PlanLoader
        visible={!!regen}
        progressId={regen?.pid || null}
        destination={destination}
        days={request?.duration || days.length}
        onCancel={() => regen?.ctrl.abort()}
      />
    </View>
  );
}

function MissingDay({
  n, c, canFill, busy, msg, onFill, onRegenerate,
}: {
  n: number; c: ReturnType<typeof usePlanColors>; canFill: boolean; busy: boolean; msg: string; onFill: () => void; onRegenerate: () => void;
}) {
  return (
    <View style={[s.missing, { borderColor: c.line }]}>
      <Text style={[s.missingTitle, { color: c.ink }]}>{busy ? `Writing Day ${n}…` : `Day ${n} is missing`}</Text>
      <Text style={[s.missingSub, { color: c.muted }]}>
        {busy ? `Isha is writing the day this plan skipped. The rest of your plan stays as it is.` : canFill ? `Isha skipped this day. She can write Day ${n} for you — free, the other days stay as they are.` : `Isha skipped this day. Regenerate for a plan with every day.`}
      </Text>
      <Pressable onPress={canFill ? onFill : onRegenerate} disabled={busy} accessibilityRole="button" style={[s.missingBtn, { backgroundColor: c.ink, opacity: busy ? 0.6 : 1 }]}>
        {busy ? <ActivityIndicator size="small" color={c.onInk} /> : <Ionicons name={canFill ? 'add' : 'refresh'} size={16} color={c.onInk} />}
        <Text style={[s.missingBtnText, { color: c.onInk }]}>{busy ? `Writing Day ${n}…` : canFill ? `Add Day ${n}` : 'Regenerate'}</Text>
      </Pressable>
      {!!msg && <Text style={[s.missingSub, { color: c.bad, marginTop: 8 }]}>{msg}</Text>}
    </View>
  );
}

function Tips({ c, sections }: { c: ReturnType<typeof usePlanColors>; sections: Guide['tips'] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ marginTop: 28 }}>
      <Text style={[s.h2, { color: c.ink }]}>Good to know</Text>
      <View style={[s.tipsCard, { borderColor: c.line }]}>
        {sections.map((sec, i) => {
          const on = open === sec.title;
          return (
            <View key={sec.title} style={i ? { borderTopWidth: 1, borderTopColor: c.line } : null}>
              <Pressable onPress={() => setOpen(on ? null : sec.title)} accessibilityRole="button" accessibilityState={{ expanded: on }} style={s.tipHead}>
                <Text style={[s.tipTitle, { color: c.ink }]}>{sec.title}</Text>
                <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={c.ink} />
              </Pressable>
              {on && (
                <View style={s.tipBody}>
                  {sec.items.map((t, j) => (
                    <View key={j} style={s.tipRow}>
                      <View style={[s.bullet, { backgroundColor: c.ink }]} />
                      <Text style={[s.tipText, { color: c.muted }]}>{t}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  topBar: { paddingHorizontal: 16, paddingTop: 8 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  unfinishedSub: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, maxWidth: 300 },
  errTitle: { fontFamily: fonts.bold, fontSize: 16, textAlign: 'center', lineHeight: 22 },
  cover: { height: 270, justifyContent: 'space-between' },
  coverBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16 },
  glass: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  coverText: { paddingHorizontal: 16, paddingBottom: 16 },
  sticker: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, marginBottom: 8 },
  stickerText: { fontFamily: fonts.extrabold, fontSize: 11, letterSpacing: 0.6, color: '#111111' },
  coverTitle: { fontFamily: fonts.extrabold, fontSize: 23, lineHeight: 28, color: '#FFFFFF', letterSpacing: -0.3 },
  coverTag: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.88)', marginTop: 4 },
  pad: { paddingHorizontal: 16 },
  factGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  fact: { width: '48.5%', flexGrow: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  factHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  factLabel: { fontFamily: fonts.semibold, fontSize: 12.5 },
  factValue: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 19 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  action: { flex: 1, height: 44, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionText: { fontFamily: fonts.bold, fontSize: 14.5 },
  dateCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 12, marginTop: 14 },
  dateIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dateTitle: { fontFamily: fonts.bold, fontSize: 16 },
  dateSub: { fontFamily: fonts.medium, fontSize: 13, marginTop: 2 },
  dateBtn: { borderRadius: 999, paddingHorizontal: 12, height: 34, alignItems: 'center', justifyContent: 'center' },
  dateBtnText: { fontFamily: fonts.bold, fontSize: 13.5 },
  todayCard: { borderRadius: 18, padding: 16, marginTop: 10 },
  todayKicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, opacity: 0.75 },
  todayTitle: { fontFamily: fonts.extrabold, fontSize: 19, lineHeight: 25, marginTop: 4 },
  todaySub: { fontFamily: fonts.medium, fontSize: 14, marginTop: 4, opacity: 0.9 },
  todayRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  todayBtn: { flex: 1, height: 42, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  todayBtnText: { fontFamily: fonts.bold, fontSize: 14 },
  bookHead: { fontFamily: fonts.bold, fontSize: 16, marginTop: 18 },
  bookRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  bookTile: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 10, gap: 3 },
  bookLabel: { fontFamily: fonts.bold, fontSize: 14.5, marginTop: 4 },
  bookSub: { fontFamily: fonts.medium, fontSize: 12 },
  missing: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 18, padding: 16, marginTop: 24 },
  missingTitle: { fontFamily: fonts.extrabold, fontSize: 18 },
  missingSub: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, marginTop: 4 },
  missingBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 14, marginTop: 12 },
  missingBtnText: { fontFamily: fonts.bold, fontSize: 14.5 },
  loadingLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  loadingText: { fontFamily: fonts.medium, fontSize: 13 },
  pillsBar: { borderBottomWidth: 1, paddingBottom: 8 },
  pills: { gap: 6, paddingHorizontal: 16 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 15, height: 38 },
  pillText: { fontFamily: fonts.bold, fontSize: 14.5 },
  gate: { borderWidth: 1.5, borderRadius: 22, padding: 20, marginTop: 28, alignItems: 'center' },
  gateTitle: { fontFamily: fonts.extrabold, fontSize: 19, marginTop: 8 },
  gateSub: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, marginTop: 6, textAlign: 'center' },
  primary: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryText: { fontFamily: fonts.bold, fontSize: 15 },
  finale: { borderRadius: 22, padding: 20, marginTop: 32 },
  finaleKicker: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 1.2, opacity: 0.7 },
  finaleTitle: { fontFamily: fonts.extrabold, fontSize: 21, lineHeight: 27, marginTop: 6 },
  finaleRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  finaleBtn: { flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  finaleBtnText: { fontFamily: fonts.bold, fontSize: 14 },
  h2: { fontFamily: fonts.extrabold, fontSize: 20 },
  tipsCard: { borderWidth: 1, borderRadius: 18, marginTop: 12, overflow: 'hidden' },
  tipHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14 },
  tipTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  tipBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 8 },
  tipRow: { flexDirection: 'row', gap: 10 },
  bullet: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  tipText: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19 },
  regen: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14, marginTop: 20 },
  regenTitle: { fontFamily: fonts.bold, fontSize: 15 },
  regenSub: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  regenBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, height: 40 },
  regenBtnText: { fontFamily: fonts.bold, fontSize: 13 },
  regenMsg: { fontFamily: fonts.semibold, fontSize: 13, marginTop: 10 },
});

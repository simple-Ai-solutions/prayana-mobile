// 1-min trip plan — the guide. Cover, the trip's facts, day buttons that jump
// to each day, every day with its route map, stops (why, travel time, hours,
// Directions, tickets) and food; then book the trip, before you go, the tips,
// "change something" with Isha, and Regenerate. Opens a plan just made (key),
// a saved plan by its link (slug) or one from the phone's history (recentId).
// The website's /itinerary/[slug] guide, in black and white.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Share, ActivityIndicator, Alert } from 'react-native';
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
import { BeforeYouGo } from '../../components/tripPlan/BeforeYouGo';
import { CompleteYourTrip } from '../../components/tripPlan/CompleteYourTrip';
import { RefineBox } from '../../components/tripPlan/RefineBox';
import { PlanLoader } from '../../components/tripPlan/PlanLoader';
import { buildGuide, transportLabel, type Guide } from '../../lib/tripPlan/guide';
import { dropCoordinateOutliers } from '../../lib/tripPlan/coordinateOutliers';
import {
  fetchStructuredPlan, fetchPlanBySlug, fetchPlaceImages, geocodePlaces, generatePlan, newProgressId, type PlanRequest, type LatLng,
} from '../../lib/tripPlan/api';
import { heldPlan, updateHeldPlan, pendingStructured, requestFor, rememberPlan, saveRequestFor } from '../../lib/tripPlan/store';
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
  const [regen, setRegen] = useState<{ pid: string; ctrl: AbortController } | null>(null);
  const [regenMsg, setRegenMsg] = useState('');

  const scrollRef = useRef<ScrollView>(null);
  const dayY = useRef<Record<number, number>>({});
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
        const rec = await fetchPlanBySlug(params.slug);
        if (!alive) return;
        if (!rec?.markdown) {
          setError('Couldn’t open this plan. Check your internet and try again.');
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
  }, [slug, recentId, params.key, request]);

  const guide: Guide | null = useMemo(() => (markdown ? buildGuide(markdown, record) : null), [markdown, record]);
  const destination = guide?.meta.destination || request?.destination || '';
  const title = guide?.meta.title || `${request?.duration || ''}-day ${destination} trip`;

  // A photo for stops the record has none for.
  useEffect(() => {
    if (!guide || !destination) return;
    const missing = guide.days.flatMap((d) => d.slots.flatMap((s) => s.places)).filter((p) => !p.image).map((p) => p.name);
    if (!missing.length) return;
    let alive = true;
    fetchPlaceImages(missing, destination).then((m) => alive && setPhotos((cur) => ({ ...cur, ...m })));
    return () => {
      alive = false;
    };
    // once per plan, not per photo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markdown, destination, !!record]);

  // Map pins straight away: the structured plan (with coordinates) can take a
  // minute or more, so look the stops up by name as soon as the text is here —
  // the website does the same. Signed-in only (guests get Day 1's map later).
  const [coords, setCoords] = useState<Record<string, LatLng>>({});
  const missingCoords = useMemo(
    () => (guide ? guide.days.flatMap((d) => d.slots.flatMap((s) => s.places)).filter((p) => !p.coordinates).map((p) => p.name) : []),
    [guide],
  );
  useEffect(() => {
    if (guest || !destination || !missingCoords.length) return;
    let alive = true;
    geocodePlaces(missingCoords, destination).then((m) => alive && setCoords((cur) => ({ ...cur, ...m })));
    return () => {
      alive = false;
    };
  }, [guest, destination, missingCoords.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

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
      const route = (dropCoordinateOutliers(stops) as typeof stops).map((p) => ({
        name: p.name,
        lat: Number(p.coordinates!.lat),
        lng: Number(p.coordinates!.lng),
      }));
      return { ...d, slots, route, image: stops.find((p) => p.image)?.image || null };
    });
  }, [guide, photos, coords]);

  // The cover is the place itself, not the first stop (on a road trip that's
  // somewhere on the way, or the start city).
  const [placePhoto, setPlacePhoto] = useState<string | null>(null);
  const coverPlace = request?.destination || destination;
  useEffect(() => {
    if (!coverPlace) return;
    let alive = true;
    fetchPlaceImages([coverPlace], coverPlace).then((m) => alive && setPlacePhoto(m[coverPlace] || null));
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

  const jumpTo = (n: number) => {
    const y = dayY.current[n];
    if (y == null) return;
    setActiveDay(n);
    scrollRef.current?.scrollTo({ y: Math.max(0, daysTop.current + y - 64), animated: true });
  };
  const onScroll = (y: number) => {
    let cur = 1;
    for (const d of shownDays) {
      const top = dayY.current[d.dayNumber];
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
              <Text style={[s.errTitle, { color: c.ink }]}>{error || 'This plan is empty.'}</Text>
              <Pressable onPress={newTrip} accessibilityRole="button" style={[s.primary, { backgroundColor: c.ink, marginTop: 16 }]}>
                <Text style={[s.primaryText, { color: c.onInk }]}>Plan a new trip</Text>
              </Pressable>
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
            <Text style={s.coverTitle} numberOfLines={2}>{title}</Text>
            {!!guide.meta.tagline && <Text style={s.coverTag} numberOfLines={2}>{guide.meta.tagline}</Text>}
          </View>
        </View>

        {/* 1 — facts + actions */}
        <View style={s.pad}>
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
          {shownDays.map((d) => (
            <View key={d.dayNumber} onLayout={(e) => (dayY.current[d.dayNumber] = e.nativeEvent.layout.y)}>
              <DaySection
                day={d}
                place={destination}
                weekday={dateFor(d.dayNumber)?.getDay() ?? null}
                dateLabel={dateFor(d.dayNumber)?.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) || null}
                c={c}
                onOpenPlace={openPlace}
              />
            </View>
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

              <CompleteYourTrip c={c} destination={destination} countryCode={countryCode} />

              <BeforeYouGo c={c} destination={destination} days={days} record={record} startDate={startDate} onPickDate={setStartDate} />

              {guide.tips.length > 0 && <Tips c={c} sections={guide.tips} />}

              <RefineBox
                c={c}
                slug={slug}
                enabled={!!slug}
                disabledNote={recordLoading ? 'Isha is still saving this plan — you can change it in a moment.' : 'This plan can’t be edited. Regenerate it to get one Isha can change.'}
                onChanged={refetchAfterRefine}
              />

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
  errTitle: { fontFamily: fonts.bold, fontSize: 16, textAlign: 'center', lineHeight: 22 },
  cover: { height: 270, justifyContent: 'space-between' },
  coverBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16 },
  glass: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  coverText: { paddingHorizontal: 16, paddingBottom: 16 },
  sticker: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, marginBottom: 8 },
  stickerText: { fontFamily: fonts.extrabold, fontSize: 10, letterSpacing: 0.6, color: '#111111' },
  coverTitle: { fontFamily: fonts.extrabold, fontSize: 20, lineHeight: 25, color: '#FFFFFF', letterSpacing: -0.3 },
  coverTag: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  pad: { paddingHorizontal: 16 },
  factGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  fact: { width: '48.5%', flexGrow: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  factHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  factLabel: { fontFamily: fonts.semibold, fontSize: 11 },
  factValue: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 16 },
  actionRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  action: { flex: 1, height: 38, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionText: { fontFamily: fonts.bold, fontSize: 13 },
  loadingLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  loadingText: { fontFamily: fonts.medium, fontSize: 11.5 },
  pillsBar: { borderBottomWidth: 1, paddingBottom: 8 },
  pills: { gap: 6, paddingHorizontal: 16 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, height: 32 },
  pillText: { fontFamily: fonts.bold, fontSize: 12.5 },
  gate: { borderWidth: 1.5, borderRadius: 22, padding: 20, marginTop: 28, alignItems: 'center' },
  gateTitle: { fontFamily: fonts.extrabold, fontSize: 19, marginTop: 8 },
  gateSub: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, marginTop: 6, textAlign: 'center' },
  primary: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryText: { fontFamily: fonts.bold, fontSize: 15 },
  finale: { borderRadius: 22, padding: 20, marginTop: 32 },
  finaleKicker: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 1.2, opacity: 0.7 },
  finaleTitle: { fontFamily: fonts.extrabold, fontSize: 18, lineHeight: 24, marginTop: 6 },
  finaleRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  finaleBtn: { flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  finaleBtnText: { fontFamily: fonts.bold, fontSize: 14 },
  h2: { fontFamily: fonts.extrabold, fontSize: 17 },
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

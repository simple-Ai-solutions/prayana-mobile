// 1-min trip plan — the form. Same questions, rules and server calls as the
// website's planner (TripPlanningModal): From / To (with "Use my location" and
// month-aware picks), how many days, when (with the month's weather and
// festivals), the way there (worked out for you; Flight only abroad) and
// "Make it yours". Isha writes the plan while the loader shows each day as it
// is written; Cancel stops it before any credit is spent. Black and white.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { Pressable } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { useAuth } from '@prayana/shared-hooks';
import { makeAPICall } from '@prayana/shared-services';
import { goBack } from '../../lib/goBack';
import { isGuest } from '../../lib/guestSession';
import { PlaceAutocompleteInput } from '../../components/common/PlaceAutocompleteInput';
import { PlanLoader } from '../../components/tripPlan/PlanLoader';
import {
  generatePlan, newProgressId, fetchSeasonHint, loadSeasonCalendar, fetchStructuredPlan, fetchSavedPlans, fetchPlaceImages,
  type SeasonAdvice, type SeasonCalendar, type SeasonHint, type TransportMode,
} from '../../lib/tripPlan/api';
import {
  GROUP_OPTIONS, BUDGET_OPTIONS, PACE_OPTIONS, VIBE_OPTIONS, DIET_OPTIONS, PERSONA_DEFAULTS, MONTH_NAMES,
  DAY_CHOICES, MIN_DAYS, MAX_DAYS, upcomingMonths, transportFor, missingField, MISSING_LABEL, buildRequest,
  picksFor, hintLines, monthNumber, countryOfPlace, type Option,
} from '../../lib/tripPlan/form';
import {
  holdPlan, getLastFrom, setLastFrom, guestPlansUsed, countGuestPlan, GUEST_FREE_PLANS, rememberPlan, recentPlan,
  pendingStructured, saveRequestFor, type RecentPlan,
} from '../../lib/tripPlan/store';
import { addRecentItinerary } from '../../utils/recentItineraries';
import { Image as ExpoImage } from 'expo-image';
import { sizedImageUrl } from '../../lib/imageUrl';
import { madeWhen } from '../../lib/tripPlan/when';

const COST = 5;

const TRANSPORTS: { mode: TransportMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { mode: 'car_bus', label: 'Car / bus', icon: 'car-outline' },
  { mode: 'bike', label: 'Motorbike', icon: 'bicycle-outline' },
  { mode: 'flight', label: 'Flight', icon: 'airplane-outline' },
];

async function locateCity(): Promise<string | null> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') return null;
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 }).catch(() => null)) ||
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const places = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }).catch(() => []);
  const p = places?.[0];
  return p?.city || p?.subregion || p?.region || null;
}

export default function QuickPlanForm() {
  const { isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const guest = isGuest(user);
  const params = useLocalSearchParams<{ to?: string; days?: string; from?: string; mode?: string }>();

  const c = useMemo(
    () => ({
      ink: isDarkMode ? '#FFFFFF' : '#111111',
      onInk: isDarkMode ? '#111111' : '#FFFFFF',
      bg: isDarkMode ? '#0B0B0C' : '#FFFFFF',
      card: isDarkMode ? '#17171A' : '#FFFFFF',
      soft: isDarkMode ? 'rgba(255,255,255,0.07)' : '#F4F4F5',
      line: isDarkMode ? 'rgba(255,255,255,0.14)' : '#E4E4E7',
      muted: isDarkMode ? '#A1A1AA' : '#52525B',
      faint: isDarkMode ? '#71717A' : '#A1A1AA',
    }),
    [isDarkMode],
  );

  // ---- form state ----
  const [from, setFrom] = useState(params.from ? String(params.from) : '');
  const [to, setTo] = useState(params.to ? String(params.to) : '');
  const [days, setDays] = useState(() => {
    const n = Number(params.days);
    return n >= MIN_DAYS && n <= MAX_DAYS ? n : 5;
  });
  const months = useMemo(() => upcomingMonths(), []);
  const [month, setMonth] = useState<number | null>(months[0].month);
  const [chosen, setChosen] = useState<TransportMode | ''>(() =>
    (['car_bus', 'bike', 'flight'] as string[]).includes(String(params.mode)) ? (params.mode as TransportMode) : '',
  );
  const [groupType, setGroupType] = useState(PERSONA_DEFAULTS.groupType);
  const [budget, setBudget] = useState(PERSONA_DEFAULTS.budget);
  const [pace, setPace] = useState(PERSONA_DEFAULTS.pace);
  const [vibe, setVibe] = useState(PERSONA_DEFAULTS.vibe);
  const [diet, setDiet] = useState(PERSONA_DEFAULTS.diet);
  const [moreOpen, setMoreOpen] = useState(false);
  const [openField, setOpenField] = useState<'from' | 'to' | null>(null);
  const [nudge, setNudge] = useState<'from' | 'to' | 'transport' | null>(null);

  // ---- helpers loaded on open ----
  const [calendar, setCalendar] = useState<SeasonCalendar | null>(null);
  const [hint, setHint] = useState<{ key: string; data: SeasonHint | null } | null>(null);
  const [locating, setLocating] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [guestUsed, setGuestUsed] = useState(0);
  const [recent, setRecent] = useState<RecentPlan | null>(null);
  const [recentPhoto, setRecentPhoto] = useState<string | null>(null);

  // ---- generation ----
  const [busy, setBusy] = useState(false);
  const [progressId, setProgressId] = useState<string | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);
  const [seasonBlock, setSeasonBlock] = useState<SeasonAdvice | null>(null);
  const [lowQuality, setLowQuality] = useState(false);
  const [noCredits, setNoCredits] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    getLastFrom().then((f) => alive && f && setFrom((cur) => cur || f));
    loadSeasonCalendar().then((cal) => alive && setCalendar(cal));
    guestPlansUsed().then((n) => alive && setGuestUsed(n));
    // The newest plan from this phone, or from the account if one made on
    // another device is newer (signed in only).
    Promise.all([recentPlan(), guest ? Promise.resolve([]) : fetchSavedPlans()]).then(([local, saved]) => {
      if (!alive) return;
      const top = saved[0];
      const fresh = top && Date.now() - top.savedAt < 7 * 24 * 3600 * 1000 && top.days > 0;
      const p =
        fresh && (!local || (top.savedAt > local.at && top.slug !== local.slug))
          ? { destination: top.destination, days: top.days, slug: top.slug, at: top.savedAt }
          : local;
      if (!p) return;
      setRecent(p);
      if (fresh && p.slug === top.slug && top.cover) setRecentPhoto(top.cover);
      else fetchPlaceImages([p.destination], p.destination).then((m) => alive && setRecentPhoto(m[p.destination] || null));
    });
    return () => {
      alive = false;
    };
  }, [guest]);

  useEffect(() => {
    if (guest) return;
    let alive = true;
    (makeAPICall as any)('/auth/profile', { timeout: 10000 })
      .then((r: any) => {
        const p = r?.data?.profile || r?.data;
        const bal = p?.aiCredits?.balance;
        if (alive && typeof bal === 'number') setCredits(bal);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [guest]);

  // The month's verdict + weather for the place, debounced while typing.
  const hintKey = to.trim().length >= 3 && month ? `${to.trim()}|${month}` : null;
  useEffect(() => {
    if (!hintKey || !month) return;
    const place = to.trim();
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const data = await fetchSeasonHint(place, month, countryOfPlace(place), ctrl.signal);
      if (!ctrl.signal.aborted) setHint({ key: hintKey, data });
    }, 450);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // hintKey covers place + month
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintKey]);
  const seasonHint = hint && hint.key === hintKey ? hint.data : null;
  const hintView = hintLines(seasonHint, month);

  const { mode, flightOnly } = transportFor(from, to, chosen);
  const missing = missingField(from, to, mode);
  const picks = useMemo(() => picksFor(month, calendar), [month, calendar]);
  const guestLeft = Math.max(0, GUEST_FREE_PLANS - guestUsed);
  const guestBlocked = guest && guestLeft === 0;
  const notEnough = !guest && credits != null && credits < COST;

  const personaSummary = [
    groupType !== PERSONA_DEFAULTS.groupType && GROUP_OPTIONS.find((o) => o.value === groupType)?.label,
    budget !== PERSONA_DEFAULTS.budget && BUDGET_OPTIONS.find((o) => o.value === budget)?.label,
    pace !== PERSONA_DEFAULTS.pace && PACE_OPTIONS.find((o) => o.value === pace)?.label,
    vibe !== PERSONA_DEFAULTS.vibe && VIBE_OPTIONS.find((o) => o.value === vibe)?.label,
    diet !== PERSONA_DEFAULTS.diet && DIET_OPTIONS.find((o) => o.value === diet)?.label,
  ].filter(Boolean) as string[];

  const clearNotes = () => {
    setError('');
    setSeasonBlock(null);
    setLowQuality(false);
    setNoCredits(null);
  };

  const useMyLocation = useCallback(async () => {
    setLocating(true);
    try {
      const city = await locateCity();
      if (city) {
        setFrom(city);
        setNudge(null);
      } else setError('Allow location to fill your city, or type it in.');
    } catch {
      setError("Couldn't find your location. Type your city instead.");
    } finally {
      setLocating(false);
    }
  }, []);

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const create = useCallback(
    async (opts: { skipSeason?: boolean; force?: boolean; monthOverride?: number | null } = {}) => {
      if (busy) return;
      if (missing) {
        setNudge(missing);
        return;
      }
      if (guestBlocked) {
        router.push('/(auth)/login' as any);
        return;
      }
      if (notEnough) {
        setNoCredits(`A plan uses ${COST} Isha credits. You have ${credits}.`);
        return;
      }
      clearNotes();
      const m = opts.monthOverride !== undefined ? opts.monthOverride : month;
      const req = buildRequest(
        { from, to, days, month: m, mode: mode as TransportMode, groupType, budget, pace, vibe, diet },
        { skipSeason: opts.skipSeason, forceRegenerate: opts.force },
      );
      const pid = newProgressId();
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      setProgressId(pid);
      setBusy(true);
      setLastFrom(from);
      // The detailed plan (pins, hours, photos, the record's link) is free and
      // takes as long: start it now, as the website does.
      const structured = fetchStructuredPlan(req);
      // The plan's cover photo, fetched while Isha writes so it's there on open.
      fetchPlaceImages([req.destination], req.destination).then((m) => {
        if (m[req.destination]) ExpoImage.prefetch(sizedImageUrl(m[req.destination], 400), 'memory-disk').catch(() => {});
      });
      const out = await generatePlan(req, pid, ctrl);
      ctrlRef.current = null;
      setBusy(false);
      setProgressId(null);
      switch (out.kind) {
        case 'ok': {
          if (guest) {
            countGuestPlan();
            setGuestUsed((n) => n + 1);
          }
          if (out.creditsLeft != null) setCredits(out.creditsLeft);
          rememberPlan({ destination: req.destination, days: req.duration, slug: out.slug });
          const recentId = await addRecentItinerary({
            title: out.title || `${req.duration}-day ${req.destination} trip`,
            destination: req.destination,
            duration: String(req.duration),
            markdown: out.markdown,
            startingPoint: req.startingPoint,
            transportMode: req.transportMode,
            ...(out.slug ? { slug: out.slug } : {}),
          });
          if (recentId) saveRequestFor(recentId, req);
          const key = holdPlan({ request: req, markdown: out.markdown, title: out.title, slug: out.slug, seasonAdvice: out.seasonAdvice, recentId });
          pendingStructured.set(key, structured);
          router.push({ pathname: '/quick-itinerary/result', params: { key } } as any);
          return;
        }
        case 'season':
          setSeasonBlock(out.advice);
          return;
        case 'lowQuality':
          setLowQuality(true);
          return;
        case 'noCredits':
          setNoCredits(out.message);
          return;
        case 'cancelled':
          return;
        case 'timeout':
          setError('This is taking longer than usual. Please try again.');
          return;
        default:
          setError(out.message);
      }
    },
    [busy, missing, guestBlocked, notEnough, credits, month, from, to, days, mode, groupType, budget, pace, vibe, diet, guest],
  );

  const cancel = () => ctrlRef.current?.abort();

  const submitLabel = missing
    ? MISSING_LABEL[missing]
    : guestBlocked
      ? 'Sign in to keep planning'
      : `Create my ${days}-day ${to.trim()} plan`;
  const costLine = guest
    ? guestLeft > 0
      ? `${guestLeft} of ${GUEST_FREE_PLANS} free plans left · sign in for 100 free credits`
      : 'Sign in to get 100 free Isha credits'
    : credits != null
      ? `Uses ${COST} Isha credits · ${credits} left`
      : `Uses ${COST} Isha credits`;

  const toneColor = (tone: string) => (tone === 'bad' ? '#B91C1C' : tone === 'warn' ? '#92400E' : c.ink);
  const toneIcon = (tone: string): keyof typeof Ionicons.glyphMap =>
    tone === 'bad' ? 'close-circle' : tone === 'warn' ? 'alert-circle' : tone === 'good' ? 'checkmark-circle' : 'partly-sunny-outline';

  return (
    <SafeAreaView style={[s.root, { backgroundColor: c.bg }]} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={() => goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={[s.iconBtn, { borderColor: c.line }]}>
          <Ionicons name="chevron-back" size={20} color={c.ink} />
        </Pressable>
        <Text style={[s.headerTitle, { color: c.ink }]}>1-min trip plan</Text>
        {!guest && credits != null ? (
          <View style={[s.creditPill, { borderColor: c.line }]} accessibilityLabel={`${credits} Isha credits left`}>
            <Ionicons name="sparkles" size={13} color={c.ink} />
            <Text style={[s.creditText, { color: c.ink }]}>{credits}</Text>
          </View>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[s.content, { paddingBottom: 140 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[s.h1, { color: c.ink }]}>Where to next?</Text>
          <Text style={[s.lede, { color: c.muted }]}>Isha writes a day-by-day plan with places, food, tickets and directions.</Text>

          {recent && !to && (
            <Pressable
              onPress={() =>
                recent.slug
                  ? router.push({ pathname: '/quick-itinerary/result', params: { slug: recent.slug } } as any)
                  : setTo(recent.destination)
              }
              accessibilityRole="button"
              accessibilityLabel={`Continue your ${recent.destination} plan`}
              style={[s.continueCard, { borderColor: c.line, backgroundColor: c.card }]}
            >
              <View style={[s.continueThumb, { backgroundColor: c.soft }]}>
                {recentPhoto ? (
                  <ExpoImage source={{ uri: sizedImageUrl(recentPhoto, 52) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
                ) : (
                  <Ionicons name="map-outline" size={20} color={c.ink} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.continueKicker, { color: c.muted }]} numberOfLines={1}>Continue your plan</Text>
                <Text style={[s.continueTitle, { color: c.ink }]} numberOfLines={1}>
                  {recent.destination} · {recent.days} {recent.days === 1 ? 'day' : 'days'}
                </Text>
                <Text style={[s.continueSub, { color: c.faint }]} numberOfLines={1}>{madeWhen(recent.at)}</Text>
              </View>
              <View style={[s.continueBtn, { backgroundColor: c.ink }]}>
                <Text style={[s.continueBtnText, { color: c.onInk }]}>Open</Text>
              </View>
            </Pressable>
          )}

          {!guest && !to && (
            <Pressable
              onPress={() => router.push('/quick-itinerary/plans' as any)}
              hitSlop={6}
              accessibilityRole="button"
              style={s.allPlans}
            >
              <Ionicons name="albums-outline" size={15} color={c.ink} />
              <Text style={[s.allPlansText, { color: c.ink }]}>Your plans</Text>
              <Ionicons name="chevron-forward" size={14} color={c.muted} />
            </Pressable>
          )}

          {/* From / To — one card, swap on the line between */}
          {/* collapsable={false}: these change zIndex as a list opens; on Fabric a view that
              flips between flattened and real mid-update crashed the app ("Unable to find viewState"). */}
          <View collapsable={false} style={[s.routeCard, { borderColor: c.line, backgroundColor: c.card }, openField ? { zIndex: 20 } : null]}>
            <View collapsable={false} style={[s.routeRow, openField === 'from' && { zIndex: 30 }]}>
              <View style={[s.railDot, { borderColor: c.ink }]} />
              <View style={{ flex: 1 }}>
                <Text style={[s.routeLabel, { color: nudge === 'from' ? '#B91C1C' : c.muted }]}>From</Text>
                <PlaceAutocompleteInput
                  value={from}
                  onChangeText={(t) => {
                    setFrom(t);
                    if (nudge === 'from') setNudge(null);
                    if (error) setError('');
                  }}
                  onDropdownVisibilityChange={(v) => setOpenField(v ? 'from' : (f) => (f === 'from' ? null : f))}
                  placeholder="Your city"
                  hideIcon
                  icon="navigate-outline"
                  iconColor={c.ink}
                  accentColor={c.ink}
                  editable={!busy}
                  accessibilityLabel="From"
                  fieldStyle={s.input}
                  inputStyle={s.inputText}
                />
              </View>
              <Pressable onPress={useMyLocation} disabled={locating} hitSlop={6} accessibilityRole="button" accessibilityLabel="Use my location" style={s.locBtn}>
                {locating ? <ActivityIndicator size="small" color={c.ink} /> : <Ionicons name="locate" size={19} color={c.ink} />}
              </Pressable>
            </View>

            <View style={s.divider}>
              <View style={[s.dividerLine, { backgroundColor: c.line }]} />
              <Pressable onPress={swap} accessibilityRole="button" accessibilityLabel="Swap from and to" style={[s.swapBtn, { borderColor: c.line, backgroundColor: c.card }]}>
                <Ionicons name="swap-vertical" size={15} color={c.ink} />
              </Pressable>
            </View>

            <View collapsable={false} style={[s.routeRow, openField === 'to' && { zIndex: 30 }]}>
              <View style={[s.railPin, { backgroundColor: c.ink }]} />
              <View style={{ flex: 1 }}>
                <Text style={[s.routeLabel, { color: nudge === 'to' ? '#B91C1C' : c.muted }]}>To</Text>
                <PlaceAutocompleteInput
                  value={to}
                  onChangeText={(t) => {
                    setTo(t);
                    if (nudge === 'to') setNudge(null);
                    clearNotes();
                  }}
                  onDropdownVisibilityChange={(v) => setOpenField(v ? 'to' : (f) => (f === 'to' ? null : f))}
                  placeholder="Goa, Manali, Bali…"
                  hideIcon
                  icon="location-outline"
                  iconColor={c.ink}
                  accentColor={c.ink}
                  editable={!busy}
                  accessibilityLabel="To"
                  fieldStyle={s.input}
                  inputStyle={s.inputText}
                />
              </View>
              <View style={{ width: 36 }} />
            </View>
          </View>

          {/* Picks while To is empty */}
          {!to.trim() && (
            <View style={s.picksWrap}>
              <Text style={[s.picksTitle, { color: c.muted }]}>{picks.title}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.picksRow}>
                {picks.picks.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setTo(p.name);
                      setNudge(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Plan ${p.name}`}
                    style={[s.pick, { borderColor: c.line, backgroundColor: c.card }]}
                  >
                    <ExpoImage source={{ uri: sizedImageUrl(p.image, 40) }} style={[s.pickImg, { backgroundColor: c.soft }]} contentFit="cover" cachePolicy="memory-disk" />
                    <Text style={[s.pickName, { color: c.ink }]} numberOfLines={1}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Days — one row, quick picks under it */}
          <Section c={c} title="How many days?">
            <View style={[s.daysRow, { borderColor: c.line }]}>
              <Text style={[s.daysValue, { color: c.ink }]}>
                {days} {days === 1 ? 'day' : 'days'}
              </Text>
              <View style={s.stepper}>
                <Pressable
                  onPress={() => setDays((d) => Math.max(MIN_DAYS, d - 1))}
                  disabled={days <= MIN_DAYS}
                  accessibilityRole="button"
                  accessibilityLabel="One day fewer"
                  style={[s.stepBtn, { borderColor: c.line, opacity: days <= MIN_DAYS ? 0.35 : 1 }]}
                >
                  <Ionicons name="remove" size={18} color={c.ink} />
                </Pressable>
                <Pressable
                  onPress={() => setDays((d) => Math.min(MAX_DAYS, d + 1))}
                  disabled={days >= MAX_DAYS}
                  accessibilityRole="button"
                  accessibilityLabel="One day more"
                  style={[s.stepBtn, { borderColor: c.ink, backgroundColor: c.ink, opacity: days >= MAX_DAYS ? 0.35 : 1 }]}
                >
                  <Ionicons name="add" size={18} color={c.onInk} />
                </Pressable>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chipRow, { marginTop: 10 }]}>
              {DAY_CHOICES.map((n) => (
                <Chip c={c} key={n} label={`${n} days`} on={days === n} onPress={() => setDays(n)} />
              ))}
            </ScrollView>
          </Section>

          {/* When */}
          <Section c={c} title="When are you going?">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
              <Pressable
                onPress={() => setMonth(null)}
                accessibilityRole="button"
                accessibilityLabel="Flexible dates"
                accessibilityState={{ selected: month === null }}
                style={[s.monthTile, { borderColor: month === null ? c.ink : c.line, backgroundColor: month === null ? c.ink : c.card }]}
              >
                <Text style={[s.monthName, { color: month === null ? c.onInk : c.ink }]}>Any</Text>
                <Text style={[s.monthYear, { color: month === null ? c.onInk : c.muted }]}>Flexible</Text>
              </Pressable>
              {months.map((m) => {
                const on = month === m.month;
                return (
                  <Pressable
                    key={`${m.year}-${m.month}`}
                    onPress={() => setMonth(m.month)}
                    accessibilityRole="button"
                    accessibilityLabel={`${MONTH_NAMES[m.month - 1]} ${m.year}`}
                    accessibilityState={{ selected: on }}
                    style={[s.monthTile, { borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card }]}
                  >
                    <Text style={[s.monthName, { color: on ? c.onInk : c.ink }]}>{m.short}</Text>
                    <Text style={[s.monthYear, { color: on ? c.onInk : c.muted }]}>{m.year}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {hintView && (
              <View style={[s.hint, { borderColor: hintView.tone === 'bad' ? '#FCA5A5' : hintView.tone === 'warn' ? '#FCD34D' : c.line, backgroundColor: c.soft }]}>
                <Ionicons name={toneIcon(hintView.tone)} size={17} color={toneColor(hintView.tone)} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.hintTitle, { color: toneColor(hintView.tone) }]}>{hintView.title}</Text>
                  {hintView.facts.length > 0 && <Text style={[s.hintFacts, { color: c.muted }]}>{hintView.facts.join('  ·  ')}</Text>}
                </View>
              </View>
            )}
          </Section>

          {/* Getting there — one segmented control */}
          <Section c={c} title="How will you get there?">
            <View style={[s.segment, { borderColor: nudge === 'transport' ? '#B91C1C' : c.line, backgroundColor: c.soft }]}>
              {TRANSPORTS.map((t) => {
                const on = mode === t.mode;
                const off = flightOnly && t.mode !== 'flight';
                return (
                  <Pressable
                    key={t.mode}
                    onPress={() => {
                      if (off) return;
                      setChosen(t.mode);
                      if (nudge === 'transport') setNudge(null);
                    }}
                    disabled={off}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: off }}
                    style={[s.segBtn, on && { backgroundColor: c.ink }, { opacity: off ? 0.35 : 1 }]}
                  >
                    <Ionicons name={t.icon} size={16} color={on ? c.onInk : c.ink} />
                    <Text style={[s.segText, { color: on ? c.onInk : c.ink }]} numberOfLines={1}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {flightOnly && <Text style={[s.small, { color: c.muted }]}>{to.trim()} is across the border, so the plan starts with a flight.</Text>}
          </Section>

          {/* Make it yours */}
          <View style={[s.moreCard, { borderColor: c.line }]}>
            <Pressable onPress={() => setMoreOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: moreOpen }} style={s.moreHead}>
              <View style={{ flex: 1 }}>
                <Text style={[s.sectionTitle, { color: c.ink }]}>Make it yours</Text>
                <Text style={[s.small, { color: c.muted, marginTop: 2 }]} numberOfLines={1}>
                  {personaSummary.length ? personaSummary.join(' · ') : 'Who’s coming, budget, pace, vibe, food'}
                </Text>
              </View>
              <Ionicons name={moreOpen ? 'chevron-up' : 'chevron-down'} size={20} color={c.ink} />
            </Pressable>
            {moreOpen && (
              <View style={{ gap: 16, marginTop: 6 }}>
                <ChipRow c={c} label="Who’s coming" options={GROUP_OPTIONS} value={groupType} onChange={setGroupType} />
                <ChipRow c={c} label="Budget" options={BUDGET_OPTIONS} value={budget} onChange={setBudget} />
                <ChipRow c={c} label="Pace" options={PACE_OPTIONS} value={pace} onChange={setPace} />
                <ChipRow c={c} label="Vibe" options={VIBE_OPTIONS} value={vibe} onChange={setVibe} />
                <ChipRow c={c} label="Food" options={DIET_OPTIONS} value={diet} onChange={setDiet} />
              </View>
            )}
          </View>

          {/* Outcomes the form handles in place */}
          {seasonBlock && (
            <View style={[s.notice, { borderColor: '#FCA5A5', backgroundColor: c.soft }]}>
              <Text style={[s.noticeTitle, { color: '#B91C1C' }]}>Not the right time</Text>
              {!!seasonBlock.reason && <Text style={[s.noticeBody, { color: c.ink }]}>{seasonBlock.reason}</Text>}
              <View style={[s.wrap, { marginTop: 10 }]}>
                {(seasonBlock.suggestedMonths || []).slice(0, 3).map((name) => {
                  const n = monthNumber(name);
                  if (!n) return null;
                  return (
                    <Pressable
                      key={name}
                      onPress={() => {
                        setMonth(n);
                        create({ monthOverride: n });
                      }}
                      accessibilityRole="button"
                      style={[s.noticeBtn, { backgroundColor: c.ink }]}
                    >
                      <Text style={[s.noticeBtnText, { color: c.onInk }]}>Switch to {MONTH_NAMES[n - 1]}</Text>
                    </Pressable>
                  );
                })}
                <Pressable onPress={() => create({ skipSeason: true })} accessibilityRole="button" style={[s.noticeBtn, { borderColor: c.ink, borderWidth: 1 }]}>
                  <Text style={[s.noticeBtnText, { color: c.ink }]}>Plan it without dates</Text>
                </Pressable>
              </View>
            </View>
          )}

          {lowQuality && (
            <View style={[s.notice, { borderColor: c.line, backgroundColor: c.soft }]}>
              <Text style={[s.noticeTitle, { color: c.ink }]}>That plan didn’t come out well</Text>
              <Text style={[s.noticeBody, { color: c.muted }]}>Isha can write a fresh one for {to.trim()}.</Text>
              <Pressable onPress={() => create({ force: true })} accessibilityRole="button" style={[s.noticeBtn, { backgroundColor: c.ink, alignSelf: 'flex-start', marginTop: 10 }]}>
                <Text style={[s.noticeBtnText, { color: c.onInk }]}>Try again</Text>
              </Pressable>
            </View>
          )}

          {noCredits && (
            <View style={[s.notice, { borderColor: c.line, backgroundColor: c.soft }]}>
              <Text style={[s.noticeTitle, { color: c.ink }]}>You’re out of Isha credits</Text>
              <Text style={[s.noticeBody, { color: c.muted }]}>{noCredits} VIP members plan without limits.</Text>
              <View style={[s.wrap, { marginTop: 10 }]}>
                <Pressable onPress={() => router.push('/profile/membership' as any)} accessibilityRole="button" style={[s.noticeBtn, { backgroundColor: c.ink }]}>
                  <Text style={[s.noticeBtnText, { color: c.onInk }]}>See VIP</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/profile/refer' as any)} accessibilityRole="button" style={[s.noticeBtn, { borderColor: c.ink, borderWidth: 1 }]}>
                  <Text style={[s.noticeBtnText, { color: c.ink }]}>Invite friends</Text>
                </Pressable>
              </View>
            </View>
          )}

          {!!error && (
            <View style={[s.notice, { borderColor: '#FCA5A5', backgroundColor: c.soft, flexDirection: 'row', gap: 8 }]}>
              <Ionicons name="alert-circle" size={18} color="#B91C1C" />
              <Text style={[s.noticeBody, { color: c.ink, flex: 1, marginTop: 0 }]}>{error}</Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Create */}
      <View style={[s.footer, { paddingBottom: 12 + insets.bottom, borderTopColor: c.line, backgroundColor: c.bg }]}>
        <Pressable
          onPress={() => create()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={submitLabel}
          style={[s.cta, { backgroundColor: missing ? c.soft : c.ink }]}
        >
          {!missing && <Ionicons name="sparkles" size={18} color={c.onInk} />}
          <Text style={[s.ctaText, { color: missing ? c.muted : c.onInk }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {submitLabel}
          </Text>
        </Pressable>
        <Text style={[s.costLine, { color: c.muted }]}>{costLine}</Text>
      </View>

      <PlanLoader visible={busy} progressId={progressId} destination={to.trim()} days={days} onCancel={cancel} />
    </SafeAreaView>
  );
}

type Colors = { ink: string; onInk: string; card: string; line: string; muted: string };

function Section({ c, title, children }: { c: Colors; title: string; children: React.ReactNode }) {
  return (
    <View style={s.section}>
      <View style={s.sectionHead}>
        <Text style={[s.sectionTitle, { color: c.ink }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Chip({ c, label, on, onPress, a11y }: { c: Colors; label: string; on: boolean; onPress: () => void; a11y?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={a11y || label}
      style={[s.chip, { borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card }]}
    >
      <Text style={[s.chipText, { color: on ? c.onInk : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

function ChipRow({ c, label, options, value, onChange }: { c: Colors; label: string; options: Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.prefRow}>
      <Text style={[s.prefLabel, { color: c.muted }]}>{label}</Text>
      <View style={s.wrap}>
        {options.map((o) => (
          <Chip c={c} key={o.value || 'none'} label={o.label} on={value === o.value} onPress={() => onChange(o.value)} a11y={`${label}: ${o.label}`} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.bold, fontSize: 16 },
  creditPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, height: 32 },
  creditText: { fontFamily: fonts.bold, fontSize: 13 },
  content: { paddingHorizontal: 16, paddingTop: 6 },
  h1: { fontFamily: fonts.extrabold, fontSize: 24, letterSpacing: -0.4 },
  lede: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, marginTop: 4, marginBottom: 14 },
  continueCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 10, marginBottom: 14 },
  continueThumb: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  continueKicker: { fontFamily: fonts.medium, fontSize: 11.5 },
  continueTitle: { fontFamily: fonts.bold, fontSize: 15, marginTop: 1 },
  continueSub: { fontFamily: fonts.medium, fontSize: 11.5, marginTop: 1 },
  continueBtn: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  allPlans: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: -6, marginBottom: 12, paddingVertical: 4 },
  allPlansText: { fontFamily: fonts.bold, fontSize: 14 },
  continueBtnText: { fontFamily: fonts.bold, fontSize: 13 },
  routeCard: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 4 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  routeRail: { width: 22, alignItems: 'center', paddingTop: 34 },
  railDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2.5 },
  railLine: { width: 2, flex: 1, marginTop: 4, marginBottom: -26 },
  railPin: { width: 10, height: 10, borderRadius: 2 },
  routeLabel: { fontFamily: fonts.semibold, fontSize: 11.5, marginTop: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  input: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36 },
  locBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  picksWrap: { marginTop: 16 },
  picksTitle: { fontFamily: fonts.semibold, fontSize: 12.5, marginBottom: 8 },
  picksRow: { gap: 8, paddingRight: 16 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingLeft: 4, paddingRight: 12, height: 40 },
  pickImg: { width: 32, height: 32, borderRadius: 16 },
  pickName: { fontFamily: fonts.semibold, fontSize: 13 },
  section: { marginTop: 22 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15 },
  stepper: { flexDirection: 'row', gap: 8 },
  stepBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  inputText: { fontFamily: fonts.semibold, fontSize: 16, paddingVertical: 0 },
  divider: { height: 1, justifyContent: 'center', marginLeft: 22 },
  dividerLine: { height: 1 },
  swapBtn: { position: 'absolute', left: -32, top: -15, width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  daysRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 14, paddingLeft: 14, paddingRight: 8, height: 52 },
  daysValue: { fontFamily: fonts.bold, fontSize: 16 },
  chipRow: { gap: 8, paddingRight: 16 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 40, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  segText: { fontFamily: fonts.semibold, fontSize: 13 },
  stepMid: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  stepNum: { fontFamily: fonts.extrabold, fontSize: 30 },
  stepUnit: { fontFamily: fonts.semibold, fontSize: 15 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, height: 34, justifyContent: 'center', flexShrink: 0 },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  monthRow: { gap: 8, paddingRight: 16 },
  monthTile: { minWidth: 60, height: 54, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  monthName: { fontFamily: fonts.bold, fontSize: 14.5 },
  monthYear: { fontFamily: fonts.medium, fontSize: 11.5, marginTop: 1 },
  hint: { flexDirection: 'row', gap: 10, borderWidth: 1, borderRadius: 14, padding: 11, marginTop: 10 },
  hintTitle: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  hintFacts: { fontFamily: fonts.medium, fontSize: 12, marginTop: 2 },
  transportRow: { flexDirection: 'row', gap: 8 },
  transport: { flex: 1, height: 76, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  transportText: { fontFamily: fonts.semibold, fontSize: 13 },
  small: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, marginTop: 8 },
  moreCard: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 22 },
  moreHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prefRow: { gap: 8 },
  prefLabel: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.4 },
  notice: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 18 },
  noticeTitle: { fontFamily: fonts.bold, fontSize: 15 },
  noticeBody: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, marginTop: 4 },
  noticeBtn: { borderRadius: 999, paddingHorizontal: 14, height: 40, justifyContent: 'center' },
  noticeBtnText: { fontFamily: fonts.bold, fontSize: 13.5 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
  cta: { height: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  ctaText: { fontFamily: fonts.bold, fontSize: 15.5, flexShrink: 1 },
  costLine: { fontFamily: fonts.medium, fontSize: 12, textAlign: 'center', marginTop: 7 },
});

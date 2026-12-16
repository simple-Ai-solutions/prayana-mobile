// /monuments/search?name=&city=&nationality=&day= — live tickets for ONE monument.
// Opened from a monument's Book button on /monuments, or a stop in a 1-min
// trip plan (day = that stop's trip day, YYYY-MM-DD, when within reach). Searches the ONDC
// sellers at once, then shows only that monument (matched like the web's
// MonumentDetail: lib/ondcCatalog matchingMonuments + ownMonuments) with its
// visitor type, day, entry slot and ticket counters. Continue hands the
// choice to the checkout (/monuments/book), which sends select.
//
// Nationality and day are search inputs: ASI lists only the day searched, so
// a day without slots in the results is searched again for that day.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, TextInput, Alert, Animated } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { ondcAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { goBack } from '../../lib/goBack';
import { bookColors } from '../../lib/bookButton';
import { findMonument, placeLabel, type Monument } from '../../lib/popularMonuments';
import { useMonumentImages } from '../../lib/monumentImages';
import {
  matchingMonuments, ownMonuments, monumentName, displayName, cheapestPass, passShortName, ageHint, limitsOf, priceOf, money,
  sellsTimedSlots, timedSlots, istToday, dayLabel, dayChip,
  type MonumentGroup, type Nationality, type OndcItem,
} from '../../lib/ondcCatalog';
import { CheckoutBar } from '../../components/booking/CheckoutBar';
import { MonumentHeroVideo } from '../../components/monuments/MonumentHeroVideo';
import { PickDateChip } from '../../components/monuments/PickDateChip';
import { setTicketSession, isTransactionUsed } from '../../components/monuments/ticketSession';

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};
const crew = (n: number) => (n <= 0 ? 'Nobody yet' : n === 1 ? '1 visitor' : `${n} visitors`);
// Tickets can be bought up to 90 days ahead in the picker; the seller decides.
const MAX_DAYS_AHEAD = 90;

type Status = 'loading' | 'done' | 'failed';

export default function MonumentTicketScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const uid = (user as any)?.uid;
  const signedIn = !!uid && uid !== 'guest-user';
  const bk = bookColors(isDarkMode);
  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const cardBg = isDarkMode ? themeColors.surface : '#FFFFFF';
  // A strip behind the status bar fades in once the photo scrolls off, so the
  // clock never sits on the switch or the cards.
  const scrollY = useRef(new Animated.Value(0)).current;
  // The header clip stops once the header has scrolled out of view.
  const [heroOnScreen, setHeroOnScreen] = useState(true);
  useEffect(() => {
    const id = scrollY.addListener(({ value }) => setHeroOnScreen((was) => (value < 240) === was ? was : value < 240));
    return () => scrollY.removeListener(id);
  }, [scrollY]);
  const barOpacity = scrollY.interpolate({ inputRange: [150, 210], outputRange: [0, 1], extrapolate: 'clamp' });

  const params = useLocalSearchParams<{ name?: string; city?: string; nationality?: string; day?: string }>();
  const query = String(params.name || '').trim();
  const [city, setCity] = useState(String(params.city || '').trim());
  const [cityDraft, setCityDraft] = useState(city);
  const [editingCity, setEditingCity] = useState(false);
  const [nat, setNat] = useState<Nationality>(params.nationality === 'FOREIGN' ? 'FOREIGN' : 'INDIAN');

  // Our catalogue entry (photo, place, closing day), when it's one of ours
  const catalogue: Monument | null = useMemo(() => findMonument(query), [query]);
  const imageList = useMemo(() => (catalogue ? [catalogue] : []), [catalogue]);
  const photos = useMonumentImages(imageList);
  const photo = catalogue ? photos[catalogue.name] : undefined;

  // ---- live search --------------------------------------------------------
  // A day handed in (the trip day of a plan's stop) when it's bookable, else today
  const startDay = useMemo(() => {
    const d = String(params.day || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= istToday() && d <= istToday(MAX_DAYS_AHEAD) ? d : istToday();
  }, [params.day]);
  const [searchDay, setSearchDay] = useState(startDay);
  const [chosenDay, setChosenDay] = useState(startDay);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [txn, setTxn] = useState<any>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!query) { setStatus('failed'); setError('No monument was chosen.'); return; }
    // Past midnight since the page opened: never search a day that's gone
    const today = istToday();
    if (searchDay < today) {
      setSearchDay(today);
      if (chosenDay < today) setChosenDay(today);
      return;
    }
    const mine = ++seq.current;
    const stale = () => mine !== seq.current;
    setStatus('loading');
    setError(null);
    (async () => {
      try {
        const res: any = await ondcAPI.searchMonuments({
          monumentName: query,
          ...(city ? { city } : {}),
          date: searchDay,
          nationality: nat,
          category: 'ADULT',
        });
        if (stale()) return;
        if (!res?.transactionId) throw new Error(res?.message || 'The search could not start.');
        const { txn: found, error: err } = await ondcAPI.pollSearch(res.transactionId, {
          isStale: stale,
          onTick: (t: any) => { if (!stale()) setTxn(t); },
        });
        if (stale()) return;
        if (found) { setTxn(found); setStatus('done'); }
        else { setStatus('failed'); setError(err || 'The sellers did not answer. Please try again.'); }
      } catch (e: any) {
        if (stale()) return;
        setStatus('failed');
        setError(e?.message || 'Could not reach the ticket sellers. Check your connection and try again.');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, city, nat, searchDay, retry, catalogue]);

  // Back from the checkout: that search was priced once and the seller won't
  // price it again, so search afresh (the picks above stay as they are).
  useFocusEffect(useCallback(() => {
    if (status === 'done' && isTransactionUsed(txn?.transactionId)) setRetry((n) => n + 1);
  }, [status, txn?.transactionId]));

  // This monument only: the sellers answer with everything in the city
  const groups: MonumentGroup[] = useMemo(() => {
    if (!txn?.searchResults) return [];
    const all = matchingMonuments({ searchResults: txn.searchResults, searchQuery: query, transaction: txn }, nat);
    return all.length ? ownMonuments(all, [catalogue?.name, catalogue?.query, query]) : [];
  }, [txn, query, nat, catalogue]);
  const [groupKey, setGroupKey] = useState<string | null>(null);
  const group = groups.find((g) => g.key === groupKey) || groups[0] || null;

  // ---- tickets --------------------------------------------------------------
  const [counts, setCounts] = useState<Record<string, number>>({});
  // One ticket of the first kind to start: most people only change the number
  useEffect(() => {
    if (!group) return;
    setCounts((c) => {
      if (group.passes.some((p) => (c[p.id] || 0) > 0)) return c;
      const first = group.passes[0];
      const { min, max } = limitsOf(first);
      return first ? { [first.id]: Math.min(Math.max(1, min), max) } : {};
    });
  }, [group]);

  const setCount = (p: OndcItem, n: number) => {
    const { max } = limitsOf(p);
    setCounts((c) => ({ ...c, [p.id]: Math.max(0, Math.min(n, max)) }));
  };

  // Passes under their visitor category ("Foreigner", "SAARC") when there are several
  const sections = useMemo(() => {
    if (!group) return [];
    const out: Array<{ title: string | null; passes: OndcItem[] }> = [];
    for (const p of group.passes) {
      const title = group.categoryOf[p.id] || null;
      const last = out[out.length - 1];
      if (last && last.title === title) last.passes.push(p);
      else out.push({ title, passes: [p] });
    }
    return out.length > 1 ? out : out.map((x) => ({ ...x, title: null }));
  }, [group]);

  // ---- day and slot ---------------------------------------------------------
  const timed = useMemo(() => sellsTimedSlots(group), [group]);
  const slots = useMemo(() => timedSlots(group), [group]);
  const slotsThatDay = slots.filter((x) => x.day === chosenDay);
  const [slotId, setSlotId] = useState('');
  const slot = slotsThatDay.find((x) => x.id === slotId) || slotsThatDay[0] || null;
  const researching = status === 'loading' && !!txn;
  const noSlotThatDay = timed && !slotsThatDay.length;

  // Today's entry slots are over (searched late in the day): move to tomorrow once
  const movedOn = useRef(false);
  const [movedNote, setMovedNote] = useState(false);
  useEffect(() => {
    if (status !== 'done' || movedOn.current) return;
    const today = istToday();
    // Late at night a seller may list nothing at all for today: try tomorrow once too
    const nothingToday = !group || (timed && !slots.some((x) => x.day === today));
    if (chosenDay === today && searchDay === today && nothingToday) {
      movedOn.current = true;
      setMovedNote(true);
      setChosenDay(istToday(1));
      setSearchDay(istToday(1));
    }
  }, [status, group, timed, slots, chosenDay, searchDay]);

  const pickDay = (d: string) => {
    setChosenDay(d);
    setSlotId('');
    setMovedNote(false);
    // The seller lists only the day searched: look this day up
    if (timed && !slots.some((x) => x.day === d) && d !== searchDay) setSearchDay(d);
  };

  const todayKey = istToday();
  const quickDays = useMemo(() => Array.from({ length: 7 }, (_, i) => istToday(i)), [todayKey]);
  const otherDay = quickDays.includes(chosenDay) ? null : chosenDay;
  // A day handed in from a trip plan can sit past the screen's edge: bring
  // its chip into view once, when the strip first lays out.
  const daysRef = useRef<ScrollView>(null);
  const shownStart = useRef(startDay === istToday());
  const showChip = (x: number) => {
    if (shownStart.current) return;
    shownStart.current = true;
    daysRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: false });
  };
  // The monument's weekly closing day (catalogue: only some list one, e.g. the Taj on Fridays)
  const closedOn = useCallback(
    (day: string) => !!catalogue?.closed && catalogue.closed.toLowerCase().includes(weekdayOf(day).toLowerCase()),
    [catalogue?.closed],
  );
  const closedThatDay = closedOn(chosenDay);

  // ---- totals ---------------------------------------------------------------
  const tickets = group ? group.passes.reduce((n, p) => n + (counts[p.id] || 0), 0) : 0;
  const estimate = group ? group.passes.reduce((sum, p) => sum + (priceOf(p) || 0) * (counts[p.id] || 0), 0) : 0;
  const belowMinimum = group?.passes.find((p) => (counts[p.id] || 0) > 0 && (counts[p.id] || 0) < limitsOf(p).min) || null;
  const ready = !!group && tickets > 0 && !belowMinimum && !noSlotThatDay && !closedThatDay && status === 'done';

  const shownName = catalogue?.name || (group ? displayName(monumentName(group)) : query) || 'Monument';
  const place = catalogue ? placeLabel(catalogue) : city || null;

  const changeNat = (n: Nationality) => {
    if (n === nat) return;
    setNat(n);
    setCounts({});
    setGroupKey(null);
    setSlotId('');
  };

  const onContinue = useCallback(async () => {
    if (!group || !txn?.transactionId) return;
    if (!signedIn) {
      Alert.alert('Sign in to book', 'Sign in to book these tickets. Your choice stays here.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Sign in', onPress: () => router.push('/(auth)/login' as any) },
      ]);
      return;
    }
    const items = group.passes
      .filter((p) => (counts[p.id] || 0) > 0)
      .map((p) => ({ id: p.id, quantity: counts[p.id] }));
    setTicketSession({
      transactionId: txn.transactionId,
      group,
      monumentName: shownName,
      place,
      photo: photo || null,
      nationality: nat,
      choice: { items, visitDate: chosenDay, ...(slot ? { fulfillmentId: slot.id } : {}) },
      estimate,
    });
    router.push({ pathname: '/monuments/book', params: { transactionId: txn.transactionId } } as any);
  }, [group, txn, signedIn, counts, shownName, place, photo, nat, chosenDay, slot, estimate]);

  // ---- render ---------------------------------------------------------------
  const firstLoad = status === 'loading' && !txn;
  const empty = status === 'done' && !group;

  const hero = (
    <View style={[s.hero, { paddingTop: insets.top }]}>
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />
      ) : (
        <LinearGradient colors={isDarkMode ? ['#1F2937', '#0B1220'] : ['#475569', '#1E293B']} style={StyleSheet.absoluteFill} />
      )}
      {/* A silent loop over the photo for monuments we have a clip for (Taj Mahal). */}
      <MonumentHeroVideo name={catalogue?.name} onScreen={heroOnScreen} />
      <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.7)']} style={StyleSheet.absoluteFill} />
      <Pressable onPress={() => goBack('/monuments')} style={s.back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
        <Ionicons name="arrow-back" size={22} color="#111827" />
      </Pressable>
      <View style={s.heroText}>
        <Text style={s.heroName} numberOfLines={2}>{shownName}</Text>
        {place ? (
          <View style={s.heroPlaceRow}>
            <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.9)" />
            <Text style={s.heroPlace} numberOfLines={1}>{place}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  const natSwitch = (
    // Solid track (it sits over the photo's edge) and the pick in the Book colour,
    // so both labels read in light and dark and the choice is obvious.
    <View style={[s.seg, { backgroundColor: isDarkMode ? '#232733' : '#E9E9E3', borderColor: isDarkMode ? 'rgba(255,255,255,0.10)' : 'rgba(17,24,39,0.06)' }]}>
      {(['INDIAN', 'FOREIGN'] as Nationality[]).map((n) => {
        const on = n === nat;
        return (
          <Pressable
            key={n}
            onPress={() => changeNat(n)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[s.segBtn, on && { backgroundColor: bookColors(isDarkMode).bg }]}
          >
            <Text style={[s.segText, { color: on ? bookColors(isDarkMode).fg : isDarkMode ? '#D1D5DB' : '#4B5563' }]}>
              {n === 'INDIAN' ? 'Indian' : 'Foreign national'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={[s.screen, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <Animated.ScrollView
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        {hero}
        <View style={s.body}>
          {natSwitch}

          {firstLoad ? (
            <View style={[s.card, s.center, { backgroundColor: cardBg }]}>
              <ActivityIndicator color={themeColors.text} />
              <Text style={[s.loadTitle, { color: themeColors.text }]}>
                {searchDay === istToday() ? 'Checking today’s tickets…' : `Checking tickets for ${dayLabel(searchDay)}…`}
              </Text>
              <Text style={[s.loadText, { color: themeColors.textSecondary }]}>Asking the official ticket seller. This takes a few seconds.</Text>
            </View>
          ) : status === 'failed' && !group ? (
            <View style={[s.card, s.center, { backgroundColor: cardBg }]}>
              <Ionicons name="cloud-offline-outline" size={32} color={themeColors.textTertiary} />
              <Text style={[s.loadTitle, { color: themeColors.text }]}>Couldn’t load tickets</Text>
              <Text style={[s.loadText, { color: themeColors.textSecondary }]}>{error}</Text>
              <Pressable onPress={() => setRetry((n) => n + 1)} style={[s.pillBtn, { backgroundColor: bk.bg }]} accessibilityRole="button">
                <Text style={[s.pillBtnText, { color: bk.fg }]}>Try again</Text>
              </Pressable>
            </View>
          ) : empty ? (
            <View style={[s.card, s.center, { backgroundColor: cardBg }]}>
              <Ionicons name="ticket-outline" size={32} color={themeColors.textTertiary} />
              <Text style={[s.loadTitle, { color: themeColors.text }]}>No tickets for {shownName} right now</Text>
              <Text style={[s.loadText, { color: themeColors.textSecondary }]}>
                The seller didn’t list it{city ? ` in ${city}` : ''} for {nat === 'FOREIGN' ? 'foreign visitors' : 'Indian visitors'} on {dayLabel(searchDay)}. Try again, or search in another city.
              </Text>
              {editingCity ? (
                <View style={s.cityRow}>
                  <TextInput
                    value={cityDraft}
                    onChangeText={setCityDraft}
                    placeholder="City, e.g. Delhi"
                    placeholderTextColor={themeColors.textTertiary}
                    style={[s.cityInput, { color: themeColors.text, borderColor: themeColors.border }]}
                    autoFocus
                    autoCapitalize="words"
                    returnKeyType="search"
                    onSubmitEditing={() => { setEditingCity(false); setCity(cityDraft.trim()); setRetry((n) => n + 1); }}
                  />
                  <Pressable
                    onPress={() => { setEditingCity(false); setCity(cityDraft.trim()); setRetry((n) => n + 1); }}
                    style={[s.pillBtn, { backgroundColor: bk.bg, marginTop: 0 }]}
                    accessibilityRole="button"
                  >
                    <Text style={[s.pillBtnText, { color: bk.fg }]}>Search</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={s.emptyBtns}>
                  <Pressable onPress={() => setRetry((n) => n + 1)} style={[s.pillBtn, { backgroundColor: bk.bg }]} accessibilityRole="button">
                    <Text style={[s.pillBtnText, { color: bk.fg }]}>Try again</Text>
                  </Pressable>
                  <Pressable onPress={() => setEditingCity(true)} style={[s.pillBtn, s.pillOutline, { borderColor: themeColors.border }]} accessibilityRole="button">
                    <Text style={[s.pillBtnText, { color: themeColors.text }]}>Change city</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : group ? (
            <>
              {/* Several of this monument's tickets (Taj Mahal, Taj Mahal Mausoleum) */}
              {groups.length > 1 ? (
                <View style={[s.card, { backgroundColor: cardBg }]}>
                  <Text style={[s.cardTitle, { color: themeColors.text }]}>Which entry?</Text>
                  {groups.map((g, i) => {
                    const on = g.key === group.key;
                    const from = cheapestPass(g);
                    return (
                      <Pressable
                        key={g.key}
                        onPress={() => { setGroupKey(g.key); setCounts({}); setSlotId(''); }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        style={[s.radioRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: themeColors.border }]}
                      >
                        <View style={[s.radio, { borderColor: on ? bk.border : themeColors.textTertiary }]}>
                          {on ? <View style={[s.radioDot, { backgroundColor: bk.border }]} /> : null}
                        </View>
                        <Text style={[s.radioName, { color: themeColors.text }]} numberOfLines={2}>{displayName(monumentName(g))}</Text>
                        {from ? <Text style={[s.radioPrice, { color: themeColors.textSecondary }]}>from {money(from.price?.value)}</Text> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* Day */}
              <View style={[s.card, { backgroundColor: cardBg }]}>
                <Text style={[s.cardTitle, { color: themeColors.text }]}>When are you going?</Text>
                <ScrollView
                  ref={daysRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.days}
                  style={s.daysScroll}
                  onContentSizeChange={() => { if (otherDay && !shownStart.current) { shownStart.current = true; daysRef.current?.scrollToEnd({ animated: false }); } }}
                >
                  {quickDays.map((d) => {
                    const on = d === chosenDay;
                    const c = dayChip(d);
                    const shut = closedOn(d);
                    return (
                      <Pressable
                        key={d}
                        onPress={() => pickDay(d)}
                        onLayout={on ? (e) => showChip(e.nativeEvent.layout.x) : undefined}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={`${dayLabel(d)}${shut ? ', closed' : ''}`}
                        style={[
                          s.dayChip,
                          { borderColor: on ? bk.border : themeColors.border, backgroundColor: on ? bk.bg : 'transparent' },
                          shut && !on && { opacity: 0.55, borderStyle: 'dashed' },
                          shut && { paddingBottom: 12 },
                        ]}
                      >
                        <Text style={[s.dayTop, { color: on ? bk.fg : themeColors.textSecondary }]}>{c.top}</Text>
                        <Text style={[s.dayBottom, { color: on ? bk.fg : themeColors.text }]}>{c.bottom}</Text>
                        {shut ? <Text style={[s.dayClosed, { color: on ? bk.fg : '#DC2626' }]}>Closed</Text> : null}
                      </Pressable>
                    );
                  })}
                  <PickDateChip
                    value={otherDay}
                    valueLabel={otherDay ? `${dayChip(otherDay).top}\n${dayChip(otherDay).bottom}` : undefined}
                    minimumDay={istToday()}
                    maximumDay={istToday(MAX_DAYS_AHEAD)}
                    onPick={pickDay}
                  />
                </ScrollView>
                {movedNote ? (
                  <Text style={[s.note, { color: themeColors.textSecondary }]}>No tickets left for today, so we’re showing tomorrow.</Text>
                ) : null}
                {closedThatDay ? (
                  <Text style={[s.note, s.warn]}>{shownName} is closed on {catalogue?.closed}s. Pick another day to continue.</Text>
                ) : null}

                {/* Entry slot */}
                {timed ? (
                  <View style={{ marginTop: 16 }}>
                    <Text style={[s.subTitle, { color: themeColors.text }]}>Entry slot</Text>
                    {researching ? (
                      <View style={s.slotLoading}>
                        <ActivityIndicator size="small" color={themeColors.textSecondary} />
                        <Text style={[s.note, { color: themeColors.textSecondary, marginTop: 0 }]}>Checking slots for {dayLabel(searchDay)}…</Text>
                      </View>
                    ) : slotsThatDay.length ? (
                      <View style={s.slots}>
                        {slotsThatDay.map((x) => {
                          const on = x.id === slot?.id;
                          return (
                            <Pressable
                              key={x.id}
                              onPress={() => setSlotId(x.id)}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: on }}
                              style={[s.slotChip, { borderColor: on ? bk.border : themeColors.border, backgroundColor: on ? bk.tint : 'transparent' }]}
                            >
                              <Text style={[s.slotName, { color: on ? bk.ink : themeColors.text }]}>{x.label}</Text>
                              <Text style={[s.slotHours, { color: themeColors.textSecondary }]}>{x.hours}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={s.slotLoading}>
                        <Text style={[s.note, { color: themeColors.textSecondary, marginTop: 0, flex: 1 }]}>
                          {status === 'failed' ? error || 'Couldn’t check this day.' : 'No entry slots left for this day. Pick another day.'}
                        </Text>
                        {status === 'failed' ? (
                          <Pressable onPress={() => setRetry((n) => n + 1)} hitSlop={8} accessibilityRole="button">
                            <Text style={[s.link, { color: bk.ink }]}>Retry</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    )}
                  </View>
                ) : null}
              </View>

              {/* Tickets */}
              <View style={[s.card, { backgroundColor: cardBg }]}>
                <Text style={[s.cardTitle, { color: themeColors.text }]}>Who’s coming?</Text>
                {sections.map((sec, si) => (
                  <View key={`${sec.title}-${si}`}>
                    {sec.title ? <Text style={[s.section, { color: themeColors.textTertiary }]}>{sec.title.toUpperCase()}</Text> : null}
                    {sec.passes.map((p, i) => {
                      const { min, max } = limitsOf(p);
                      const value = counts[p.id] || 0;
                      const price = priceOf(p);
                      const sub = [
                        price === 0 ? 'Free' : Number.isFinite(price) ? `${money(p.price?.value)} each` : null,
                        ageHint(p),
                        min > 1 ? `at least ${min}` : null,
                      ].filter(Boolean).join(' · ');
                      const last = si === sections.length - 1 && i === sec.passes.length - 1;
                      return (
                        <View key={p.id} style={[s.counterRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: themeColors.border }]}>
                          <View style={{ flex: 1 }}>
                            <Text style={[s.counterLabel, { color: themeColors.text }]}>{passShortName(p)}</Text>
                            {sub ? <Text style={[s.counterSub, { color: themeColors.textSecondary }]}>{sub}</Text> : null}
                          </View>
                          <View style={s.controls}>
                            <Pressable
                              onPress={() => setCount(p, value - 1)}
                              disabled={value <= 0}
                              accessibilityRole="button"
                              accessibilityLabel={`Fewer ${passShortName(p)}`}
                              style={[s.ctrlBtn, { borderColor: themeColors.border }, value <= 0 && { opacity: 0.4 }]}
                            >
                              <Ionicons name="remove" size={20} color={themeColors.text} />
                            </Pressable>
                            <Text style={[s.ctrlValue, { color: themeColors.text }]}>{value}</Text>
                            <Pressable
                              onPress={() => setCount(p, value + 1)}
                              disabled={value >= max}
                              accessibilityRole="button"
                              accessibilityLabel={`More ${passShortName(p)}`}
                              style={[s.ctrlBtn, { borderColor: themeColors.border }, value >= max && { opacity: 0.4 }]}
                            >
                              <Ionicons name="add" size={20} color={themeColors.text} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ))}
                {belowMinimum ? (
                  <Text style={[s.note, s.warn]}>{passShortName(belowMinimum)} is sold in groups of at least {limitsOf(belowMinimum).min}.</Text>
                ) : null}
              </View>

              <Text style={[s.footNote, { color: themeColors.textTertiary }]}>
                Prices are the official seller’s. You’ll see the final price, with any fees, before you pay.
              </Text>
            </>
          ) : null}
        </View>
      </Animated.ScrollView>
      <Animated.View pointerEvents="none" style={[s.statusCover, { height: insets.top, backgroundColor: pageBg, opacity: barOpacity }]} />

      {group && !empty ? (
        <CheckoutBar
          amount={money(estimate)}
          line={closedThatDay ? `Closed ${catalogue?.closed}s · pick another day` : [crew(tickets), dayLabel(chosenDay), slot?.label].filter(Boolean).join(' · ')}
          title={!signedIn ? 'Sign in' : 'Continue'}
          onPress={onContinue}
          disabled={!ready}
          barBg={cardBg}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  hero: { height: 250, justifyContent: 'space-between' },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0 },
  back: {
    marginTop: 10, marginLeft: 16, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center', justifyContent: 'center',
  },
  heroText: { paddingHorizontal: 20, paddingBottom: 34 },
  heroName: { color: '#fff', fontSize: 28, lineHeight: 34, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  heroPlaceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  heroPlace: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontFamily: fonts.semibold },

  body: { paddingHorizontal: 16, marginTop: -20 },
  seg: { flexDirection: 'row', borderRadius: 999, padding: 4, borderWidth: 1 },
  segBtn: {
    flex: 1, height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  segText: { fontSize: 14, fontFamily: fonts.bold },

  card: { borderRadius: 22, padding: 18, marginTop: 14 },
  center: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  cardTitle: { fontSize: 17, fontFamily: fonts.extrabold, marginBottom: 6 },
  subTitle: { fontSize: 14, fontFamily: fonts.bold, marginBottom: 8 },
  loadTitle: { fontSize: 16, fontFamily: fonts.bold, textAlign: 'center', marginTop: 6 },
  loadText: { fontSize: 13.5, textAlign: 'center', lineHeight: 19, paddingHorizontal: 10 },
  pillBtn: { marginTop: 10, height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pillOutline: { borderWidth: 1 },
  pillBtnText: { fontSize: 14.5, fontFamily: fonts.bold },
  emptyBtns: { flexDirection: 'row', gap: 10 },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, alignSelf: 'stretch' },
  cityInput: { flex: 1, height: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, fontSize: 15 },

  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  radioName: { flex: 1, fontSize: 15, fontFamily: fonts.bold },
  radioPrice: { fontSize: 13, fontFamily: fonts.semibold },

  daysScroll: { marginHorizontal: -18, marginTop: 6 },
  days: { paddingHorizontal: 18, gap: 8 },
  dayChip: { width: 64, height: 64, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayClosed: { position: 'absolute', bottom: 3, fontSize: 9.5, fontFamily: fonts.bold, letterSpacing: 0.3 },
  dayTop: { fontSize: 11.5, fontFamily: fonts.semibold },
  dayBottom: { fontSize: 14, fontFamily: fonts.bold, marginTop: 2 },
  note: { fontSize: 13, marginTop: 10, lineHeight: 18 },
  warn: { color: '#B45309' },
  link: { fontSize: 13.5, fontFamily: fonts.bold },

  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotChip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minWidth: 104 },
  slotName: { fontSize: 14, fontFamily: fonts.bold },
  slotHours: { fontSize: 12.5, marginTop: 2 },
  slotLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },

  section: { fontSize: 11.5, fontFamily: fonts.bold, letterSpacing: 0.8, marginTop: 12 },
  counterRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  counterLabel: { fontSize: 15.5, fontFamily: fonts.bold },
  counterSub: { fontSize: 12.5, marginTop: 2 },
  controls: { flexDirection: 'row', alignItems: 'center' },
  ctrlBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  ctrlValue: { width: 34, textAlign: 'center', fontSize: 16, fontFamily: fonts.bold },

  footNote: { fontSize: 12, textAlign: 'center', marginTop: 14, paddingHorizontal: 20, lineHeight: 17 },
});

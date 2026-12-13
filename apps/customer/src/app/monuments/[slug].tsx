// /monuments/[slug] — one monument's page (/monuments/taj-mahal), like the
// web's app/monuments/[slug] (components/monuments/MonumentDetail.jsx):
//   photos, ★ rating, reviews, hours, about, location   Google Maps, through
//     our server (GET /monuments/place, cached a week there)
//   year built, UNESCO year, photo tip, moods, "from" fee  our list (popularMonuments)
// Distance only after "How far is it?" is tapped (no location prompt on open).
// Booking stays on /monuments/search (day, slot, tickets): the bar at the
// bottom hands over the monument and the visitor type.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, FlatList, Linking, Share, ActivityIndicator, useWindowDimensions,
  type NativeSyntheticEvent, type NativeScrollEvent,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useTheme, fonts } from '@prayana/shared-ui';
import { makeAPICall, getBaseURL } from '@prayana/shared-services';
import { goBack } from '../../lib/goBack';
import { useAutoScroll } from '../../lib/useAutoScroll';
import { bookColors } from '../../lib/bookButton';
import { useMonumentImages } from '../../lib/monumentImages';
import { MONUMENT_COORDS } from '../../lib/monumentCoords';
import {
  POPULAR_MONUMENTS, MONUMENT_CATEGORIES, findBySlug, fromPrice, monumentSlug, placeLabel,
  type Monument, type Nationality,
} from '../../lib/popularMonuments';
import { HeartButton } from '../../components/ui/HeartButton';

type Place = {
  name?: string;
  address?: string;
  rating?: number;
  reviews?: number;
  summary?: string;
  hours?: string[];
  periods?: Array<{ open?: { day: number; time: string }; close?: { day: number; time: string } }>;
  location?: { lat: number; lng: number };
  photos?: Array<{ url: string; by?: string }>;
};

const MOOD = Object.fromEntries(MONUMENT_CATEGORIES.map((c) => [c.id, c]));
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const IST_MS = 330 * 60 * 1000;
/** Now in India time, read with getUTC* (Hermes has no reliable Intl time zones). */
const istNow = () => new Date(Date.now() + IST_MS);

/** "8:30 AM – 5:30 PM daily", or the hours with the closed days named; from Google's weekly text. */
function hoursSummary(weekdayText: string[] = []) {
  if (!weekdayText.length) return null;
  const rows = weekdayText.map((t) => {
    const [day, ...rest] = String(t).split(': ');
    return { day, hours: rest.join(': ').trim() };
  });
  const closed = rows.filter((r) => /closed/i.test(r.hours)).map((r) => r.day);
  const open = rows.filter((r) => !/closed/i.test(r.hours));
  const same = open.length > 0 && open.every((r) => r.hours === open[0].hours);
  return { hours: same ? open[0].hours : null, closed, daily: same && !closed.length };
}

/** Open right now, in India time, from Google's opening periods (null when unknown). */
function openNow(periods: Place['periods'] = []) {
  if (!periods?.length) return null;
  const now = istNow();
  const day = now.getUTCDay();
  const hhmm = now.getUTCHours() * 100 + now.getUTCMinutes();
  return periods.some((p) => {
    if (!p.open) return false;
    if (!p.close) return true; // open around the clock
    const o = Number(p.open.time);
    const c = Number(p.close.time);
    if (p.open.day === day && p.close.day === day) return hhmm >= o && hhmm < c;
    if (p.open.day === day && p.close.day !== day) return hhmm >= o;
    if (p.close.day === day && p.open.day !== day) return hhmm < c;
    return false;
  });
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

export default function MonumentDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const m = findBySlug(String(slug || ''));
  const { themeColors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bk = bookColors(isDarkMode);
  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const cardBg = isDarkMode ? themeColors.surface : '#FFFFFF';
  const c = themeColors;

  const [googlePlace, setPlace] = useState<Place | null | undefined>(undefined); // undefined while loading
  // Google Maps has no listing for some small museums and finds another place
  const place = m?.noGooglePlace ? null : googlePlace;
  const [nat, setNat] = useState<Nationality>('INDIAN');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [distance, setDistance] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [allHours, setAllHours] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!m || m.noGooglePlace) return undefined;
    let live = true;
    makeAPICall(`/monuments/place?name=${encodeURIComponent(m.name)}&city=${encodeURIComponent(m.city)}`, { silent: true } as any)
      .then((r: any) => live && setPlace(r?.place || null))
      .catch(() => live && setPlace(null));
    return () => { live = false; };
  }, [m]);

  // Same city, ones with our photo first
  const nearby = useMemo(
    () => (m
      ? POPULAR_MONUMENTS.filter((x) => x !== m && (x.city === m.city || x.searchCity === m.city || m.searchCity === x.city))
        .sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0))
        .slice(0, 3)
      : []),
    [m],
  );
  const imageFor = useMonumentImages(useMemo(() => (m ? [m, ...nearby] : []), [m, nearby]));
  const photoOf = (x: Monument) => x.image || imageFor[x.name];

  const origin = getBaseURL().replace(/\/api\/?$/, '');
  const photos = useMemo(() => {
    if (!m) return [];
    const ours = m.image ? m.image.replace(/\/500px-/, '/1280px-') : imageFor[m.name];
    return [
      ...(ours ? [{ url: ours, by: m.image ? 'Wikimedia Commons' : 'Prayana' }] : []),
      ...(place?.photos || []).map((p) => ({ url: `${origin}${p.url}`, by: p.by ? `${p.by} · Google Maps` : 'Google Maps' })),
    ].slice(0, 8);
  }, [m, place, origin, imageFor]);
  // The photos turn on their own when there are several.
  const auto = useAutoScroll({ count: photos.length, step: width });

  if (!m) {
    return (
      <View style={[s.flex, { backgroundColor: pageBg, paddingTop: insets.top + 8, paddingHorizontal: 20 }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Pressable onPress={() => goBack('/monuments')} style={[s.round, { backgroundColor: cardBg, borderColor: c.border }]} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={c.text} />
        </Pressable>
        <View style={s.center}>
          <Ionicons name="business-outline" size={44} color={c.textTertiary} />
          <Text style={[s.h2, { color: c.text, textAlign: 'center' }]}>We couldn't find this monument</Text>
          <Pressable onPress={() => router.replace('/monuments' as any)} style={[s.cta, { backgroundColor: bk.bg }]}>
            <Text style={[s.ctaText, { color: bk.fg }]}>All monuments</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const price = fromPrice(m, nat);
  // Our hours (from the seller's own sheet) replace Google's when we have them:
  // Google often has other hours, or another place, for small museums
  const weekHours: string[] = m.hours
    ? [...DAYS.slice(1), DAYS[0]].map((d) => `${d}: ${d === m.closed ? 'Closed' : m.hours}`)
    : place?.hours || [];
  const hours = m.hours ? null : hoursSummary(place?.hours);
  const isOpen = m.hours ? null : openNow(place?.periods);
  const closedDays = m.hours ? (m.closed ? [m.closed] : []) : hours?.closed?.length ? hours.closed : m.closed ? [m.closed] : [];
  const isExperience = m.categories.includes('experiences');
  const where = place?.location || MONUMENT_COORDS[m.name] || null;
  const directions = where
    ? `https://www.google.com/maps/dir/?api=1&destination=${where.lat},${where.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${m.name}, ${placeLabel(m)}`)}`;
  const todayName = DAYS[istNow().getUTCDay()];
  const moods = (m.moods || []).map((id) => MOOD[id]).filter(Boolean);

  const facts = [
    place?.rating != null ? { big: `★ ${place.rating.toFixed(1)}`, small: `${(place.reviews || 0).toLocaleString('en-IN')} reviews` } : null,
    price != null ? { big: price === 0 ? 'Free' : `₹${price.toLocaleString('en-IN')}`, small: 'entry from' } : null,
    m.facts?.built ? { big: m.facts.built, small: 'year built' } : null,
    m.facts?.unesco ? { big: 'UNESCO', small: `World Heritage · ${m.facts.unesco}` } : null,
  ].filter(Boolean) as Array<{ big: string; small: string }>;

  const hoursLine = m.hours || (hours?.hours ? `${hours.hours}${hours.daily ? ' daily' : ''}` : null);

  const howFar = async () => {
    if (!where) { Toast.show({ type: 'error', text1: "We can't work out the distance for this one." }); return; }
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { Toast.show({ type: 'info', text1: 'Allow location to see how far it is.' }); return; }
      const pos = (await Location.getLastKnownPositionAsync({ maxAge: 600000 }))
        || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      setDistance(km({ lat: pos.coords.latitude, lng: pos.coords.longitude }, where));
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't find where you are." });
    } finally {
      setLocating(false);
    }
  };

  const share = async () => {
    try {
      await Share.share({
        title: `${m.name} tickets`,
        message: `${m.name}, ${placeLabel(m)} — book entry tickets on Prayana: https://prayanaai.com/monuments/${monumentSlug(m)}`,
      });
    } catch {
      // dismissed
    }
  };

  const book = () =>
    router.push({ pathname: '/monuments/search', params: { name: m.query, city: m.searchCity || m.city, nationality: nat } } as any);

  const onPhotoScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== photoIdx) setPhotoIdx(i);
  };

  const heroH = 360 + insets.top;
  const know = [
    { ok: true, t: 'Show the QR on your phone at the entry. No printout needed.' },
    !isExperience && { ok: true, t: 'Carry a photo ID; foreign visitors need their passport.' },
    !isExperience && { ok: true, t: 'At most ASI monuments, children under 15 enter free.' },
    !isExperience && { ok: false, t: "Food, tobacco and large bags aren't allowed inside most monuments." },
    closedDays.length > 0 && { ok: false, t: `Closed on ${closedDays.map((d) => `${d}s`).join(', ')}.` },
  ].filter(Boolean) as Array<{ ok: boolean; t: string }>;

  return (
    <View style={[s.flex, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={scrolled && !isDarkMode ? 'dark' : 'light'} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
        scrollEventThrottle={64}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > heroH - insets.top - 70;
          if (past !== scrolled) setScrolled(past);
        }}
      >
        {/* Photos, swipe through */}
        <View style={{ height: heroH, backgroundColor: '#0F172A' }}>
          {photos.length ? (
            <FlatList
              ref={auto.ref}
              {...auto.props}
              data={photos}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(p, i) => `${i}-${p.url}`}
              onScroll={onPhotoScroll}
              scrollEventThrottle={32}
              renderItem={({ item }) => (
                <Image source={{ uri: item.url }} style={{ width, height: heroH }} contentFit="cover" transition={200} cachePolicy="memory-disk" />
              )}
            />
          ) : (
            <LinearGradient colors={['#334155', '#0F172A']} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(0,0,0,0.4)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']}
            locations={[0, 0.35, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={[s.heroBar, { top: insets.top + 8 }]}>
            <Pressable onPress={() => goBack('/monuments')} style={s.glass} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={22} color="#111827" />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={share} style={s.glass} accessibilityLabel="Share">
                <Ionicons name="share-outline" size={20} color="#111827" />
              </Pressable>
              <View style={s.glass}>
                <HeartButton
                  id={`monument-${monumentSlug(m)}`}
                  plain
                  size={20}
                  color="#111827"
                  place={{
                    placeId: `monument-${monumentSlug(m)}`,
                    name: m.name,
                    image: photoOf(m),
                    location: placeLabel(m),
                    description: m.tip,
                    rating: place?.rating,
                  }}
                />
              </View>
            </View>
          </View>
          <View style={s.heroText} pointerEvents="box-none">
            {moods.length ? (
              <View style={s.moods}>
                {moods.slice(0, 3).map((md) => (
                  <View key={md.id} style={s.mood}><Text style={s.moodText}>{md.emoji} {md.label}</Text></View>
                ))}
              </View>
            ) : null}
            <Text style={s.heroName} numberOfLines={2}>{m.name}</Text>
            <View style={s.heroPlace}>
              <Ionicons name="location-outline" size={15} color="rgba(255,255,255,0.88)" />
              <Text style={s.heroPlaceText} numberOfLines={1}>{placeLabel(m)}</Text>
            </View>
            {photos.length > 1 ? (
              <View style={s.photoDots}>
                {photos.map((_, i) => (
                  <View key={i} style={[s.photoDot, i === photoIdx && s.photoDotOn]} />
                ))}
              </View>
            ) : null}
          </View>
          {photos[photoIdx]?.by ? (
            <Text style={[s.credit, { bottom: 40 }]} numberOfLines={1}>📷 {photos[photoIdx].by}</Text>
          ) : null}
        </View>

        <View style={[s.sheet, { backgroundColor: pageBg }]}>
          {/* Quick facts */}
          {facts.length ? (
            <View style={[s.facts, { backgroundColor: cardBg }]}>
              {facts.map((f, i) => (
                <View key={f.big} style={[s.fact, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.border }]}>
                  <Text style={[s.factBig, { color: c.text }]} numberOfLines={1}>{f.big}</Text>
                  <Text style={[s.factSmall, { color: c.textSecondary }]} numberOfLines={2}>{f.small}</Text>
                </View>
              ))}
            </View>
          ) : place === undefined ? (
            <View style={[s.facts, { backgroundColor: cardBg, justifyContent: 'center', paddingVertical: 22 }]}>
              <ActivityIndicator color={c.textSecondary} />
            </View>
          ) : null}

          {/* Open now · hours · distance */}
          <View style={[s.card, { backgroundColor: cardBg }]}>
            {hoursLine || isOpen != null ? (
              <View style={s.infoRow}>
                <View style={[s.infoIcon, { backgroundColor: bk.tint }]}><Ionicons name="time-outline" size={18} color={c.text} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.infoMain, { color: c.text }]}>
                    {isOpen != null ? (
                      <Text style={{ color: isOpen ? '#16A34A' : '#DC2626' }}>{isOpen ? 'Open now' : 'Closed now'}</Text>
                    ) : null}
                    {isOpen != null && hoursLine ? ' · ' : ''}
                    {hoursLine}
                  </Text>
                  {closedDays.length ? (
                    <Text style={[s.infoSub, { color: c.textSecondary }]}>Closed on {closedDays.join(', ')}</Text>
                  ) : null}
                </View>
              </View>
            ) : null}
            <Pressable onPress={distance == null ? howFar : undefined} style={s.infoRow} accessibilityRole="button">
              <View style={[s.infoIcon, { backgroundColor: bk.tint }]}>
                {locating ? <ActivityIndicator size="small" color={c.text} /> : <Ionicons name="navigate-outline" size={18} color={c.text} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.infoMain, { color: c.text }]}>
                  {distance != null ? `${distance < 10 ? distance.toFixed(1) : Math.round(distance).toLocaleString('en-IN')} km from you` : 'How far is it?'}
                </Text>
                <Text style={[s.infoSub, { color: c.textSecondary }]}>
                  {distance != null ? 'As the crow flies' : 'Tap to check with your location'}
                </Text>
              </View>
              {distance == null ? <Ionicons name="chevron-forward" size={18} color={c.textTertiary} /> : null}
            </Pressable>
          </View>

          {/* About + photo tip */}
          {place?.summary || m.tip ? (
            <>
              <Text style={[s.h2, { color: c.text }]}>About</Text>
              {place?.summary ? <Text style={[s.body, { color: c.textSecondary }]}>{place.summary}</Text> : null}
              {m.tip ? (
                <View style={s.tip}>
                  <View style={s.tipIcon}><Ionicons name="camera" size={18} color="#111827" /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.tipTitle}>Photo tip</Text>
                    <Text style={s.tipText}>{m.tip}</Text>
                  </View>
                </View>
              ) : null}
            </>
          ) : null}

          {/* Know before you go */}
          <Text style={[s.h2, { color: c.text }]}>Know before you go</Text>
          <View style={[s.card, { backgroundColor: cardBg, paddingVertical: 6 }]}>
            {know.map((k, i) => (
              <View key={k.t} style={[s.knowRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                <Ionicons name={k.ok ? 'checkmark-circle' : 'close-circle'} size={18} color={k.ok ? '#16A34A' : '#DC2626'} />
                <Text style={[s.knowText, { color: c.text }]}>{k.t}</Text>
              </View>
            ))}
          </View>

          {/* Opening hours (today first; the week on tap) */}
          {weekHours.length ? (
            <>
              <Text style={[s.h2, { color: c.text }]}>Opening hours</Text>
              <View style={[s.card, { backgroundColor: cardBg, paddingVertical: 4 }]}>
                {(allHours ? weekHours : weekHours.filter((t) => t.startsWith(todayName))).map((t, i) => {
                  const [day, ...rest] = t.split(': ');
                  const today = day === todayName;
                  return (
                    <View key={t} style={[s.hourRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                      <Text style={[s.hourDay, { color: today ? c.text : c.textSecondary }, today && { fontFamily: fonts.bold }]}>
                        {day}{today ? ' (today)' : ''}
                      </Text>
                      <Text style={[s.hourVal, { color: /closed/i.test(rest.join('')) ? '#DC2626' : today ? c.text : c.textSecondary }, today && { fontFamily: fonts.bold }]}>
                        {rest.join(': ')}
                      </Text>
                    </View>
                  );
                })}
                <Pressable onPress={() => setAllHours((v) => !v)} style={[s.hourMore, { borderTopColor: c.border }]}>
                  <Text style={[s.hourMoreText, { color: bk.ink }]}>{allHours ? 'Show less' : 'See all week'}</Text>
                  <Ionicons name={allHours ? 'chevron-up' : 'chevron-down'} size={16} color={bk.ink} />
                </Pressable>
              </View>
            </>
          ) : null}

          {/* Location */}
          <Text style={[s.h2, { color: c.text }]}>Location</Text>
          <View style={[s.card, s.locCard, { backgroundColor: isDarkMode ? cardBg : '#EEF4EA' }]}>
            <View style={s.locTop}>
              <View style={[s.pin, { backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF' }]}><Text style={{ fontSize: 20 }}>📍</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={[s.locName, { color: c.text }]}>{place?.name || m.name}</Text>
                <Text style={[s.locAddr, { color: c.textSecondary }]}>{place?.address || placeLabel(m)}</Text>
              </View>
            </View>
            <Pressable onPress={() => Linking.openURL(directions)} style={[s.dirBtn, { backgroundColor: bk.bg }]}>
              <Ionicons name="navigate" size={16} color={bk.fg} />
              <Text style={[s.dirText, { color: bk.fg }]}>Get directions</Text>
            </Pressable>
          </View>

          {/* Nearby */}
          {nearby.length ? (
            <>
              <Text style={[s.h2, { color: c.text }]}>Nearby monuments</Text>
              <View style={{ gap: 10 }}>
                {nearby.map((x) => {
                  const p = fromPrice(x, nat);
                  return (
                    <Pressable
                      key={x.name}
                      onPress={() => router.push(`/monuments/${monumentSlug(x)}` as any)}
                      style={({ pressed }) => [s.near, { backgroundColor: cardBg, opacity: pressed ? 0.9 : 1 }]}
                    >
                      <View style={[s.nearPhoto, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
                        {photoOf(x) ? <Image source={{ uri: photoOf(x) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.nearName, { color: c.text }]} numberOfLines={1}>{x.name}</Text>
                        <Text style={[s.nearMeta, { color: c.textSecondary }]} numberOfLines={1}>
                          {placeLabel(x)}{p != null ? ` · from ₹${p.toLocaleString('en-IN')}` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={c.textTertiary} />
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      {/* Once the photo has scrolled away: a plain bar with the name, so the
          status bar never sits on top of the text */}
      {scrolled ? (
        <View style={[s.topBar, { paddingTop: insets.top + 6, backgroundColor: cardBg, borderBottomColor: c.border }]}>
          <Pressable onPress={() => goBack('/monuments')} hitSlop={8} style={s.topBack} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={c.text} />
          </Pressable>
          <Text style={[s.topTitle, { color: c.text }]} numberOfLines={1}>{m.name}</Text>
          <Pressable onPress={share} hitSlop={8} style={s.topBack} accessibilityLabel="Share">
            <Ionicons name="share-outline" size={21} color={c.text} />
          </Pressable>
        </View>
      ) : null}

      {/* Book bar */}
      <View style={[s.bar, { backgroundColor: cardBg, borderTopColor: c.border, paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          <View style={[s.natSwitch, { backgroundColor: bk.tint }]}>
            {(['INDIAN', 'FOREIGN'] as Nationality[]).map((n) => (
              <Pressable key={n} onPress={() => setNat(n)} style={[s.natBtn, nat === n && { backgroundColor: cardBg }]} accessibilityState={{ selected: nat === n }}>
                <Text style={[s.natText, { color: nat === n ? c.text : c.textSecondary }]}>{n === 'INDIAN' ? 'Indian' : 'Foreign'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[s.barPrice, { color: c.text }]}>
            {price == null ? 'Live prices' : price === 0 ? 'Free entry' : `from ₹${price.toLocaleString('en-IN')}`}
            <Text style={[s.barPer, { color: c.textSecondary }]}>{price ? ' / adult' : ''}</Text>
          </Text>
        </View>
        <Pressable onPress={book} style={({ pressed }) => [s.bookBtn, { backgroundColor: bk.bg, opacity: pressed ? 0.85 : 1 }]} accessibilityRole="button">
          <Text style={[s.bookText, { color: bk.fg }]}>Book tickets</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cta: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 28 },
  ctaText: { fontFamily: fonts.bold, fontSize: 15 },

  heroBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  glass: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  heroText: { position: 'absolute', left: 22, right: 22, bottom: 46 },
  moods: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  mood: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  moodText: { color: '#fff', fontSize: 12, fontFamily: fonts.semibold },
  heroName: { color: '#fff', fontSize: 34, lineHeight: 40, fontFamily: fonts.extrabold },
  heroPlace: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  heroPlaceText: { color: 'rgba(255,255,255,0.9)', fontSize: 15, fontFamily: fonts.medium },
  photoDots: { flexDirection: 'row', gap: 5, marginTop: 14 },
  photoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  photoDotOn: { width: 18, backgroundColor: '#fff' },
  credit: { position: 'absolute', right: 14, color: 'rgba(255,255,255,0.7)', fontSize: 10, maxWidth: 200 },

  sheet: { marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  facts: {
    flexDirection: 'row', borderRadius: 22, paddingVertical: 14,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  fact: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  factBig: { fontSize: 17, fontFamily: fonts.extrabold },
  factSmall: { fontSize: 11.5, marginTop: 2, textAlign: 'center' },
  card: { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  infoIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  infoMain: { fontSize: 15, fontFamily: fonts.bold },
  infoSub: { fontSize: 12.5, marginTop: 1 },

  h2: { fontSize: 20, fontFamily: fonts.extrabold, marginTop: 12, marginLeft: 2 },
  body: { fontSize: 15, lineHeight: 23, marginHorizontal: 2 },
  tip: { flexDirection: 'row', gap: 12, borderRadius: 20, padding: 16, backgroundColor: '#111827', marginTop: 4 },
  tipIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FDE047', alignItems: 'center', justifyContent: 'center' },
  tipTitle: { color: '#FDE047', fontSize: 13, fontFamily: fonts.bold },
  tipText: { color: '#E5E7EB', fontSize: 14, lineHeight: 20, marginTop: 2 },

  knowRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11 },
  knowText: { flex: 1, fontSize: 14, lineHeight: 20 },
  hourRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 11 },
  hourDay: { fontSize: 14 },
  hourVal: { fontSize: 14, textAlign: 'right', flexShrink: 1 },
  hourMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  hourMoreText: { fontSize: 13.5, fontFamily: fonts.bold },

  locCard: { paddingVertical: 16, gap: 14 },
  locTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pin: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  locName: { fontSize: 15, fontFamily: fonts.bold },
  locAddr: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  dirBtn: { height: 46, borderRadius: 23, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dirText: { fontSize: 15, fontFamily: fonts.bold },

  near: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, borderRadius: 20 },
  nearPhoto: { width: 60, height: 60, borderRadius: 16, overflow: 'hidden' },
  nearName: { fontSize: 15, fontFamily: fonts.bold },
  nearMeta: { fontSize: 13, marginTop: 2 },

  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, fontSize: 17, fontFamily: fonts.bold, textAlign: 'center' },
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 18, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth,
  },
  natSwitch: { flexDirection: 'row', alignSelf: 'flex-start', borderRadius: 999, padding: 3 },
  natBtn: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  natText: { fontSize: 12, fontFamily: fonts.bold },
  barPrice: { fontSize: 18, fontFamily: fonts.extrabold, marginTop: 6 },
  barPer: { fontSize: 13, fontFamily: fonts.medium },
  bookBtn: { height: 52, borderRadius: 26, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center' },
  bookText: { fontSize: 16, fontFamily: fonts.bold },
});

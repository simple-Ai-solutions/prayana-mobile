// One day of the 1-min plan: its route map, each stop with why it's there,
// the time to get there, an opening-hours check, Directions and partner
// tickets (ours first: monuments we sell entry for, booked in the app for
// that trip day); then food, things to try and a nearby side trip. The website's
// GuideDaySection, in black and white.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Linking, Platform, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { sizedImageUrl } from '../../lib/imageUrl';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { DARK_MAP_STYLE } from './mapStyle';
import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import type { GuideDay, GuideStop } from '../../lib/tripPlan/guide';
import { routeHref, directionsHref, legText, stopNames } from '../../lib/tripPlan/guide';
import { hoursCheck } from '../../lib/tripPlan/openingHours';
import { fetchDayTickets, fetchPlaceImages, type Ticket } from '../../lib/tripPlan/api';
import { monumentForStop, monumentBooking, monumentFrom } from '../../lib/tripPlan/monumentMatch';
import type { Monument } from '../../lib/popularMonuments';
import type { PlanColors } from './colors';
import type { DayWeather } from '../../lib/tripPlan/weather';

const SYMBOL: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', THB: '฿', SGD: 'S$', JPY: '¥' };
/** "Viator", "Headout": whose site the ticket opens. */
export const partnerName = (t: Ticket) => {
  const s = String(t.source || '').trim();
  return s ? `${s[0].toUpperCase()}${s.slice(1)}` : 'the partner’s page';
};

export const ticketPrice = (t: Ticket) => {
  const sym = SYMBOL[t.currency] ?? `${t.currency} `;
  const n = Math.round(Number(t.price) || 0);
  return n > 0 ? `${sym}${n.toLocaleString(t.currency === 'INR' ? 'en-IN' : 'en-US')}` : null;
};
const openUrl = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url));

const MAP_HEIGHT = 180;

function DayMap({ day, c }: { day: GuideDay; c: PlanColors }) {
  const pts = day.route;
  // The camera is worked out here, zoom included, and set once. On Android
  // initialRegion is first drawn at a guessed zoom 10 and only corrected after
  // layout, and the lite map keeps that first picture (a long drive showed
  // open sea; a camera move later left the pins off the route line). A box
  // round the stops: a margin all round, more at the bottom for the "Route in
  // Google Maps" button, at least ~1.5 km across.
  const { width } = useWindowDimensions();
  const camera = useMemo(() => {
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const latSpan = Math.max(0.012, maxLat - minLat);
    const lngSpan = Math.max(0.012, maxLng - minLng);
    const north = maxLat + latSpan * 0.3;
    const south = minLat - latSpan * 0.55;
    const west = minLng - lngSpan * 0.2;
    const east = maxLng + lngSpan * 0.2;
    const merc = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
    const unmerc = (y: number) => (Math.atan(Math.exp((y * Math.PI) / 180)) * 360) / Math.PI - 90;
    const wDp = Math.max(200, width - 40);
    const zoomX = Math.log2((wDp * 360) / ((east - west) * 256));
    const zoomY = Math.log2((MAP_HEIGHT * 360) / ((merc(north) - merc(south)) * 256));
    return {
      center: { latitude: unmerc((merc(north) + merc(south)) / 2), longitude: (west + east) / 2 },
      // Whole levels: the lite map rounds a half level up, cutting the ends off
      zoom: Math.max(3, Math.min(16, Math.floor(Math.min(zoomX, zoomY)))),
      heading: 0,
      pitch: 0,
      altitude: 0,
    };
  }, [pts, width]);
  const mapRef = useRef<MapView>(null);
  if (!pts.length) return null;
  const href = routeHref(pts);
  return (
    <View style={[s.mapWrap, { borderColor: c.line }]}>
      <MapView
        ref={mapRef}
        style={s.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialCamera={camera}
        liteMode={Platform.OS === 'android'}
        customMapStyle={c.dark ? DARK_MAP_STYLE : undefined}
        userInterfaceStyle={c.dark ? 'dark' : 'light'}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        toolbarEnabled={false}
        accessibilityLabel={`Map of day ${day.dayNumber}: ${pts.map((p) => p.name).join(', ')}`}
      >
        {pts.length > 1 && <Polyline coordinates={pts.map((p) => ({ latitude: p.lat, longitude: p.lng }))} strokeColor={c.dark ? '#FFFFFF' : '#111111'} strokeWidth={3} />}
        {pts.map((p, i) => (
          // Centred in a fixed box and anchored at its centre: with the default
          // bottom anchor the lite map drew each pin up and left of its point.
          <Marker key={`${p.name}-${i}`} coordinate={{ latitude: p.lat, longitude: p.lng }} anchor={{ x: 0.5, y: 0.5 }} title={`${i + 1}. ${p.name}`}>
            <View style={s.pinBox}>
              <View style={[s.pin, c.dark && { backgroundColor: '#FFFFFF', borderColor: '#111111' }]}>
                <Text style={[s.pinText, c.dark && { color: '#111111' }]}>{i + 1}</Text>
              </View>
            </View>
          </Marker>
        ))}
      </MapView>
      {href && (
        <Pressable onPress={() => openUrl(href)} accessibilityRole="link" style={[s.routeBtn, { backgroundColor: c.ink }]}>
          <Ionicons name="navigate" size={14} color={c.onInk} />
          <Text style={[s.routeBtnText, { color: c.onInk }]}>Route in Google Maps</Text>
        </Pressable>
      )}
    </View>
  );
}

const StopCard = memo(function StopCard({
  stop, index, place, ticket, monument, dayIso, weekday, dateLabel, c, onOpenPlace, onEdit,
}: {
  stop: GuideStop; index: number; place: string; ticket: Ticket | null; monument: Monument | null; dayIso: string | null; weekday: number | null; dateLabel: string | null; c: PlanColors; onOpenPlace: (name: string) => void; onEdit?: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  // A saved photo link can be dead: then look the stop up afresh, and show
  // its number if there's still nothing — never an empty grey box.
  const [img, setImg] = useState<string | null>(stop.image || null);
  const retried = useRef(false);
  useEffect(() => {
    setImg(stop.image || null);
    retried.current = false;
  }, [stop.image]);
  const onImgError = () => {
    if (retried.current) return setImg(null);
    retried.current = true;
    setImg(null);
    fetchPlaceImages([stop.name], place).then((m) => {
      const url = m[stop.name];
      if (url && url !== stop.image) setImg(url);
    });
  };
  const hours = (hoursCheck as (p: any, w?: number | null) => { tone: string; text: string } | null)(stop, weekday);
  const leg = legText(stop.travelFromPrev?.durationMinutes);
  const tips = (stop.tips || []).filter((t) => !/^why/i.test(t.label));
  const price = ticket ? ticketPrice(ticket) : null;
  return (
    <View style={s.stopWrap}>
      {leg && index > 0 && (
        <View style={s.legRow}>
          <View style={[s.legLine, { backgroundColor: c.line }]} />
          <Ionicons name="car-outline" size={13} color={c.muted} />
          <Text style={[s.legText, { color: c.muted }]}>
            {leg}
            {stop.travelFromPrev?.distance ? ` · ${stop.travelFromPrev.distance}` : ''}
          </Text>
        </View>
      )}
      <View style={[s.stop, { borderColor: c.line, backgroundColor: c.card }]}>
        {img ? (
          // A wide photo of the place across the top of the card, its number on it
          <Pressable onPress={() => onOpenPlace(stop.name)} accessibilityRole="button" accessibilityLabel={`Photo of ${stop.name}`} style={[s.stopPhotoWrap, { backgroundColor: c.soft }]}>
            <Image source={{ uri: sizedImageUrl(img, 600) }} onError={onImgError} style={s.stopPhoto} contentFit="cover" transition={200} cachePolicy="memory-disk" />
            <View style={s.stopPhotoNum}>
              <Text style={s.stopPhotoNumText}>{index + 1}</Text>
            </View>
          </Pressable>
        ) : null}
        <Pressable onPress={() => onOpenPlace(stop.name)} accessibilityRole="button" accessibilityLabel={`About ${stop.name}`} style={s.stopTop}>
          {img ? null : (
            <View style={[s.stopNum, { backgroundColor: c.ink }]}>
              <Text style={[s.stopNumText, { color: c.onInk }]}>{index + 1}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            {!!stop.time && <Text style={[s.stopTime, { color: c.muted }]}>{stop.time}{stop.duration ? ` · ${stop.duration}` : ''}</Text>}
            <Text style={[s.stopName, { color: c.ink }]}>{stop.name}</Text>
            {!!stop.description && (
              <Text style={[s.stopDesc, { color: c.muted }]} numberOfLines={open ? undefined : 2}>
                {stop.description}
              </Text>
            )}
          </View>
        </Pressable>

        {!!stop.whyIncluded && (
          <Text style={[s.why, { color: c.ink }]} numberOfLines={open ? undefined : 2}>
            <Text style={{ fontFamily: fonts.bold }}>Why: </Text>
            {stop.whyIncluded}
          </Text>
        )}

        {(hours || stop.entryFee) && (
          <View style={s.factRow}>
            {hours && (
              <View style={[s.fact, { borderColor: hours.tone === 'stop' ? c.bad : hours.tone === 'warn' ? c.warn : c.line }]}>
                <Ionicons name="time-outline" size={12} color={hours.tone === 'stop' ? c.bad : hours.tone === 'warn' ? c.warn : c.muted} />
                <Text style={[s.factText, { color: hours.tone === 'stop' ? c.bad : hours.tone === 'warn' ? c.warn : c.muted }]}>{hours.text}</Text>
              </View>
            )}
            {!!stop.entryFee && (
              <View style={[s.fact, { borderColor: c.line }]}>
                <Ionicons name="pricetag-outline" size={12} color={c.muted} />
                <Text style={[s.factText, { color: c.muted }]} numberOfLines={1}>{stop.entryFee}</Text>
              </View>
            )}
          </View>
        )}

        {open && tips.length > 0 && (
          <View style={{ gap: 6, marginTop: 10 }}>
            {tips.map((t, i) => (
              <Text key={i} style={[s.tip, { color: c.ink }]}>
                <Text style={{ fontFamily: fonts.bold }}>{t.label}: </Text>
                {t.text}
              </Text>
            ))}
          </View>
        )}

        <View style={s.actions}>
          <Pressable onPress={() => openUrl(directionsHref(stop, place))} accessibilityRole="link" accessibilityLabel={`Directions to ${stop.name}`} style={[s.action, { borderColor: c.line }]}>
            <Ionicons name="navigate-outline" size={15} color={c.ink} />
            <Text style={[s.actionText, { color: c.ink }]}>Directions</Text>
          </Pressable>
          {monument && (
            <Pressable
              onPress={() => router.push(monumentBooking(monument, dayIso) as any)}
              accessibilityRole="button"
              accessibilityLabel={`Book entry tickets for ${monument.name}${dateLabel ? ` on ${dateLabel}` : ''}`}
              style={[s.action, { backgroundColor: c.ink, borderColor: c.ink }]}
            >
              <Ionicons name="ticket-outline" size={15} color={c.onInk} />
              <Text style={[s.actionText, { color: c.onInk }]}>{monumentFrom(monument) ? `Book entry · ${monumentFrom(monument)}` : 'Book entry'}</Text>
            </Pressable>
          )}
          {ticket && (
            <Pressable onPress={() => openUrl(ticket.url)} accessibilityRole="link" accessibilityLabel={`${monument ? 'Tours' : 'Tickets'} for ${stop.name}${price ? ` from ${price}` : ''}${dateLabel ? `, for ${dateLabel}` : ''}`} style={[s.action, monument ? { borderColor: c.line } : { backgroundColor: c.ink, borderColor: c.ink }]}>
              <Ionicons name={monument ? 'map-outline' : 'ticket-outline'} size={15} color={monument ? c.ink : c.onInk} />
              <Text style={[s.actionText, { color: monument ? c.ink : c.onInk }]}>{monument ? `Tours${price ? ` · ${price}` : ''}` : price ? `Tickets · ${price}` : 'Tickets'}</Text>
            </Pressable>
          )}
          {(tips.length > 0 || (stop.description || '').length > 90 || (stop.whyIncluded || '').length > 90) && (
            <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={[s.action, { borderColor: c.line }]}>
              <Text style={[s.actionText, { color: c.ink }]}>{open ? 'Less' : tips.length ? `${tips.length} tip${tips.length > 1 ? 's' : ''}` : 'More'}</Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={c.ink} />
            </Pressable>
          )}
          {onEdit && (
            <Pressable onPress={() => onEdit(stop.name)} accessibilityRole="button" accessibilityLabel={`Change ${stop.name}: swap, move or remove`} hitSlop={4} style={[s.action, s.more, { borderColor: c.line }]}>
              <Ionicons name="ellipsis-horizontal" size={17} color={c.ink} />
            </Pressable>
          )}
        </View>
        {monument && !!dateLabel && (
          <Text style={[s.ticketFor, { color: c.muted }]}>
            Entry for <Text style={{ fontFamily: fonts.bold, color: c.ink }}>{dateLabel}</Text>, booked here in PrayanaAI.
          </Text>
        )}
        {!monument && ticket && !!dateLabel && (
          <Text style={[s.ticketFor, { color: c.muted }]}>
            Your day here is <Text style={{ fontFamily: fonts.bold, color: c.ink }}>{dateLabel}</Text>. Pick it on {partnerName(ticket)}.
          </Text>
        )}
      </View>
    </View>
  );
});

/** A part of the day's intro: two lines, the rest on tap. */
function SlotIntro({ text, c }: { text: string; c: PlanColors }) {
  const [open, setOpen] = useState(false);
  return (
    <Text onPress={() => setOpen((o) => !o)} style={[s.slotDesc, { color: c.muted }]} numberOfLines={open ? undefined : 2}>
      {text}
    </Text>
  );
}

export function DaySection({
  day, place, weekday, dateLabel, dayIso = null, weather, isToday, c, onOpenPlace, onEditStop,
}: {
  day: GuideDay; place: string; weekday: number | null; dateLabel: string | null; dayIso?: string | null; weather?: DayWeather | null; isToday?: boolean; c: PlanColors; onOpenPlace: (name: string) => void;
  /** Swap, move or remove a stop (saved plans, signed in). */
  onEditStop?: (dayNumber: number, name: string) => void;
}) {
  const [tickets, setTickets] = useState<Record<string, Ticket[]>>({});
  const names = useMemo(() => stopNames(day), [day]);
  const editStop = useMemo(() => (onEditStop ? (name: string) => onEditStop(day.dayNumber, name) : undefined), [onEditStop, day.dayNumber]);
  useEffect(() => {
    let alive = true;
    if (names.length) fetchDayTickets(place, names).then((t) => alive && setTickets(t || {}));
    return () => {
      alive = false;
    };
  }, [place, names]);
  const ticketFor = (name: string) => tickets[name]?.[0] || null;
  // Monuments we sell entry for, by stop name (checked against the stop's pin)
  const ours = useMemo(() => {
    const out: Record<string, Monument> = {};
    for (const p of day.slots.flatMap((x) => x.places)) {
      if (out[p.name] || p.kind === 'transit') continue;
      const m = monumentForStop(p.name, p.coordinates, place);
      if (m) out[p.name] = m;
    }
    return out;
  }, [day, place]);
  const oursList = Object.entries(ours).filter(([, m], i, all) => all.findIndex(([, x]) => x.name === m.name) === i);
  const booked = names.map((n) => ({ name: n, t: ticketFor(n) })).filter((x) => x.t && !ours[x.name]) as { name: string; t: Ticket }[];
  let n = 0;

  return (
    <View style={s.day}>
      <View style={s.dayHead}>
        <View style={[s.dayBadge, { backgroundColor: c.ink }]}>
          <Text style={[s.dayBadgeText, { color: c.onInk }]}>DAY {day.dayNumber}</Text>
        </View>
        {!!dateLabel && <Text style={[s.dayDate, { color: isToday ? c.ink : c.muted }]}>{isToday ? `Today · ${dateLabel}` : dateLabel}</Text>}
        {weather && (
          <View style={[s.wx, { borderColor: c.line }]} accessibilityLabel={`${weather.label}, high ${weather.hi} degrees, low ${weather.lo}${weather.rain != null ? `, ${weather.rain} percent chance of rain` : ''}`}>
            <Ionicons name={`${weather.icon}-outline` as any} size={14} color={c.ink} />
            <Text style={[s.wxText, { color: c.ink }]}>{weather.hi}° / {weather.lo}°</Text>
            {weather.rain != null && weather.rain >= 40 && <Text style={[s.wxText, { color: c.muted }]}>· {weather.rain}% rain</Text>}
          </View>
        )}
      </View>
      <Text style={[s.dayTitle, { color: c.ink }]}>{day.title}</Text>
      {!!day.subtitle && <Text style={[s.daySub, { color: c.muted }]}>{day.subtitle}</Text>}

      <DayMap day={day} c={c} />

      {day.slots.map((slot, si) => (
        <View key={`${slot.key}-${si}`} style={s.slot}>
          <View style={s.slotHead}>
            <Text style={[s.slotLabel, { color: c.ink }]}>{slot.label}</Text>
            {!!slot.time && <Text style={[s.slotTime, { color: c.muted }]}>{slot.time}</Text>}
          </View>
          {!!slot.description && <SlotIntro text={slot.description} c={c} />}
          {slot.places.map((p) => {
            const i = n++;
            return <StopCard key={`${p.name}-${i}`} stop={p} index={i} place={place} ticket={ticketFor(p.name)} monument={ours[p.name] || null} dayIso={dayIso} weekday={weekday} dateLabel={dateLabel} c={c} onOpenPlace={onOpenPlace} onEdit={editStop} />;
          })}
          {slot.foods.length > 0 && (
            <View style={[s.foodBox, { backgroundColor: c.soft }]}>
              {slot.foods.map((f, fi) => (
                <View key={fi} style={s.foodRow}>
                  <Ionicons name="restaurant-outline" size={15} color={c.ink} />
                  <Text style={[s.foodText, { color: c.ink }]}>
                    <Text style={{ fontFamily: fonts.bold }}>{f.name}</Text>
                    {f.restaurant ? <Text style={{ color: c.muted }}> at {f.restaurant}</Text> : null}
                    {f.description ? <Text style={{ color: c.muted }}>{`\n${f.description}`}</Text> : null}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {slot.tips.map((t, ti) => (
            <Text key={ti} style={[s.slotTip, { color: c.muted, borderColor: c.line }]}>
              <Text style={{ fontFamily: fonts.bold, color: c.ink }}>{t.label}: </Text>
              {t.text}
            </Text>
          ))}
        </View>
      ))}

      {oursList.length + booked.length > 1 && (
        <View style={[s.bookBox, { borderColor: c.ink }]}>
          <Text style={[s.bookTitle, { color: c.ink }]}>{dateLabel ? `Tickets for ${dateLabel}` : 'Book today’s tickets'}</Text>
          {oursList.map(([name, m]) => (
            <Pressable key={`m-${m.name}`} onPress={() => router.push(monumentBooking(m, dayIso) as any)} accessibilityRole="button" accessibilityLabel={`Book entry for ${m.name}`} style={[s.bookRow, { borderColor: c.line }]}>
              <Text style={[s.bookName, { color: c.ink }]} numberOfLines={1}>{m.name || name}</Text>
              <Text style={[s.bookPrice, { color: c.ink }]}>{monumentFrom(m) || 'See price'}</Text>
              <Ionicons name="chevron-forward" size={15} color={c.muted} />
            </Pressable>
          ))}
          {booked.map(({ name, t }) => (
            <Pressable key={name} onPress={() => openUrl(t.url)} accessibilityRole="link" style={[s.bookRow, { borderColor: c.line }]}>
              <Text style={[s.bookName, { color: c.ink }]} numberOfLines={1}>{name}</Text>
              <Text style={[s.bookPrice, { color: c.ink }]}>{ticketPrice(t) || 'See price'}</Text>
              <Ionicons name="open-outline" size={14} color={c.muted} />
            </Pressable>
          ))}
          {oursList.length > 0 && <Text style={[s.bookNote, { color: c.faint }]}>Monument entry is booked here in PrayanaAI{dateLabel ? ` for ${dateLabel}` : ''}; the live price is on the next page.</Text>}
          {booked.length > 0 && <Text style={[s.bookNote, { color: c.faint }]}>{dateLabel ? `Pick ${dateLabel} on the partner’s page. ` : ''}Partner tickets (Headout, Viator). Price shown by the partner; you pay on their site.</Text>}
        </View>
      )}

      {day.experiences.length > 0 && (
        <View style={s.extra}>
          <Text style={[s.extraTitle, { color: c.ink }]}>Local experiences</Text>
          {day.experiences.map((p, i) => (
            <Text key={i} style={[s.extraItem, { color: c.muted }]}>
              <Text style={{ fontFamily: fonts.bold, color: c.ink }}>{p.name}</Text>
              {p.description ? ` — ${p.description}` : ''}
            </Text>
          ))}
        </View>
      )}
      {day.thingsToTry.length > 0 && (
        <View style={s.extra}>
          <Text style={[s.extraTitle, { color: c.ink }]}>Things to try</Text>
          <View style={s.tryWrap}>
            {day.thingsToTry.map((t, i) => (
              <View key={i} style={[s.tryChip, { borderColor: c.line }]}>
                <Text style={[s.tryText, { color: c.ink }]}>{t}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      {!!day.nearby && (
        <View style={[s.nearby, { backgroundColor: c.soft }]}>
          <Ionicons name="compass-outline" size={16} color={c.ink} />
          <Text style={[s.nearbyText, { color: c.ink }]}>
            <Text style={{ fontFamily: fonts.bold }}>Side trip: </Text>
            {day.nearby}
          </Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  day: { paddingTop: 26 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  wx: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, height: 28, marginLeft: 'auto' },
  wxText: { fontFamily: fonts.semibold, fontSize: 13 },
  dayBadge: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4 },
  dayBadgeText: { fontFamily: fonts.extrabold, fontSize: 11.5, letterSpacing: 0.8 },
  dayDate: { fontFamily: fonts.semibold, fontSize: 13.5 },
  dayTitle: { fontFamily: fonts.extrabold, fontSize: 20, lineHeight: 26, marginTop: 8, letterSpacing: -0.2 },
  daySub: { fontFamily: fonts.medium, fontSize: 14, marginTop: 2 },
  mapWrap: { marginTop: 10, borderRadius: 14, overflow: 'hidden', borderWidth: 1 },
  map: { height: MAP_HEIGHT, width: '100%' },
  pinBox: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  pin: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#111111', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  pinText: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 11 },
  routeBtn: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 12, height: 34 },
  routeBtnText: { fontFamily: fonts.bold, fontSize: 13 },
  slot: { marginTop: 16 },
  slotHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 },
  slotLabel: { fontFamily: fonts.bold, fontSize: 17 },
  slotTime: { fontFamily: fonts.medium, fontSize: 13 },
  slotDesc: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 21, marginBottom: 8 },
  stopWrap: { marginTop: 6 },
  legRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 18, marginBottom: 8 },
  legLine: { position: 'absolute', left: 24, top: -8, bottom: -8, width: 2 },
  legText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  stop: { borderWidth: 1, borderRadius: 16, padding: 12 },
  stopTop: { flexDirection: 'row', gap: 12 },
  stopPhotoWrap: { height: 150, borderRadius: 12, overflow: 'hidden', marginBottom: 12 },
  stopPhoto: { width: '100%', height: '100%' },
  stopPhotoNum: { position: 'absolute', left: 10, top: 10, minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 8, backgroundColor: '#111111', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  stopPhotoNumText: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 12 },
  stopNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stopNumText: { fontFamily: fonts.bold, fontSize: 13.5 },
  stopTime: { fontFamily: fonts.semibold, fontSize: 12.5, marginBottom: 2 },
  stopName: { fontFamily: fonts.bold, fontSize: 16.5, lineHeight: 22 },
  stopDesc: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, marginTop: 3 },
  why: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, marginTop: 10 },
  factRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, height: 28, maxWidth: '100%' },
  factText: { fontFamily: fonts.semibold, fontSize: 12.5, flexShrink: 1 },
  tip: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  more: { paddingHorizontal: 0, width: 38, justifyContent: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, height: 38 },
  actionText: { fontFamily: fonts.bold, fontSize: 13.5 },
  foodBox: { borderRadius: 14, padding: 12, gap: 8, marginTop: 10 },
  foodRow: { flexDirection: 'row', gap: 8 },
  foodText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  slotTip: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, marginTop: 10, borderLeftWidth: 2, paddingLeft: 10 },
  bookBox: { borderWidth: 1.5, borderRadius: 18, padding: 14, marginTop: 20, gap: 2 },
  bookTitle: { fontFamily: fonts.bold, fontSize: 16.5, marginBottom: 6 },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: 1 },
  bookName: { flex: 1, fontFamily: fonts.semibold, fontSize: 14 },
  bookPrice: { fontFamily: fonts.bold, fontSize: 14 },
  ticketFor: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17, marginTop: 8 },
  bookNote: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, marginTop: 6 },
  extra: { marginTop: 20, gap: 6 },
  extraTitle: { fontFamily: fonts.bold, fontSize: 16.5 },
  extraItem: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  tryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tryChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  tryText: { fontFamily: fonts.semibold, fontSize: 13.5 },
  nearby: { flexDirection: 'row', gap: 8, borderRadius: 14, padding: 12, marginTop: 16 },
  nearbyText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
});

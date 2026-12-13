// One day of the 1-min plan: its route map, each stop with why it's there,
// the time to get there, an opening-hours check, Directions and partner
// tickets; then food, things to try and a nearby side trip. The website's
// GuideDaySection, in black and white.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, Linking, Platform } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import type { GuideDay, GuideStop } from '../../lib/tripPlan/guide';
import { routeHref, directionsHref, legText, stopNames } from '../../lib/tripPlan/guide';
import { hoursCheck } from '../../lib/tripPlan/openingHours';
import { fetchDayTickets, type Ticket } from '../../lib/tripPlan/api';
import type { PlanColors } from './colors';

const SYMBOL: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', THB: '฿', SGD: 'S$', JPY: '¥' };
export const ticketPrice = (t: Ticket) => {
  const sym = SYMBOL[t.currency] ?? `${t.currency} `;
  const n = Math.round(Number(t.price) || 0);
  return n > 0 ? `${sym}${n.toLocaleString(t.currency === 'INR' ? 'en-IN' : 'en-US')}` : null;
};
const openUrl = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url));

function DayMap({ day, c }: { day: GuideDay; c: PlanColors }) {
  const pts = day.route;
  const region = useMemo(() => {
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max(0.02, (maxLat - minLat) * 1.5),
      longitudeDelta: Math.max(0.02, (maxLng - minLng) * 1.5),
    };
  }, [pts]);
  const mapRef = useRef<MapView>(null);
  // Fit every stop in view once the map has a size (initialRegion alone
  // zooms by height and can leave the ends of a long drive off the edges).
  const fit = () =>
    mapRef.current?.fitToCoordinates(
      pts.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      { edgePadding: { top: 36, right: 36, bottom: 60, left: 36 }, animated: false },
    );
  if (!pts.length) return null;
  const href = routeHref(pts);
  return (
    <View style={[s.mapWrap, { borderColor: c.line }]}>
      <MapView
        ref={mapRef}
        onMapReady={pts.length > 1 ? fit : undefined}
        style={s.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={region}
        liteMode={Platform.OS === 'android'}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        toolbarEnabled={false}
        accessibilityLabel={`Map of day ${day.dayNumber}: ${pts.map((p) => p.name).join(', ')}`}
      >
        {pts.length > 1 && <Polyline coordinates={pts.map((p) => ({ latitude: p.lat, longitude: p.lng }))} strokeColor="#111111" strokeWidth={3} />}
        {pts.map((p, i) => (
          <Marker key={`${p.name}-${i}`} coordinate={{ latitude: p.lat, longitude: p.lng }} title={`${i + 1}. ${p.name}`}>
            <View style={s.pin}>
              <Text style={s.pinText}>{i + 1}</Text>
            </View>
          </Marker>
        ))}
      </MapView>
      {href && (
        <Pressable onPress={() => openUrl(href)} accessibilityRole="link" style={[s.routeBtn, { backgroundColor: c.ink }]}>
          <Ionicons name="navigate" size={14} color={c.onInk} />
          <Text style={[s.routeBtnText, { color: c.onInk }]}>Today’s route in Google Maps</Text>
        </Pressable>
      )}
    </View>
  );
}

const StopCard = memo(function StopCard({
  stop, index, place, ticket, weekday, c, onOpenPlace,
}: {
  stop: GuideStop; index: number; place: string; ticket: Ticket | null; weekday: number | null; c: PlanColors; onOpenPlace: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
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
        <Pressable onPress={() => onOpenPlace(stop.name)} accessibilityRole="button" accessibilityLabel={`About ${stop.name}`} style={s.stopTop}>
          {stop.image ? (
            <Image source={{ uri: stop.image }} style={[s.stopImg, { backgroundColor: c.soft }]} />
          ) : (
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
          <Text style={[s.why, { color: c.ink }]}>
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
            <Ionicons name="navigate-outline" size={14} color={c.ink} />
            <Text style={[s.actionText, { color: c.ink }]}>Directions</Text>
          </Pressable>
          {ticket && (
            <Pressable onPress={() => openUrl(ticket.url)} accessibilityRole="link" accessibilityLabel={`Tickets for ${stop.name}${price ? ` from ${price}` : ''}`} style={[s.action, { backgroundColor: c.ink, borderColor: c.ink }]}>
              <Ionicons name="ticket-outline" size={14} color={c.onInk} />
              <Text style={[s.actionText, { color: c.onInk }]}>{price ? `Tickets · ${price}` : 'Tickets'}</Text>
            </Pressable>
          )}
          {(tips.length > 0 || (stop.description || '').length > 90) && (
            <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={[s.action, { borderColor: c.line }]}>
              <Text style={[s.actionText, { color: c.ink }]}>{open ? 'Less' : tips.length ? `${tips.length} tip${tips.length > 1 ? 's' : ''}` : 'More'}</Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={c.ink} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
});

export function DaySection({
  day, place, weekday, dateLabel, c, onOpenPlace,
}: {
  day: GuideDay; place: string; weekday: number | null; dateLabel: string | null; c: PlanColors; onOpenPlace: (name: string) => void;
}) {
  const [tickets, setTickets] = useState<Record<string, Ticket[]>>({});
  const names = useMemo(() => stopNames(day), [day]);
  useEffect(() => {
    let alive = true;
    if (names.length) fetchDayTickets(place, names).then((t) => alive && setTickets(t || {}));
    return () => {
      alive = false;
    };
  }, [place, names]);
  const ticketFor = (name: string) => tickets[name]?.[0] || null;
  const booked = names.map((n) => ({ name: n, t: ticketFor(n) })).filter((x) => x.t) as { name: string; t: Ticket }[];
  let n = 0;

  return (
    <View style={s.day}>
      <View style={s.dayHead}>
        <View style={[s.dayBadge, { backgroundColor: c.ink }]}>
          <Text style={[s.dayBadgeText, { color: c.onInk }]}>DAY {day.dayNumber}</Text>
        </View>
        {!!dateLabel && <Text style={[s.dayDate, { color: c.muted }]}>{dateLabel}</Text>}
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
          {!!slot.description && <Text style={[s.slotDesc, { color: c.muted }]}>{slot.description}</Text>}
          {slot.places.map((p) => {
            const i = n++;
            return <StopCard key={`${p.name}-${i}`} stop={p} index={i} place={place} ticket={ticketFor(p.name)} weekday={weekday} c={c} onOpenPlace={onOpenPlace} />;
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

      {booked.length > 1 && (
        <View style={[s.bookBox, { borderColor: c.ink }]}>
          <Text style={[s.bookTitle, { color: c.ink }]}>Book today’s tickets</Text>
          {booked.map(({ name, t }) => (
            <Pressable key={name} onPress={() => openUrl(t.url)} accessibilityRole="link" style={[s.bookRow, { borderColor: c.line }]}>
              <Text style={[s.bookName, { color: c.ink }]} numberOfLines={1}>{name}</Text>
              <Text style={[s.bookPrice, { color: c.ink }]}>{ticketPrice(t) || 'See price'}</Text>
              <Ionicons name="open-outline" size={14} color={c.muted} />
            </Pressable>
          ))}
          <Text style={[s.bookNote, { color: c.faint }]}>Partner tickets (Headout, Viator). Price shown by the partner; you pay on their site.</Text>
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
  day: { paddingTop: 28 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayBadge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  dayBadgeText: { fontFamily: fonts.extrabold, fontSize: 11, letterSpacing: 1 },
  dayDate: { fontFamily: fonts.semibold, fontSize: 12.5 },
  dayTitle: { fontFamily: fonts.extrabold, fontSize: 22, lineHeight: 28, marginTop: 10, letterSpacing: -0.3 },
  daySub: { fontFamily: fonts.medium, fontSize: 14, marginTop: 4 },
  mapWrap: { marginTop: 14, borderRadius: 18, overflow: 'hidden', borderWidth: 1 },
  map: { height: 190, width: '100%' },
  pin: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#111111', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  pinText: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 11 },
  routeBtn: { position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, height: 34 },
  routeBtnText: { fontFamily: fonts.bold, fontSize: 12.5 },
  slot: { marginTop: 20 },
  slotHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 },
  slotLabel: { fontFamily: fonts.bold, fontSize: 16 },
  slotTime: { fontFamily: fonts.medium, fontSize: 12.5 },
  slotDesc: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, marginBottom: 8 },
  stopWrap: { marginTop: 8 },
  legRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 18, marginBottom: 8 },
  legLine: { position: 'absolute', left: 24, top: -8, bottom: -8, width: 2 },
  legText: { fontFamily: fonts.semibold, fontSize: 12 },
  stop: { borderWidth: 1, borderRadius: 18, padding: 12 },
  stopTop: { flexDirection: 'row', gap: 12 },
  stopImg: { width: 64, height: 64, borderRadius: 12 },
  stopNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stopNumText: { fontFamily: fonts.bold, fontSize: 13 },
  stopTime: { fontFamily: fonts.semibold, fontSize: 12, marginBottom: 2 },
  stopName: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 21 },
  stopDesc: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, marginTop: 3 },
  why: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, marginTop: 10 },
  factRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, height: 26, maxWidth: '100%' },
  factText: { fontFamily: fonts.semibold, fontSize: 11.5, flexShrink: 1 },
  tip: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, height: 36 },
  actionText: { fontFamily: fonts.bold, fontSize: 12.5 },
  foodBox: { borderRadius: 14, padding: 12, gap: 8, marginTop: 10 },
  foodRow: { flexDirection: 'row', gap: 8 },
  foodText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  slotTip: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, marginTop: 10, borderLeftWidth: 2, paddingLeft: 10 },
  bookBox: { borderWidth: 1.5, borderRadius: 18, padding: 14, marginTop: 20, gap: 2 },
  bookTitle: { fontFamily: fonts.bold, fontSize: 15, marginBottom: 6 },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: 1 },
  bookName: { flex: 1, fontFamily: fonts.semibold, fontSize: 13.5 },
  bookPrice: { fontFamily: fonts.bold, fontSize: 13.5 },
  bookNote: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15, marginTop: 6 },
  extra: { marginTop: 20, gap: 6 },
  extraTitle: { fontFamily: fonts.bold, fontSize: 15 },
  extraItem: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  tryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tryChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  tryText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  nearby: { flexDirection: 'row', gap: 8, borderRadius: 14, padding: 12, marginTop: 16 },
  nearbyText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
});

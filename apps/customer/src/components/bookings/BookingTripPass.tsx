// The trip pass for an upcoming booking: a boarding-pass card at the top of
// the booking with everything needed on the day: when and where to board (the
// pickup the customer chose at checkout), a countdown, a packing checklist that
// remembers ticks, and one-tap help (the operator and Prayana). Opening it also
// schedules the trip's reminders (see lib/tripReminders).
// (Not to be confused with components/trips/TripPass, which is a saved AI plan.)
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts } from '@prayana/shared-ui';
import { activityMarketplaceAPI } from '@prayana/shared-services';
import { TicketTear } from '../ui/TicketTear';
import { posterName, isTrekking } from '../../lib/trekPoster';
import { tripDay, pickupAt, clock12, scheduleTripReminders } from '../../lib/tripReminders';

const SUPPORT_PHONE = '+919449753920';
const DAY3 = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** True for a booking whose trip is today or later and still on. */
export function isUpcomingTrip(booking: any): boolean {
  const day = tripDay(booking?.bookingDate);
  if (!day) return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return day >= today && ['confirmed', 'pending_capture', 'pending'].includes(booking?.status);
}

function countdown(pickup: Date | null, day: Date): string {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (days <= 0) {
    if (pickup && pickup.getTime() > Date.now()) {
      const h = Math.max(1, Math.round((pickup.getTime() - Date.now()) / 3600000));
      return h <= 6 ? `Leaves in ${h} hour${h === 1 ? '' : 's'}` : 'Leaves tonight';
    }
    return 'Today';
  }
  if (days === 1) return 'Leaves tomorrow';
  return `Leaves in ${days} days`;
}

export function BookingTripPass({ booking, pageColor }: { booking: any; pageColor: string }) {
  const activityId: string | undefined = booking?.activity?._id;
  const [details, setDetails] = useState<any>(null);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [remindersOn, setRemindersOn] = useState(false);
  const packKey = `trippack:${booking?._id}`;

  // The listing's operator contact and packing list (the booking carries a summary only).
  useEffect(() => {
    if (!activityId) return;
    let alive = true;
    activityMarketplaceAPI.getActivityById(activityId)
      .then((r: any) => alive && r?.success && setDetails(r.data))
      .catch(() => {});
    return () => { alive = false; };
  }, [activityId]);

  useEffect(() => {
    AsyncStorage.getItem(packKey).then((v) => v && setTicked(JSON.parse(v))).catch(() => {});
  }, [packKey]);

  const bp = booking?.selectedBoardingPoint || {};
  const title: string = booking?.activity?.title || details?.title || 'Your trip';
  const trek = isTrekking({ title, category: details?.category });
  const name = posterName(title, trek).name || title;
  const day = tripDay(booking?.bookingDate);
  const pickup = pickupAt({ date: booking?.bookingDate, pickupTime: bp.pickupTime });
  const carry: string[] = useMemo(() => (Array.isArray(details?.thingsToCarry) ? details.thingsToCarry : []), [details]);
  const durationDays = details?.duration?.unit === 'days' ? Number(details.duration.value) || 1 : 1;
  const operatorPhone: string | null = details?.business?.contact?.phone || null;
  const travellers = (booking?.participants?.adults || 0) + (booking?.participants?.children || 0);

  // Reminders, once the packing list is known (or at once when there is no listing to read).
  useEffect(() => {
    if (!booking?._id || !booking?.bookingDate) return;
    if (activityId && !details) return;
    scheduleTripReminders({
      bookingId: String(booking._id),
      title,
      date: booking.bookingDate,
      pickupTime: bp.pickupTime,
      pickupPlace: bp.name,
      durationDays,
      carry,
    }).then(setRemindersOn).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?._id, booking?.bookingDate, details]);

  if (!day) return null;

  const toggle = (item: string) => {
    const next = { ...ticked, [item]: !ticked[item] };
    setTicked(next);
    AsyncStorage.setItem(packKey, JSON.stringify(next)).catch(() => {});
  };
  const openMaps = () => {
    const url = bp.mapsUrl || (bp.address ? `https://maps.google.com/?q=${encodeURIComponent(bp.address)}` : null);
    if (url) Linking.openURL(url).catch(() => {});
  };
  const call = (n: string) => Linking.openURL(`tel:${n.replace(/\s+/g, '')}`).catch(() => {});
  const ink = '#F9FAFB';
  const muted = 'rgba(249,250,251,0.62)';
  const done = carry.filter((c) => ticked[c]).length;

  return (
    <View style={s.card}>
      {/* Name, countdown and the three facts */}
      <View style={s.head}>
        <View style={s.headRow}>
          <Text style={s.label}>TRIP PASS</Text>
          <View style={s.countdown}>
            <Ionicons name="time-outline" size={12} color="#fff" />
            <Text style={s.countdownText}>{countdown(pickup, day)}</Text>
          </View>
        </View>
        <Text style={s.name} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>{name.toUpperCase()}</Text>
        <View style={s.facts}>
          <View style={s.fact}><Text style={s.factLabel}>DATE</Text><Text style={s.factValue}>{DAY3[day.getDay()]} {day.getDate()} {MON3[day.getMonth()]}</Text></View>
          <View style={s.fact}><Text style={s.factLabel}>PICKUP</Text><Text style={s.factValue}>{clock12(bp.pickupTime) || '—'}</Text></View>
          <View style={s.fact}><Text style={s.factLabel}>TRAVELLERS</Text><Text style={s.factValue}>{travellers || 1}</Text></View>
        </View>
      </View>

      <TicketTear pageColor={pageColor} lineColor="rgba(255,255,255,0.2)" />

      <View style={s.body}>
        {/* Where to board */}
        {bp.name ? (
          <View style={s.board}>
            <Ionicons name="bus-outline" size={20} color="#FB923C" />
            <View style={{ flex: 1 }}>
              <Text style={[s.boardName, { color: ink }]}>{bp.name}</Text>
              {bp.address ? <Text style={[s.boardAddr, { color: muted }]} numberOfLines={2}>{bp.address}</Text> : null}
            </View>
            {(bp.mapsUrl || bp.address) ? (
              <Pressable onPress={openMaps} style={s.mapBtn} accessibilityRole="button" accessibilityLabel="Open boarding point in maps">
                <Ionicons name="navigate" size={16} color="#111827" />
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Text style={[s.boardAddr, { color: muted }]}>Pickup details appear here once the operator shares them.</Text>
        )}

        {/* Packing checklist, remembered on the phone */}
        {carry.length > 0 && (
          <View style={s.pack}>
            <Text style={[s.sub, { color: ink }]}>Packing list <Text style={{ color: muted }}>· {done}/{carry.length}</Text></Text>
            {carry.map((c) => (
              <Pressable key={c} onPress={() => toggle(c)} style={s.packRow} accessibilityRole="checkbox" accessibilityState={{ checked: !!ticked[c] }}>
                <Ionicons name={ticked[c] ? 'checkbox' : 'square-outline'} size={20} color={ticked[c] ? '#2EC4B6' : muted} />
                <Text style={[s.packText, { color: ticked[c] ? muted : ink }, ticked[c] && { textDecorationLine: 'line-through' }]}>{c}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Help, one tap */}
        <View style={s.help}>
          {operatorPhone ? (
            <Pressable onPress={() => call(operatorPhone)} style={s.helpBtn} accessibilityRole="button">
              <Ionicons name="call" size={16} color="#fff" /><Text style={s.helpText}>Call operator</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => call(SUPPORT_PHONE)} style={[s.helpBtn, s.helpGhost]} accessibilityRole="button">
            <Ionicons name="headset" size={16} color="#fff" /><Text style={s.helpText}>Prayana help</Text>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL(`https://wa.me/${SUPPORT_PHONE.replace('+', '')}?text=${encodeURIComponent(`Hi Prayana AI, I need help with my trip ${booking?.bookingReference || ''}`.trim())}`).catch(() => {})}
            style={[s.helpBtn, s.helpGhost, { paddingHorizontal: 12 }]}
            accessibilityRole="button"
            accessibilityLabel="WhatsApp Prayana"
          >
            <Ionicons name="logo-whatsapp" size={17} color="#fff" />
          </Pressable>
        </View>

        {remindersOn ? (
          <View style={s.noteRow}>
            <Ionicons name="notifications-outline" size={12} color={muted} />
            <Text style={[s.note, { color: muted }]}>We'll remind you the evening before and 2 hours before pickup.</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 14, borderRadius: 24, overflow: 'hidden', backgroundColor: '#111827' },
  head: { padding: 18, paddingBottom: 12, gap: 8 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: '#FB923C', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F97316', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  countdownText: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
  name: { color: '#FFE135', fontFamily: fonts.display, fontSize: 34, lineHeight: 37, letterSpacing: 0.4 },
  facts: { flexDirection: 'row', gap: 10, marginTop: 4 },
  fact: { flex: 1, gap: 2 },
  factLabel: { color: 'rgba(249,250,251,0.55)', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  factValue: { color: '#F9FAFB', fontSize: 15, fontWeight: '800' },
  body: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18, gap: 16 },
  board: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  boardName: { fontSize: 15, fontWeight: '700' },
  boardAddr: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  mapBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  pack: { gap: 6 },
  sub: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
  packRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 },
  packText: { flex: 1, fontSize: 14 },
  help: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  helpBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#F97316' },
  helpGhost: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  helpText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { flex: 1, fontSize: 11.5, lineHeight: 16 },
});

// A monument ticket as a pass card: the monument's photo with its name and a
// status badge, then the entry QR beside the visit facts (the "Next visit"
// card from the monuments mockup). Shared by the monuments page and My
// tickets. MonumentTicketRow is the compact version for past and cancelled
// tickets, so the list stays short.
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { TicketQR } from './TicketQR';
import {
  ticketMonumentName, ticketPlace, visitDateOf, shortVisitDate, slotName, visitorsLine, passesOf, visitorCount, bookingRef,
  type MonumentTicket,
} from '../../lib/monumentTicket';

const IST_MS = 330 * 60 * 1000;
const istDayNo = (d: Date | number) => Math.floor((new Date(d).getTime() + IST_MS) / 86400000);

/** "Today", "Tomorrow", "In 3 days", or null for a past or undated visit. */
export function visitCountdown(t: MonumentTicket): string | null {
  const d = visitDateOf(t);
  if (!d) return null;
  const n = istDayNo(d) - istDayNo(Date.now());
  if (n < 0) return null;
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
}

/** Still to come: a live ticket whose visit day (IST) is today or later, or has no date. */
export function isUpcoming(t: MonumentTicket): boolean {
  if (!['issued', 'partially_cancelled', 'pending', ''].includes(String(t.ticketStatus || ''))) return false;
  const d = visitDateOf(t);
  return !d || istDayNo(d) >= istDayNo(Date.now());
}

const openTicket = (t: MonumentTicket) =>
  router.push(`/monuments/ticket/${encodeURIComponent(t.ondcOrderId || t.transactionId)}` as any);

const LIVE_BADGE: Record<string, { label: string; dot: string }> = {
  issued: { label: 'Valid', dot: '#22C55E' },
  partially_cancelled: { label: 'Partly cancelled', dot: '#F59E0B' },
  pending: { label: 'Confirming', dot: '#EAB308' },
};

export function MonumentTicketCard({
  t, photo, cardBg, eyebrow, onQrPress,
}: {
  t: MonumentTicket;
  photo?: string;
  cardBg: string;
  /** Yellow line over the name: "Next visit", "Tomorrow"… */
  eyebrow?: string | null;
  /** Tap on the QR (e.g. show it full screen); otherwise the whole card opens the ticket. */
  onQrPress?: () => void;
}) {
  const { themeColors } = useTheme();
  const name = ticketMonumentName(t);
  const place = ticketPlace(t);
  const city = place ? place.split(',')[0] : null;
  const d = visitDateOf(t);
  const slot = slotName(t);
  const who = visitorsLine(t);
  const passes = passesOf(t);
  const pass = passes[0] || { token: null, kind: null };
  const many = passes.length > 1;
  const people = visitorCount(t);
  // Tell the visitor whether every person has their own QR or one covers the group.
  const qrNote = pass.kind === 'pdf' ? 'E-ticket (PDF)'
    : many ? `${passes.length} QR codes · tap`
    : pass.kind && people > 1 ? `1 QR for all ${people}`
    : null;
  const badge = LIVE_BADGE[String(t.ticketStatus || 'issued')] || LIVE_BADGE.issued;
  const rows = [
    d ? { k: 'Date', v: [shortVisitDate(d), slot].filter(Boolean).join(' · ') } : null,
    who ? { k: 'Visitors', v: who } : null,
    { k: 'Booking ref', v: bookingRef(t) },
  ].filter(Boolean) as Array<{ k: string; v: string }>;
  const title = [name, city && !name.includes(city) ? city : null].filter(Boolean).join(', ');

  return (
    <Pressable
      onPress={() => openTicket(t)}
      style={({ pressed }) => [s.card, { backgroundColor: cardBg, opacity: pressed ? 0.94 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${eyebrow ? `${eyebrow}, ` : ''}${name}${d ? `, ${shortVisitDate(d)}` : ''}, ${badge.label}. Open ticket`}
    >
      <View style={s.photo}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
        ) : (
          <LinearGradient colors={['#334155', '#0F172A']} style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.62)']} style={StyleSheet.absoluteFill} />
        <View style={s.badge}>
          <View style={[s.dot, { backgroundColor: badge.dot }]} />
          <Text style={s.badgeText}>{badge.label}</Text>
        </View>
        <View style={s.head}>
          {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
          <Text style={s.name} numberOfLines={1}>{title}</Text>
        </View>
      </View>
      <View style={s.body}>
        <View style={s.qrCol}>
          <Pressable
            onPress={onQrPress && pass.kind && pass.kind !== 'pdf' ? onQrPress : () => openTicket(t)}
            style={s.qrWrap}
            accessibilityRole="button"
            accessibilityLabel={pass.kind === 'pdf' ? 'Open e-ticket' : many ? `Show ${passes.length} entry QR codes` : 'Show entry QR'}
          >
            {/* A second card peeking out behind says "there's more than one" */}
            {many ? <View style={[s.qrBox, s.qrBehind, { borderColor: themeColors.border }]} /> : null}
            <View style={[s.qrBox, { borderColor: themeColors.border }]}>
              <TicketQR token={pass.token} kind={pass.kind} size={104} />
            </View>
            {many ? (
              <View style={s.qrCount}><Text style={s.qrCountText}>×{passes.length}</Text></View>
            ) : null}
          </Pressable>
          {qrNote ? (
            <Text style={[s.qrNote, { color: themeColors.textSecondary }]} numberOfLines={1}>{qrNote}</Text>
          ) : null}
        </View>
        <View style={s.facts}>
          {rows.map((r) => (
            <View key={r.k}>
              <Text style={[s.factKey, { color: themeColors.textTertiary }]}>{r.k}</Text>
              <Text style={[s.factVal, { color: themeColors.text }]} numberOfLines={1}>{r.v}</Text>
            </View>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const DONE_BADGE: Record<string, { label: string; color: string }> = {
  used: { label: 'Used', color: '#6B7280' },
  expired: { label: 'Expired', color: '#9CA3AF' },
  cancelled: { label: 'Cancelled', color: '#EF4444' },
};

/** A past or cancelled ticket on one line: photo, name, day and visitors, status. */
export function MonumentTicketRow({ t, photo, cardBg }: { t: MonumentTicket; photo?: string; cardBg: string }) {
  const { themeColors, isDarkMode } = useTheme();
  const name = ticketMonumentName(t);
  const d = visitDateOf(t);
  const who = visitorsLine(t);
  const st = String(t.ticketStatus || '');
  const badge = DONE_BADGE[st] || { label: 'Visited', color: '#6B7280' };
  const meta = [d ? shortVisitDate(d) : null, who].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => openTicket(t)}
      style={({ pressed }) => [s.row, { backgroundColor: cardBg, opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${name}${meta ? `, ${meta}` : ''}, ${badge.label}. Open ticket`}
    >
      <View style={[s.rowPhoto, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
        {photo ? (
          <Image source={{ uri: photo }} style={[StyleSheet.absoluteFill, st === 'cancelled' && { opacity: 0.55 }]} contentFit="cover" transition={150} cachePolicy="memory-disk" />
        ) : (
          <Ionicons name="business-outline" size={22} color={themeColors.textTertiary} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.rowName, { color: themeColors.text }]} numberOfLines={1}>{name}</Text>
        {meta ? <Text style={[s.rowMeta, { color: themeColors.textSecondary }]} numberOfLines={1}>{meta}</Text> : null}
        <Text style={[s.rowRef, { color: themeColors.textTertiary }]}>Ref {bookingRef(t)}</Text>
      </View>
      <View style={[s.pill, { backgroundColor: badge.color + (isDarkMode ? '33' : '1A') }]}>
        <Text style={[s.pillText, { color: isDarkMode && badge.color === '#6B7280' ? '#D1D5DB' : badge.color }]}>{badge.label}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={themeColors.textTertiary} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26, overflow: 'hidden',
    shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  photo: { height: 116, justifyContent: 'flex-end' },
  badge: {
    position: 'absolute', top: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(255,255,255,0.94)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badgeText: { fontSize: 13, fontFamily: fonts.bold, color: '#111827' },
  head: { paddingHorizontal: 20, paddingBottom: 14 },
  eyebrow: { color: '#FDE047', fontSize: 13, fontFamily: fonts.bold },
  name: { color: '#fff', fontSize: 22, fontFamily: fonts.extrabold, marginTop: 2 },
  body: { flexDirection: 'row', alignItems: 'center', gap: 18, padding: 18 },
  qrBox: {
    width: 128, height: 128, borderRadius: 18, borderWidth: 1, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
  },
  qrCol: { alignItems: 'center' },
  qrWrap: { width: 128, height: 128 },
  qrBehind: { position: 'absolute', top: -5, left: 6, right: -6, opacity: 0.55, transform: [{ rotate: '4deg' }] },
  qrCount: {
    position: 'absolute', top: -8, right: -10, minWidth: 30, height: 26, borderRadius: 13, paddingHorizontal: 7,
    backgroundColor: '#111827', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  qrCountText: { color: '#fff', fontSize: 12, fontFamily: fonts.extrabold },
  qrNote: { fontSize: 12, fontFamily: fonts.semibold, marginTop: 8, maxWidth: 140 },
  facts: { flex: 1, gap: 10 },
  factKey: { fontSize: 12 },
  factVal: { fontSize: 15, fontFamily: fonts.bold, marginTop: 1 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 12, borderRadius: 20,
    shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  rowPhoto: { width: 64, height: 64, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 16, fontFamily: fonts.bold },
  rowMeta: { fontSize: 13, marginTop: 2 },
  rowRef: { fontSize: 12, marginTop: 2 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontFamily: fonts.bold },
});

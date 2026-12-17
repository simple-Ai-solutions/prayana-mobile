// Review (step 4): everything to get the trip ready, one panel at a time so
// the page stays short — Book (every bookable stop of every day, with the
// day's date and the price already shown elsewhere, plus a cab between
// cities and the trip essentials), Packing (the packing list) and
// Emergency (local emergency numbers). Black and white like the 1-min plan.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '@prayana/shared-ui';
import { useStopBookings, monumentHref, localDay, type StopBooking } from '../../lib/tripPlan/stopBooking';
import { TripBookings } from './TripBookings';
import { PackingList } from './PackingList';
import { EmergencyContacts } from './EmergencyContacts';

type Tab = 'book' | 'packing' | 'emergency';
const TABS: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'book', label: 'Book', icon: 'ticket-outline' },
  { key: 'packing', label: 'Packing', icon: 'bag-handle-outline' },
  { key: 'emergency', label: 'Emergency', icon: 'call-outline' },
];

interface Props {
  destinations: { name: string }[];
  days: { date?: string | null; destinationIndex?: number; activities?: { name: string; coordinates?: { lat: number; lng: number } }[] }[];
}

const dateLabel = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : null;

export function ReviewExtras({ destinations, days }: Props) {
  const { themeColors, isDarkMode } = useTheme();
  const c = useMemo(
    () => ({
      ink: isDarkMode ? '#FFFFFF' : '#111111',
      onInk: isDarkMode ? '#111111' : '#FFFFFF',
      line: themeColors.border,
      muted: themeColors.textSecondary,
      faint: themeColors.textTertiary,
      card: themeColors.surface,
    }),
    [isDarkMode, themeColors],
  );
  const [tab, setTab] = useState<Tab>('book');
  const place = destinations[0]?.name || '';

  return (
    <View style={s.wrap}>
      <Text style={[s.title, { color: c.ink }]}>Get ready</Text>
      <View style={s.chips}>
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[s.chip, { borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card }]}
            >
              <Ionicons name={t.icon} size={15} color={on ? c.onInk : c.ink} />
              <Text style={[s.chipText, { color: on ? c.onInk : c.ink }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'book' && <BookPanel destinations={destinations} days={days} c={c} />}
      {tab === 'packing' && (
        <View style={s.bleed}>
          <PackingList destination={place} />
        </View>
      )}
      {tab === 'emergency' && (
        <View style={s.bleed}>
          <EmergencyContacts destination={place} />
        </View>
      )}
    </View>
  );
}

type Total = { sum: number; n: number; ours: boolean; partner: boolean };
type C = { ink: string; onInk: string; line: string; muted: string; faint: string; card: string };

function BookPanel({ destinations, days, c }: Props & { c: C }) {
  // A row list per destination (tickets are looked up per city), each
  // reporting its known prices so the panel can show the total.
  const [totals, setTotals] = useState<Record<number, Total>>({});
  const report = useCallback((i: number, t: Total) => {
    setTotals((p) => (p[i] && p[i].sum === t.sum && p[i].n === t.n && p[i].ours === t.ours && p[i].partner === t.partner ? p : { ...p, [i]: t }));
  }, []);
  const all = Object.values(totals);
  const sum = all.reduce((a, t) => a + t.sum, 0);
  const n = all.reduce((a, t) => a + t.n, 0);
  const ours = all.some((t) => t.ours);
  const partner = all.some((t) => t.partner);
  const anything = ours || partner;

  // A cab from each city to the next, on the day the trip moves on.
  const moves = destinations.slice(1).map((d, i) => {
    const firstDay = days.find((x) => x.destinationIndex === i + 1);
    return { from: destinations[i].name, to: d.name, date: localDay(firstDay?.date) };
  });

  return (
    <View>
      <View style={[s.box, { borderColor: c.ink }]}>
        <Text style={[s.boxTitle, { color: c.ink }]}>Book this trip</Text>
        <Text style={[s.boxSub, { color: c.muted }]}>Tickets for the stops in your plan, on the day you visit.</Text>
        {destinations.map((d, i) => (
          <DestinationRows key={`${d.name}-${i}`} index={i} place={d.name} days={days} c={c} onTotal={report} />
        ))}
        {!anything && all.length === destinations.length && (
          <Text style={[s.empty, { color: c.muted }]}>No tickets to book for these stops yet. Add sights in the Day Planner, or browse things to do below.</Text>
        )}
        {n > 0 && (
          <View style={[s.totalRow, { borderTopColor: c.line }]}>
            <Text style={[s.totalLabel, { color: c.ink }]}>{n} {n === 1 ? 'ticket' : 'tickets'} · from</Text>
            <Text style={[s.totalValue, { color: c.ink }]}>₹{sum.toLocaleString('en-IN')}</Text>
            <Text style={[s.totalPer, { color: c.muted }]}>per person</Text>
          </View>
        )}
        {anything && (
          <Text style={[s.note, { color: c.faint }]}>
            {[
              ours && 'Monument entry is booked here in PrayanaAI; the live price is on the next page.',
              partner && 'Partner tickets (Headout, Viator) open on their site, where you pay.',
            ].filter(Boolean).join(' ')}
          </Text>
        )}
      </View>

      {moves.map((m) => (
        <Pressable
          key={`${m.from}-${m.to}`}
          onPress={() => router.push({ pathname: '/outstation-cabs', params: { from: m.from, to: m.to, ...(m.date ? { date: m.date } : {}) } } as any)}
          accessibilityRole="button"
          accessibilityLabel={`Cab from ${m.from} to ${m.to}`}
          style={[s.cab, { borderColor: c.line, backgroundColor: c.card }]}
        >
          <View style={[s.cabIcon, { backgroundColor: c.ink }]}>
            <Ionicons name="car-outline" size={17} color={c.onInk} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.cabTitle, { color: c.ink }]} numberOfLines={1}>Cab · {m.from} → {m.to}</Text>
            <Text style={[s.cabSub, { color: c.muted }]}>{m.date ? dateLabel(m.date) : 'Pick a date'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={c.faint} />
        </Pressable>
      ))}

      <View style={s.bleed}>
        <TripBookings destination={destinations[0]?.name || ''} />
      </View>
    </View>
  );
}

function DestinationRows({
  index, place, days, c, onTotal,
}: { index: number; place: string; days: Props['days']; c: C; onTotal: (i: number, t: Total) => void }) {
  // This city's stops, each with its first day in the trip.
  const mine = useMemo(() => {
    const out: { name: string; coordinates?: { lat: number; lng: number }; date?: string | null; day: number }[] = [];
    days.forEach((d, di) => {
      if ((d.destinationIndex ?? 0) !== index) return;
      for (const a of d.activities || []) {
        if (a?.name && !out.some((o) => o.name === a.name)) out.push({ name: a.name, coordinates: a.coordinates, date: d.date, day: di + 1 });
      }
    });
    return out;
  }, [days, index]);
  const bookings = useStopBookings(mine, place);

  // One row per thing to book (two stops at one monument book once).
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: { stop: (typeof mine)[number]; b: StopBooking }[] = [];
    for (const stop of mine) {
      const b = bookings[stop.name];
      if (!b) continue;
      const k = b.kind === 'monument' ? `m:${b.monument.name}` : `t:${b.ticket.url}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ stop, b });
    }
    return out;
  }, [mine, bookings]);

  useEffect(() => {
    const priced = rows.filter((r) => r.b.amount);
    onTotal(index, {
      sum: priced.reduce((a, r) => a + (r.b.amount || 0), 0),
      n: priced.length,
      ours: rows.some((r) => r.b.kind === 'monument'),
      partner: rows.some((r) => r.b.kind === 'ticket'),
    });
  }, [rows, index, onTotal]);

  if (!rows.length) return null;
  return (
    <View>
      {rows.map(({ stop, b }) => (
        <Pressable
          key={`${b.kind}-${stop.name}`}
          onPress={() =>
            b.kind === 'monument'
              ? router.push(monumentHref(b, stop.date) as any)
              : WebBrowser.openBrowserAsync(b.ticket.url).catch(() => Linking.openURL(b.ticket.url))
          }
          accessibilityRole="button"
          accessibilityLabel={`Book ${b.kind === 'monument' ? b.monument.name : stop.name}, day ${stop.day}${b.price ? `, ${b.price}` : ''}`}
          style={[s.row, { borderTopColor: c.line }]}
        >
          <View style={[s.dayTag, { borderColor: c.line }]}>
            <Text style={[s.dayTagText, { color: c.ink }]}>Day {stop.day}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowName, { color: c.ink }]} numberOfLines={1}>{b.kind === 'monument' ? b.monument.name : stop.name}</Text>
            <Text style={[s.rowSub, { color: c.muted }]} numberOfLines={1}>
              {[dateLabel(stop.date), b.kind === 'monument' ? 'Entry ticket' : 'Partner ticket'].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Text style={[s.rowPrice, { color: c.ink }]}>{b.price || 'See price'}</Text>
          <Ionicons name={b.kind === 'monument' ? 'chevron-forward' : 'open-outline'} size={15} color={c.faint} />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginBottom: 20 },
  title: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 13.5, fontWeight: '700' },
  // The packing, emergency and essentials panels pad themselves.
  bleed: { marginHorizontal: -16 },
  box: { borderWidth: 1.5, borderRadius: 16, padding: 14, marginBottom: 12 },
  boxTitle: { fontSize: 16, fontWeight: '800' },
  boxSub: { fontSize: 12.5, marginTop: 2, marginBottom: 6 },
  empty: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  dayTag: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 },
  dayTagText: { fontSize: 11, fontWeight: '800' },
  rowName: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 1 },
  rowPrice: { fontSize: 13, fontWeight: '800' },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, borderTopWidth: 1, paddingTop: 10, marginTop: 2 },
  totalLabel: { fontSize: 13, fontWeight: '700' },
  totalValue: { fontSize: 17, fontWeight: '900' },
  totalPer: { fontSize: 12 },
  note: { fontSize: 11.5, lineHeight: 16, marginTop: 8 },
  cab: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  cabIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cabTitle: { fontSize: 14, fontWeight: '700' },
  cabSub: { fontSize: 12, marginTop: 1 },
});

// Under a plan Isha wrote in the chat: what it costs to book, in one card.
// Entry tickets for the plan's stops (monuments we sell, booked in the app,
// else partner tickets paid on their site) add up to a "from" total per
// person; a cab from where you start; stays aren't bookable yet, so they say
// so. Prices are the ones those pages already show; nothing is estimated.
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useIsha, type IshaPalette } from './ishaTheme';
import { useChatStore } from './useChatStore';
import { useStopBookings, monumentHref, type StopBooking } from '../../lib/tripPlan/stopBooking';

export type PlanStop = { name: string; day: number };

/** One row per thing to book: two stops at one monument book once. */
export function bookingRows(stops: PlanStop[], bookings: Record<string, StopBooking>) {
  const seen = new Set<string>();
  const rows: Array<{ stop: PlanStop; b: StopBooking }> = [];
  for (const stop of stops) {
    const b = bookings[stop.name];
    if (!b) continue;
    const k = b.kind === 'monument' ? `m:${b.monument.name}` : `t:${b.ticket.url}`;
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push({ stop, b });
  }
  return rows;
}

/** The known prices, in rupees, per person. */
export function bookingTotal(rows: Array<{ b: StopBooking }>) {
  const priced = rows.filter((r) => r.b.amount);
  return { sum: priced.reduce((a, r) => a + (r.b.amount || 0), 0), n: priced.length };
}

export default function TripTotalCard({ stops, destination, from }: { stops: PlanStop[]; destination: string; from?: string | null }) {
  const t = useIsha();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const here = useChatStore((s) => s.chatContext.userLocation?.city || null);
  const start = (from || here || '').trim();
  const bookings = useStopBookings(stops, destination);
  const rows = useMemo(() => bookingRows(stops, bookings), [stops, bookings]);
  const { sum, n } = bookingTotal(rows);
  const ours = rows.some((r) => r.b.kind === 'monument');
  const partner = rows.some((r) => r.b.kind === 'ticket');
  const cab = start && start.toLowerCase() !== destination.toLowerCase() ? start : null;

  if (!rows.length && !cab) return null;

  const book = ({ b }: { b: StopBooking }) =>
    b.kind === 'monument'
      ? router.push(monumentHref(b, null) as any)
      : WebBrowser.openBrowserAsync(b.ticket.url).catch(() => Linking.openURL(b.ticket.url));

  return (
    <View style={[styles.card, { borderColor: t.ink, backgroundColor: t.surface }]}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Book this trip${n ? `, ${n} tickets from ₹${sum.toLocaleString('en-IN')} per person` : ''}`}
        style={styles.head}
      >
        <View style={[styles.icon, { backgroundColor: t.ink }]}>
          <Ionicons name="ticket-outline" size={17} color={t.onInk} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: t.text }]}>Book this trip</Text>
          <Text style={[styles.sub, { color: t.muted }]} numberOfLines={1}>
            {n > 0
              ? `${n} ${n === 1 ? 'ticket' : 'tickets'} · from ₹${sum.toLocaleString('en-IN')} per person`
              : rows.length
                ? `${rows.length} ${rows.length === 1 ? 'ticket' : 'tickets'} to book`
                : 'Your cab there'}
          </Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={t.muted} />
      </Pressable>

      {open && (
        <View>
          {rows.map((r) => (
            <Pressable
              key={`${r.b.kind}-${r.stop.name}`}
              onPress={() => book(r)}
              accessibilityRole="button"
              accessibilityLabel={`Book ${r.b.kind === 'monument' ? r.b.monument.name : r.stop.name}, day ${r.stop.day}${r.b.price ? `, ${r.b.price}` : ''}`}
              style={({ pressed }) => [styles.row, { borderTopColor: t.divider }, pressed && { backgroundColor: t.surfaceMuted }]}
            >
              <View style={[styles.dayTag, { borderColor: t.border }]}>
                <Text style={[styles.dayTagText, { color: t.text }]}>Day {r.stop.day}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
                  {r.b.kind === 'monument' ? r.b.monument.name : r.stop.name}
                </Text>
                <Text style={[styles.kind, { color: t.muted }]}>{r.b.kind === 'monument' ? 'Entry ticket' : 'Partner ticket'}</Text>
              </View>
              <Text style={[styles.price, { color: t.text }]}>{r.b.price || 'See price'}</Text>
              <Ionicons name={r.b.kind === 'monument' ? 'chevron-forward' : 'open-outline'} size={15} color={t.faint} />
            </Pressable>
          ))}

          {cab && (
            <Line t={t} icon="car-outline" title={`Cab · ${cab} → ${destination}`} sub="Fixed fares, city to city"
              onPress={() => router.push({ pathname: '/outstation-cabs', params: { from: cab, to: destination } } as any)} />
          )}
          <Line t={t} icon="bed-outline" title={`Stays in ${destination}`} sub="Coming soon · join the waiting list"
            onPress={() => router.push('/hotels' as any)} />

          {(ours || partner) && (
            <Text style={[styles.note, { color: t.faint }]}>
              {[
                ours && 'Monument entry is booked here in PrayanaAI; the live price is on the next page.',
                partner && 'Partner tickets open on their site, where you pay.',
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

function Line({ t, icon, title, sub, onPress }: { t: IshaPalette; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [styles.row, { borderTopColor: t.divider }, pressed && { backgroundColor: t.surfaceMuted }]}>
      <Ionicons name={icon} size={17} color={t.body} style={{ width: 44, textAlign: 'center' }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>{title}</Text>
        <Text style={[styles.kind, { color: t.muted }]}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={15} color={t.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '800' },
  sub: { fontSize: 12.5, marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  dayTag: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, width: 44, alignItems: 'center' },
  dayTagText: { fontSize: 11, fontWeight: '800' },
  name: { fontSize: 14, fontWeight: '700' },
  kind: { fontSize: 12, marginTop: 1 },
  price: { fontSize: 13, fontWeight: '800' },
  note: { fontSize: 11.5, lineHeight: 16, paddingBottom: 10, paddingTop: 2 },
});

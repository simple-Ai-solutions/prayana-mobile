// "Price by group size" — the website's GroupPricingTable for the app.
// Shown only for trips whose per-person price depends on how many travel.
// Prices are per person before GST, the same figure as the stay cards and the
// bottom bar, each marked "/ person"; your own row also shows what the whole
// group pays. Tapping a row books for that many people.
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RateRow } from '../../lib/groupRates';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const label = (r: RateRow) =>
  r.max == null ? `${r.min}+ travellers` : r.min === r.max ? `${r.min} traveller${r.min === 1 ? '' : 's'}` : `${r.min}–${r.max} travellers`;

type Props = {
  rows: RateRow[];
  adults: number;
  gst: number;
  onPick: (n: number) => void;
  colors: any;
  accent: string;
};

export function GroupPrices({ rows, adults, gst, onPick, colors, accent }: Props) {
  if (rows.length < 2) return null;
  // Before GST, like the stay cards above and the bar below (customers were
  // reading two different "per person" prices).
  const each = (n: number) => Math.round(n);
  const top = Math.max(...rows.map((r) => r.rate));
  const cur = rows.find((r) => adults >= r.min && (r.max == null || adults <= r.max));
  // The website's "add N more and save" nudge: the next bigger group, if cheaper.
  const next = cur ? rows.find((r) => r.min > adults && r.rate < cur.rate) : undefined;

  return (
    <View style={[st.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[st.h, { color: colors.text }]}>Price per person</Text>
      <Text style={[st.sub, { color: colors.textSecondary }]}>The more of you travel, the less each person pays. + {gst}% GST</Text>
      {rows.map((r) => {
        const on = cur === r;
        return (
          <Pressable
            key={r.min}
            onPress={() => onPick(r.min)}
            style={({ pressed }) => [st.row, { borderColor: on ? accent : colors.border, backgroundColor: on ? `${accent}14` : 'transparent' }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${label(r)}, ${inr(each(r.rate))} per person`}
          >
            <View style={{ flex: 1 }}>
              <Text style={[st.who, { color: colors.text }]}>{label(r)}</Text>
              {on ? (
                <Text style={[st.tag, { color: accent }]}>
                  You: {adults} {adults === 1 ? 'adult' : 'adults'} = {inr(each(r.rate) * adults)}
                </Text>
              ) : null}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[st.price, { color: colors.text }]}>
                {inr(each(r.rate))}<Text style={[st.per, { color: colors.textSecondary }]}> / person</Text>
              </Text>
              {r.rate < top ? (
                <Text style={[st.save, { color: '#16a34a' }]}>save {inr(each(top) - each(r.rate))} each</Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
      {next && cur ? (
        <Pressable onPress={() => onPick(next.min)} style={st.nudge} accessibilityRole="button">
          <Ionicons name="people" size={15} color="#16a34a" />
          <Text style={[st.nudgeText, { color: colors.text }]}>
            Add {next.min - adults} more traveller{next.min - adults === 1 ? '' : 's'} and pay {inr(each(cur.rate) - each(next.rate))} less each
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12, gap: 8 },
  h: { fontSize: 17, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: -4, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  who: { fontSize: 14, fontWeight: '700' },
  tag: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  price: { fontSize: 15, fontWeight: '800' },
  per: { fontSize: 12, fontWeight: '600' },
  save: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
  nudgeText: { fontSize: 13, fontWeight: '600', flex: 1 },
});

// "How much data do I need?" — two quick answers (trip length, how you use your
// phone) pick a starting plan from the plans on screen, priced per day of the
// trip. It only suggests: every plan stays listed below it.
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { bookColors } from '../../lib/bookButton';
import { useTheme } from '@prayana/shared-ui';
import {
  EsimBundle, TRIP_LENGTHS, USAGE_PROFILES, UsageProfile, bundleKey, dataLabelFor, perDayPrice, recommendPlan,
} from '../../lib/esim';
import { ESIM_RED, inr } from './EsimPass';

export function EsimDataHelper({ bundles, selectedKey, onPick, pickLabel = 'Choose' }: {
  /** The plans the customer can pick from right now (current country/regional scope). */
  bundles: EsimBundle[];
  /** bundleKey of the plan currently selected, to show "Selected". */
  selectedKey?: string | null;
  onPick: (plan: EsimBundle) => void;
  pickLabel?: string;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const [days, setDays] = useState<number>(15);
  const [use, setUse] = useState<UsageProfile>('light');

  const gbPerDay = USAGE_PROFILES.find((u) => u.key === use)?.gbPerDay ?? 0.25;
  const rec = useMemo(() => recommendPlan(bundles, days, gbPerDay), [bundles, days, gbPerDay]);
  if (bundles.length < 2) return null;

  const line = isDarkMode ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.09)';
  const bk = bookColors(isDarkMode);
  const onTint = bk.tint;
  const chosen = rec && selectedKey === bundleKey(rec.plan);

  return (
    <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: line }]}>
      <Text style={[s.q, { color: themeColors.text }]}>How long is your trip?</Text>
      <View style={s.row}>
        {TRIP_LENGTHS.map((d) => {
          const on = d === days;
          return (
            <Pressable key={d} onPress={() => setDays(d)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[s.opt, { borderColor: on ? bk.border : line, borderWidth: on ? 1.5 : 1, backgroundColor: on ? onTint : 'transparent' }]}>
              <Text style={[s.optText, { color: themeColors.text, fontWeight: on ? '900' : '600' }]}>{d === 30 ? '1 month' : `${d} days`}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[s.q, { color: themeColors.text, marginTop: 4 }]}>How do you use your phone?</Text>
      <View style={s.row}>
        {USAGE_PROFILES.map((u) => {
          const on = u.key === use;
          return (
            <Pressable key={u.key} onPress={() => setUse(u.key)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[s.opt, s.tile, { borderColor: on ? bk.border : line, borderWidth: on ? 1.5 : 1, backgroundColor: on ? onTint : 'transparent' }]}>
              <Text style={[s.tileTitle, { color: themeColors.text }]} numberOfLines={2}>{u.label}</Text>
              <Text style={[s.tileSub, { color: themeColors.textSecondary }]}>{u.sub}</Text>
            </Pressable>
          );
        })}
      </View>

      {rec ? (
        <View style={[s.rec, { borderColor: line, backgroundColor: isDarkMode ? 'rgba(16,185,129,0.10)' : '#F0FDF4' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[s.recKicker, { color: isDarkMode ? '#6EE7B7' : '#047857' }]}>{rec.short ? 'CLOSEST MATCH' : 'BEST FOR YOU'}</Text>
            <Text style={[s.recPlan, { color: themeColors.text }]} numberOfLines={1}>
              {dataLabelFor(rec.plan)} · {rec.plan.durationDays} days · {inr(rec.plan.sellingPrice ?? 0)}
            </Text>
            <Text style={[s.recSub, { color: themeColors.textSecondary }]} numberOfLines={2}>
              {rec.short
                ? `No plan lasts ${days} days. Top up when this one runs out.`
                : `≈ ${inr(perDayPrice(rec.plan, days))} a day · you need about ${Math.max(1, Math.ceil(rec.needGB))} GB`}
            </Text>
          </View>
          <Pressable onPress={() => onPick(rec.plan)} accessibilityRole="button"
            style={[s.pick, { backgroundColor: chosen ? 'transparent' : bk.bg, borderColor: bk.border }]}>
            {chosen ? <Ionicons name="checkmark" size={15} color={bk.ink} /> : null}
            <Text style={[s.pickText, { color: chosen ? bk.ink : bk.fg }]}>{chosen ? 'Selected' : pickLabel}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={[s.recSub, { color: themeColors.textSecondary }]}>No plan here fits that. Pick one from the list below.</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 },
  q: { fontSize: 14, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, borderWidth: 1, borderRadius: 12, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  optText: { fontSize: 13, fontWeight: '700' },
  tile: { alignItems: 'flex-start', paddingVertical: 8, paddingHorizontal: 9 },
  tileTitle: { fontSize: 12.5, fontWeight: '800', lineHeight: 16 },
  tileSub: { fontSize: 11, marginTop: 2 },
  rec: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 14, padding: 12, marginTop: 4 },
  recKicker: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  recPlan: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  recSub: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, minHeight: 40 },
  pickText: { fontSize: 13.5, fontWeight: '800' },
});

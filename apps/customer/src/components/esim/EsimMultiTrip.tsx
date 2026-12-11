// Multi-country trip: "France + Italy + Spain — one regional eSIM, or one
// each?" Both sides come from the live catalogue and are compared on the same
// total data, so the cheaper answer is a real one:
//   - one regional plan whose coverage list names every chosen country, valid
//     for the whole trip, with at least the trip's data (shared);
//   - per country, the cheapest local plan with that country's share of the data.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@prayana/shared-ui';
import { EsimBundle, EsimCountry, coverageCountFor, flagUrl, isRegionalBundle, isSingleCountryPlan } from '../../lib/esim';
import { Image } from 'expo-image';
import { bookColors } from '../../lib/bookButton';
import { CountryFlag } from './CountryFlag';
import { inr, dataLabel as formatData } from './EsimPass';

const QUICK = ['FR', 'IT', 'ES', 'DE', 'CH', 'GB', 'NL', 'TH', 'SG', 'MY', 'AE', 'TR'];
const DAYS = [7, 15, 30];
const DATA_GB = [5, 10, 20];

export function EsimMultiTripCard({ onPress }: { onPress: () => void }) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.entry, { backgroundColor: isDarkMode ? 'rgba(59,130,246,0.12)' : '#F0F7FF', borderColor: isDarkMode ? 'rgba(96,165,250,0.25)' : '#D6E7FF' }, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel="Visiting more than one country? Compare one regional eSIM with separate eSIMs"
    >
      <View style={s.stack}>
        {['FR', 'IT', 'ES'].map((iso, i) => (
          <View key={iso} style={[s.stackFlag, { left: i * 18, zIndex: 3 - i }]}>
            <Image source={{ uri: flagUrl(iso, 80) ?? undefined }} style={{ width: 42, height: 30 }} contentFit="cover" />
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.entryTitle, { color: themeColors.text }]}>Visiting more than one country?</Text>
        <Text style={[s.entrySub, { color: themeColors.textSecondary }]}>See if one regional eSIM is cheaper than separate ones</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={themeColors.textTertiary} />
    </Pressable>
  );
}

type Result = {
  regional: EsimBundle | null;
  separate: Array<{ iso: string; name: string; plan: EsimBundle | null }>;
};

const gbOf = (b: EsimBundle) => (b.isUnlimited ? Infinity : (b.dataAmountMB ?? 0) / 1000);
const cheapest = (xs: EsimBundle[]) => xs.reduce<EsimBundle | null>((m, b) => (!m || (b.sellingPrice ?? Infinity) < (m.sellingPrice ?? Infinity) ? b : m), null);

export function EsimMultiTripSheet({ visible, countries, loadBundles, onClose, onBuy, onOpenCountry }: {
  visible: boolean;
  countries: EsimCountry[];
  loadBundles: (iso: string) => Promise<EsimBundle[]>;
  onClose: () => void;
  onBuy: (plan: EsimBundle, iso: string) => void;
  onOpenCountry: (iso: string) => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const bk = bookColors(isDarkMode);
  const line = isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)';

  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [days, setDays] = useState(15);
  const [gb, setGb] = useState(10);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const byIso = useMemo(() => new Map(countries.map((c) => [c.iso, c])), [countries]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return countries.filter((c) => !picked.includes(c.iso) && c.name.toLowerCase().includes(q)).slice(0, 6);
  }, [query, countries, picked]);

  const toggle = (iso: string) => {
    setPicked((cur) => (cur.includes(iso) ? cur.filter((x) => x !== iso) : cur.length >= 6 ? cur : [...cur, iso]));
    setQuery('');
  };

  useEffect(() => {
    if (picked.length < 2) { setResult(null); return; }
    let alive = true;
    setBusy(true);
    (async () => {
      const lists = await Promise.all(picked.map((iso) => loadBundles(iso).catch(() => [] as EsimBundle[])));
      if (!alive) return;
      const names = picked.map((iso) => (byIso.get(iso)?.name ?? iso).toLowerCase());

      // One regional plan that names every chosen country.
      const seen = new Set<string>();
      const regionalPool = lists.flat().filter((b) => {
        const k = `${b.provider}:${b.providerBundleId ?? b.name}`;
        if (seen.has(k) || !isRegionalBundle(b)) return false;
        seen.add(k);
        const cov = (b.coverages ?? []).map((c) => c.toLowerCase());
        return names.every((n) => cov.includes(n)) && (b.sellingPrice ?? 0) > 0;
      });
      const regional = cheapest(regionalPool.filter((b) => (b.durationDays ?? 0) >= days && gbOf(b) >= gb));

      // Per country: its share of the data, for its share of the days.
      const share = gb / picked.length;
      const shareDays = Math.ceil(days / picked.length);
      const separate = picked.map((iso, i) => {
        const local = lists[i].filter((b) => isSingleCountryPlan(b) && (b.sellingPrice ?? 0) > 0);
        const fit = local.filter((b) => gbOf(b) >= share && (b.durationDays ?? 0) >= shareDays);
        return { iso, name: byIso.get(iso)?.name ?? iso, plan: cheapest(fit.length ? fit : local.filter((b) => gbOf(b) >= share)) };
      });
      setResult({ regional, separate });
      setBusy(false);
    })();
    return () => { alive = false; };
  }, [picked, days, gb, loadBundles, byIso]);

  const sepTotal = result && result.separate.every((x) => x.plan) ? result.separate.reduce((n, x) => n + (x.plan?.sellingPrice ?? 0), 0) : null;
  const regPrice = result?.regional?.sellingPrice ?? null;
  const regionalWins = regPrice != null && (sepTotal == null || regPrice <= sepTotal);
  const saving = regPrice != null && sepTotal != null ? Math.abs(sepTotal - regPrice) : 0;

  const seg = (items: number[], value: number, set: (n: number) => void, unit: string) => (
    <View style={[s.seg, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f2f4' }]}>
      {items.map((n) => {
        const on = n === value;
        return (
          <Pressable key={n} onPress={() => set(n)} style={[s.segItem, on && { backgroundColor: themeColors.surface, borderColor: bk.border, borderWidth: 1.5 }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.segText, { color: on ? themeColors.text : themeColors.textSecondary, fontWeight: on ? '900' : '700' }]}>{n} {unit}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { backgroundColor: themeColors.background, paddingBottom: insets.bottom + 12 }]}>
        <View style={s.grab} />
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={[s.title, { color: themeColors.text }]}>Multi-country trip</Text>
            <Text style={[s.sub, { color: themeColors.textSecondary }]}>Pick 2–6 countries. We compare live prices.</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={[s.close, { backgroundColor: themeColors.surface }]} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={themeColors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
          {/* Chosen countries */}
          {picked.length ? (
            <View style={s.wrap}>
              {picked.map((iso) => (
                <Pressable key={iso} onPress={() => toggle(iso)} style={[s.picked, { backgroundColor: bk.bg }]} accessibilityRole="button" accessibilityLabel={`Remove ${byIso.get(iso)?.name ?? iso}`}>
                  <View style={s.pickedFlag}><CountryFlag countryCode={iso} size={18} /></View>
                  <Text style={[s.pickedText, { color: bk.fg }]}>{byIso.get(iso)?.name ?? iso}</Text>
                  <Ionicons name="close" size={14} color={bk.fg} />
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={[s.search, { backgroundColor: themeColors.surface, borderColor: line }]}>
            <Ionicons name="search" size={17} color={themeColors.textTertiary} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Add a country" placeholderTextColor={themeColors.textTertiary} style={[s.searchInput, { color: themeColors.text }]} autoCorrect={false} />
          </View>
          {matches.length ? (
            <View style={[s.matches, { borderColor: line, backgroundColor: themeColors.surface }]}>
              {matches.map((c, i) => (
                <Pressable key={c.iso} onPress={() => toggle(c.iso)} style={[s.match, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line }]}>
                  <CountryFlag countryCode={c.iso} size={22} />
                  <Text style={[s.matchText, { color: themeColors.text }]}>{c.name}</Text>
                  <Ionicons name="add-circle-outline" size={19} color={themeColors.textSecondary} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={s.wrap}>
              {QUICK.filter((iso) => byIso.has(iso) && !picked.includes(iso)).map((iso) => (
                <Pressable key={iso} onPress={() => toggle(iso)} style={[s.quick, { borderColor: line, backgroundColor: themeColors.surface }]} accessibilityRole="button" accessibilityLabel={`Add ${byIso.get(iso)?.name}`}>
                  <CountryFlag countryCode={iso} size={18} />
                  <Text style={[s.quickText, { color: themeColors.text }]}>{byIso.get(iso)?.name}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <Text style={[s.label, { color: themeColors.text }]}>Whole trip</Text>
          {seg(DAYS, days, setDays, 'days')}
          <Text style={[s.label, { color: themeColors.text }]}>Data for the whole trip</Text>
          {seg(DATA_GB, gb, setGb, 'GB')}

          {picked.length < 2 ? (
            <Text style={[s.hint, { color: themeColors.textSecondary }]}>Add at least two countries to compare.</Text>
          ) : busy || !result ? (
            <View style={s.busy}><ActivityIndicator color={themeColors.text} /><Text style={[s.hint, { color: themeColors.textSecondary }]}>Checking live prices…</Text></View>
          ) : (
            <View style={{ gap: 12 }}>
              {/* One regional eSIM */}
              <View style={[s.opt, { backgroundColor: themeColors.surface, borderColor: regionalWins ? bk.border : line }, regionalWins && { borderWidth: 1.5 }]}>
                <View style={s.optHead}>
                  <Text style={[s.optTitle, { color: themeColors.text }]}>One regional eSIM</Text>
                  {regionalWins && saving > 0 ? <View style={[s.save, isDarkMode && { backgroundColor: 'rgba(16,185,129,0.16)' }]}><Text style={[s.saveText, isDarkMode && { color: '#6EE7B7' }]}>Saves {inr(saving)}</Text></View> : null}
                </View>
                {result.regional ? (
                  <>
                    <Text style={[s.optLine, { color: themeColors.textSecondary }]} numberOfLines={2}>
                      {formatData(result.regional.dataAmountMB, result.regional.isUnlimited)} shared · {result.regional.durationDays} days · covers {coverageCountFor(result.regional) ?? 'all'} countries incl. all {picked.length}
                    </Text>
                    <View style={s.optFoot}>
                      <Text style={[s.optPrice, { color: themeColors.text }]}>{inr(result.regional.sellingPrice ?? 0)}</Text>
                      <Pressable onPress={() => onBuy(result.regional!, picked[0])} style={({ pressed }) => [s.buy, { backgroundColor: bk.bg }, pressed && { opacity: 0.88 }]} accessibilityRole="button">
                        <Text style={[s.buyText, { color: bk.fg }]}>Buy this</Text>
                        <Ionicons name="arrow-forward" size={15} color={bk.fg} />
                      </Pressable>
                    </View>
                    <Text style={[s.fine, { color: themeColors.textTertiary }]}>One QR for the whole trip. Usually a foreign number; data works on landing.</Text>
                  </>
                ) : (
                  <Text style={[s.optLine, { color: themeColors.textSecondary }]}>No single plan covers all {picked.length} countries for {days} days with {gb} GB. Buying separately works.</Text>
                )}
              </View>

              {/* Separate eSIMs */}
              <View style={[s.opt, { backgroundColor: themeColors.surface, borderColor: !regionalWins && sepTotal != null ? bk.border : line }, !regionalWins && sepTotal != null && { borderWidth: 1.5 }]}>
                <View style={s.optHead}>
                  <Text style={[s.optTitle, { color: themeColors.text }]}>A local eSIM in each</Text>
                  {!regionalWins && regPrice != null && saving > 0 ? <View style={[s.save, isDarkMode && { backgroundColor: 'rgba(16,185,129,0.16)' }]}><Text style={[s.saveText, isDarkMode && { color: '#6EE7B7' }]}>Saves {inr(saving)}</Text></View> : null}
                </View>
                {result.separate.map((x) => (
                  <Pressable key={x.iso} onPress={() => onOpenCountry(x.iso)} style={[s.sepRow, { borderTopColor: line }]} accessibilityRole="button" accessibilityLabel={`${x.name} plans`}>
                    <CountryFlag countryCode={x.iso} size={22} />
                    <View style={{ flex: 1 }}>
                      <Text style={[s.sepName, { color: themeColors.text }]} numberOfLines={1}>{x.name}</Text>
                      <Text style={[s.sepPlan, { color: themeColors.textSecondary }]} numberOfLines={1}>
                        {x.plan ? `${formatData(x.plan.dataAmountMB, x.plan.isUnlimited)} · ${x.plan.durationDays} days` : 'No local plan'}
                      </Text>
                    </View>
                    <Text style={[s.sepPrice, { color: themeColors.text }]}>{x.plan ? inr(x.plan.sellingPrice ?? 0) : '—'}</Text>
                    <Ionicons name="chevron-forward" size={15} color={themeColors.textTertiary} />
                  </Pressable>
                ))}
                {sepTotal != null ? (
                  <View style={[s.sepTotal, { borderTopColor: line }]}>
                    <Text style={[s.sepName, { color: themeColors.text }]}>Total</Text>
                    <Text style={[s.optPrice, { color: themeColors.text }]}>{inr(sepTotal)}</Text>
                  </View>
                ) : null}
                <Text style={[s.fine, { color: themeColors.textTertiary }]}>Each has its own data and local network. Tap a country to buy its plan.</Text>
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14, marginHorizontal: 16, marginTop: 14 },
  stack: { width: 70, height: 34 },
  stackFlag: { position: 'absolute', top: 0, width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: '#fff', backgroundColor: '#fff', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  entryTitle: { fontSize: 14.5, fontWeight: '800' },
  entrySub: { fontSize: 12.5, marginTop: 1, lineHeight: 17 },

  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 8 },
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.5)', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  title: { fontSize: 21, fontWeight: '900', letterSpacing: -0.5 },
  sub: { fontSize: 12.5, marginTop: 2 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingLeft: 5, paddingRight: 10, paddingVertical: 5 },
  pickedFlag: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pickedText: { fontSize: 13, fontWeight: '800' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, height: 46 },
  searchInput: { flex: 1, fontSize: 15 },
  matches: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  match: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11 },
  matchText: { flex: 1, fontSize: 14.5, fontWeight: '600' },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  quickText: { fontSize: 13, fontWeight: '700' },

  label: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  seg: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 11 },
  segText: { fontSize: 13.5 },

  hint: { fontSize: 13, textAlign: 'center' },
  busy: { alignItems: 'center', gap: 8, paddingVertical: 16 },

  opt: { borderWidth: 1, borderRadius: 20, padding: 14, gap: 8 },
  optHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  optTitle: { fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },
  optLine: { fontSize: 13, lineHeight: 18 },
  optFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optPrice: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  save: { backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  saveText: { color: '#047857', fontSize: 11.5, fontWeight: '900' },
  buy: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  buyText: { fontSize: 14, fontWeight: '800' },
  fine: { fontSize: 11.5, lineHeight: 16 },
  sepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth },
  sepName: { fontSize: 14, fontWeight: '800' },
  sepPlan: { fontSize: 12, marginTop: 1 },
  sepPrice: { fontSize: 14.5, fontWeight: '800' },
  sepTotal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});

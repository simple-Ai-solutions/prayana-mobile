// "Choose your stay" on the package page: every option visible at once (2×2
// grid from four up, never hidden behind a sideways scroll), what each one adds
// over the cheapest, the hotel photo when the operator gave one, a per person /
// for 2 switch priced by the same server quote checkout uses, and a side-by-
// side compare sheet. Everything shown comes from the package's own data.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ScrollView, Animated, ActivityIndicator, Linking, Dimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { holidayPackagesAPI } from '@prayana/shared-services';
import { bookColors } from '../../lib/bookButton';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { isBlockedPhoto } from '../../data/photoBlocklist';
import { track } from '../../lib/analytics';

export type StayHotel = { name: string; city?: string; imageUrl?: string; rating?: number };
export type StayVariant = {
  _id?: string;
  name: string;
  displayName?: string;
  hotelCategory?: string;
  roomType?: string;
  mealPlan?: string;
  pricing?: { basePrice?: number; isOnRequest?: boolean; display?: { amount?: number } };
  hotels?: StayHotel[];
};

const SCREEN_W = Dimensions.get('window').width;
const CATEGORY_LABEL: Record<string, string> = {
  budget: '3★ hotels', standard: '3★ deluxe', premium: '4★ hotels', luxury: '5★ hotels',
};
export const MEAL_PLAN_LABEL: Record<string, string> = {
  EP: 'Room only', CP: 'Breakfast', MAP: 'Breakfast + Dinner', AP: 'All meals',
};
const mealLabel = (m?: string) => (m ? MEAL_PLAN_LABEL[m] || m : '');

// "Budget · per person, twin sharing" → title "Budget", basis "per person, twin sharing".
export const optionTitle = (v: { name: string; displayName?: string }) =>
  (v.displayName || v.name).split(' · ')[0].trim() || v.name;
export const optionBasis = (v: { name: string; displayName?: string }) =>
  (v.displayName || v.name).split(' · ').slice(1).join(' · ').trim();
/** The basis when every option shares it (shown once by the heading). */
export const sharedBasis = (vs: { name: string; displayName?: string }[]) => {
  const b = vs.map(optionBasis);
  return b.length && b[0] && b.every((x) => x === b[0]) ? b[0] : '';
};
/** Short name when the " · " part is a basis every option shares; full name otherwise. */
export const optionLabel = (v: { name: string; displayName?: string }, all: { name: string; displayName?: string }[]) =>
  sharedBasis(all) || !optionBasis(v) ? optionTitle(v) : v.displayName || v.name;
export const optionPrice = (v: StayVariant) => basePriceOf(v);
const basePriceOf = (v: StayVariant) => v.pricing?.display?.amount ?? v.pricing?.basePrice ?? 0;
const categoryLabel = (v: StayVariant) =>
  (v.hotelCategory && (CATEGORY_LABEL[v.hotelCategory] || v.hotelCategory)) || mealLabel(v.mealPlan) || 'Hotels';
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function byCity(hotels?: StayHotel[]) {
  const m = new Map<string, StayHotel[]>();
  for (const h of hotels || []) {
    if (!h?.name) continue;
    const c = h.city || 'Stay';
    if (!m.has(c)) m.set(c, []);
    if (!m.get(c)!.some((x) => x.name === h.name)) m.get(c)!.push(h);
  }
  return m;
}
const avgRating = (hs: StayHotel[]) => {
  const r = hs.map((h) => h.rating).filter((x): x is number => typeof x === 'number' && x > 0);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
};
/** A different hotel photo for every option, or none at all: the same photo on
 *  every tile tells the traveller nothing (and no two cards share a cover). */
function uniquePhotos(variants: StayVariant[], packageId: string): Map<StayVariant, string> | null {
  const hotelSet = (v: StayVariant) => (v.hotels || []).map((h) => h.name).sort().join('|');
  if (new Set(variants.map(hotelSet)).size < variants.length) return null;
  const used = new Set<string>();
  const out = new Map<StayVariant, string>();
  for (const v of variants) {
    const u = (v.hotels || []).map((h) => h.imageUrl).find((x) => x && !used.has(x) && !isBlockedPhoto(x, packageId));
    if (!u) return null;
    used.add(u);
    out.set(v, u);
  }
  return out;
}

/** What this option has that the reference (cheapest) one doesn't, from real fields only. */
function optionExtras(v: StayVariant, ref: StayVariant | null): string[] {
  if (!ref || v === ref) return [];
  const out: string[] = [];
  if (v.mealPlan && v.mealPlan !== ref.mealPlan) out.push(mealLabel(v.mealPlan));
  if (v.roomType && v.roomType !== ref.roomType) out.push(v.roomType);
  const mine = byCity(v.hotels);
  const theirs = byCity(ref.hotels);
  const changed: string[] = [];
  let allHigher = true;
  mine.forEach((hs, city) => {
    const other = theirs.get(city);
    const same = other && other.map((h) => h.name).sort().join('|') === hs.map((h) => h.name).sort().join('|');
    if (same) return;
    changed.push(city);
    if (!(other && avgRating(hs) > avgRating(other))) allHigher = false;
  });
  if (changed.length) {
    const cities = changed.length > 2 ? `${changed.slice(0, 2).join(', ')} +${changed.length - 2}` : changed.join(', ');
    out.push(`${allHigher ? 'Higher-rated' : 'Other'} hotels in ${cities}`);
  }
  return out;
}

/** Server totals for 2 (incl. taxes and fees), fetched only when asked for. */
function useTotalsFor2(packageId: string, variants: StayVariant[], adults: number, date: string | null, want: boolean) {
  const [totals, setTotals] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(false);
  const key = (v: StayVariant) => `${v._id || v.name}|${date || ''}|${adults}`;
  useEffect(() => {
    if (!want) return;
    const todo = variants.filter((v) => !v.pricing?.isOnRequest && !(key(v) in totals));
    if (!todo.length) return;
    let alive = true;
    setLoading(true);
    Promise.all(
      todo.map(async (v) => {
        try {
          const r: any = await holidayPackagesAPI.calculatePrice({
            packageId, variantName: v.name, variantId: v._id, adults, children: 0, infants: 0, travelDate: date || undefined,
          });
          const n = Number(r?.data?.finalPrice);
          return [key(v), Number.isFinite(n) && n > 0 ? n : null] as const;
        } catch {
          return [key(v), null] as const;
        }
      }),
    ).then((rows) => {
      if (!alive) return;
      setTotals((t) => ({ ...t, ...Object.fromEntries(rows) }));
      setLoading(false);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, packageId, adults, date, variants]);
  return { total: (v: StayVariant) => totals[key(v)], loading };
}

type Props = {
  packageId: string;
  variants: StayVariant[];
  selected: StayVariant | null;
  onPick: (v: StayVariant) => void;
  adults: number;
  date: string | null;
  colors: any;
  isDark: boolean;
  whatsappNumber: string;
  packageTitle: string;
  /** Optional: the page owns "Per person / For N" so its booking bar can follow it. */
  forGroup?: boolean;
  onForGroupChange?: (g: boolean) => void;
  /** Trips priced by group size: each option's per-person price for this party. */
  rateOf?: (v: StayVariant) => number | null;
};

export function StayPicker({ packageId, variants, selected, onPick, adults, date, colors, isDark, whatsappNumber, packageTitle, forGroup: forGroupProp, onForGroupChange, rateOf }: Props) {
  const optionPrice = (v: StayVariant) => rateOf?.(v) || basePriceOf(v);
  const [forGroupOwn, setForGroupOwn] = useState(false);
  // One traveller: "For 1" would repeat the per-person price, so the switch
  // only shows from 2 people up.
  const canGroup = adults >= 2;
  const forGroup = canGroup && (forGroupProp ?? forGroupOwn);
  const setForGroup = (g: boolean) => { setForGroupOwn(g); onForGroupChange?.(g); };
  const [compareOpen, setCompareOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { total, loading } = useTotalsFor2(packageId, variants, adults, date, forGroup || compareOpen);

  const basis = sharedBasis(variants);
  const bookable = variants.filter((v) => !v.pricing?.isOnRequest && optionPrice(v) > 0);
  const cheapest = bookable.length ? Math.min(...bookable.map(optionPrice)) : 0;
  const ref = bookable.find((v) => optionPrice(v) === cheapest) || variants[0] || null;
  const cols = variants.length === 3 ? 3 : 2;
  const LIMIT = 4;
  const shown = showAll || variants.length <= LIMIT + 1 ? variants : variants.slice(0, LIMIT);
  // Keep the chosen option on screen even when it sits past the fold.
  const visible = selected && !shown.includes(selected) ? [...shown.slice(0, LIMIT - 1), selected] : shown;
  const photos = useMemo(() => uniquePhotos(variants, packageId), [variants, packageId]);
  const tileW = Math.floor((SCREEN_W - 36 - (cols - 1) * 10) / cols);

  return (
    <View>
      <View style={st.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={[st.h2, { color: colors.text }]}>Choose your stay</Text>
          {basis ? <Text style={[st.basis, { color: colors.textSecondary }]}>Prices {basis}</Text> : null}
        </View>
        {canGroup ? (
        <View style={[st.seg, { backgroundColor: bookColors(!!isDark).tint }]} accessibilityRole="tablist">
          {[false, true].map((g) => {
            const on = forGroup === g;
            return (
              <Pressable
                key={String(g)}
                onPress={() => { setForGroup(g); if (g) track('package_stay_for_group', { packageId }); }}
                style={[st.segBtn, on && { backgroundColor: bookColors(!!isDark).bg }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[st.segText, { color: on ? bookColors(!!isDark).fg : colors.textSecondary }]}>{g ? `For ${adults}` : 'Per person'}</Text>
              </Pressable>
            );
          })}
        </View>
        ) : null}
      </View>

      <View style={st.grid}>
        {visible.map((v) => (
          <StayTile
            key={v._id || v.name}
            v={v}
            width={tileW}
            active={selected === v}
            colors={colors}
            isDark={isDark}
            title={optionLabel(v, variants)}
            photo={photos?.get(v)}
            price={forGroup ? total(v) : optionPrice(v)}
            priceLoading={forGroup && loading && total(v) === undefined}
            priceNote={forGroup ? 'incl. taxes' : ''}
            isCheapest={!v.pricing?.isOnRequest && optionPrice(v) === cheapest && cheapest > 0}
            delta={!forGroup && !v.pricing?.isOnRequest && optionPrice(v) > cheapest && cheapest > 0 ? optionPrice(v) - cheapest : 0}
            extras={optionExtras(v, ref)}
            onPress={() => onPick(v)}
          />
        ))}
      </View>

      <View style={st.linkRow}>
        {variants.length > visible.length || (showAll && variants.length > LIMIT + 1) ? (
          <Pressable onPress={() => setShowAll((s) => !s)} style={[st.linkBtn, { borderColor: colors.border }]} accessibilityRole="button">
            <Text style={[st.linkText, { color: colors.text }]}>{showAll ? 'Show fewer' : `Show all ${variants.length} options`}</Text>
            <Ionicons name={showAll ? 'chevron-up' : 'chevron-down'} size={15} color={colors.text} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => { setCompareOpen(true); track('package_stay_compare', { packageId }); }}
          style={[st.linkBtn, { borderColor: colors.border }]}
          accessibilityRole="button"
        >
          <Ionicons name="git-compare-outline" size={15} color={colors.text} />
          <Text style={[st.linkText, { color: colors.text }]}>Compare options</Text>
        </Pressable>
      </View>

      <CompareSheet
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        variants={variants}
        selected={selected}
        onPick={(v) => { onPick(v); setCompareOpen(false); }}
        photos={photos}
        colors={colors}
        isDark={isDark}
        basis={basis}
        total={total}
        loading={loading}
        adults={adults}
        cheapest={cheapest}
        priceOf={optionPrice}
        whatsappNumber={whatsappNumber}
        packageTitle={packageTitle}
      />
    </View>
  );
}

function StayTile({
  v, width, active, colors, isDark, title, photo, price, priceLoading, priceNote, isCheapest, delta, extras, onPress,
}: {
  v: StayVariant; width: number; active: boolean; colors: any; isDark: boolean; title: string; photo?: string;
  price: number | null | undefined; priceLoading: boolean; priceNote: string; isCheapest: boolean; delta: number;
  extras: string[]; onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current) {
      scale.setValue(0.94);
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
    }
    was.current = active;
  }, [active, scale]);
  const onReq = v.pricing?.isOnRequest;
  return (
    <Animated.View style={{ width, transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${title}, ${onReq ? 'price on request' : price ? `${inr(price)}` : ''}${extras.length ? `, ${extras.join(', ')}` : ''}`}
        style={[
          st.tile,
          {
            backgroundColor: active ? bookColors(!!isDark).tint : colors.surface,
            borderColor: active ? bookColors(!!isDark).border : colors.border,
            borderWidth: active ? 2 : 1.5,
          },
        ]}
      >
        {photo ? (
          <Image source={{ uri: normalizeImageUrl(photo) }} style={st.tilePhoto} contentFit="cover" transition={200} cachePolicy="memory-disk" />
        ) : null}
        <View style={st.tileBody}>
          <Text style={[st.tileName, { color: colors.text }]} numberOfLines={2}>{title}</Text>
          <Text style={[st.tileSub, { color: colors.textSecondary }]} numberOfLines={1}>{categoryLabel(v)}</Text>
          {onReq ? (
            <Text style={[st.tilePrice, { color: colors.text, fontSize: 13 }]}>On request</Text>
          ) : priceLoading ? (
            <ActivityIndicator size="small" color={colors.textSecondary} style={{ height: 20 }} />
          ) : price ? (
            <Text style={[st.tilePrice, { color: colors.text }]}>
              {inr(price)}
              {priceNote ? <Text style={[st.tileNote, { color: colors.textTertiary }]}> {priceNote}</Text> : null}
            </Text>
          ) : (
            <Text style={[st.tileNote, { color: colors.textTertiary }]}>Price at checkout</Text>
          )}
          {isCheapest ? (
            <View style={[st.badge, { backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : '#ecfdf5' }]}>
              <Text style={[st.badgeText, { color: isDark ? '#6ee7b7' : '#047857' }]}>Lowest price</Text>
            </View>
          ) : delta > 0 ? (
            <Text style={[st.delta, { color: colors.textTertiary }]}>+{inr(delta)}</Text>
          ) : null}
          {extras.length ? (
            <Text style={[st.extras, { color: colors.text }]} numberOfLines={2}>
              {extras.join(' · ')}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function CompareSheet({
  open, onClose, variants, selected, onPick, photos, colors, isDark, basis, total, loading, adults, cheapest, whatsappNumber, packageTitle, priceOf: optionPrice,
}: {
  open: boolean; onClose: () => void; variants: StayVariant[]; selected: StayVariant | null; onPick: (v: StayVariant) => void;
  photos: Map<StayVariant, string> | null; colors: any; isDark: boolean; basis: string;
  total: (v: StayVariant) => number | null | undefined; loading: boolean;
  adults: number; cheapest: number; whatsappNumber: string; packageTitle: string; priceOf: (v: StayVariant) => number;
}) {
  const insets = useSafeAreaInsets();
  // Row heights from the scrolling side, so the pinned labels line up.
  const [heights, setHeights] = useState<Record<string, number>>({});
  const cities = useMemo(() => {
    const all: string[] = [];
    variants.forEach((v) => byCity(v.hotels).forEach((_, c) => { if (!all.includes(c)) all.push(c); }));
    return all;
  }, [variants]);
  const sig = (v: StayVariant) => JSON.stringify([v.hotelCategory, v.mealPlan, v.roomType, [...byCity(v.hotels).entries()].map(([c, hs]) => [c, hs.map((h) => h.name).sort()])]);
  const sameDetails = new Set(variants.map(sig)).size < variants.length;
  const LABEL_W = 88;
  const fit = Math.floor((SCREEN_W - 32 - LABEL_W) / variants.length);
  const colW = fit >= 104 ? fit : 128;

  type RowDef = { key: string; label: string; value: (v: StayVariant) => string; render: (v: StayVariant, dim: boolean) => React.ReactNode };
  const T = ({ children, bold, dim }: { children: React.ReactNode; bold?: boolean; dim?: boolean }) => (
    <Text style={[st.cText, { color: dim ? colors.textTertiary : colors.text }, bold && !dim && { fontWeight: '800' }]}>{children}</Text>
  );
  const text = (fn: (v: StayVariant) => string, bold?: boolean): Pick<RowDef, 'value' | 'render'> => ({
    value: fn,
    render: (v, dim) => (fn(v) ? <T bold={bold} dim={dim}>{fn(v)}</T> : <T dim>—</T>),
  });
  const rows: RowDef[] = [
    { key: 'pp', label: 'Per person', ...text((v) => (v.pricing?.isOnRequest ? 'On request' : inr(optionPrice(v))), true) },
    { key: 'extra', label: 'Extra', ...text((v) => (v.pricing?.isOnRequest ? '' : optionPrice(v) > cheapest ? `+${inr(optionPrice(v) - cheapest)}` : 'Lowest')) },
    {
      key: 'total', label: `For ${adults}`,
      value: (v) => String(total(v) ?? ''),
      render: (v) => {
        if (v.pricing?.isOnRequest) return <T dim>—</T>;
        const t = total(v);
        if (t === undefined && loading) return <ActivityIndicator size="small" color={colors.textSecondary} style={{ alignSelf: 'flex-start' }} />;
        return t ? <T bold>{inr(t)}</T> : <T dim>At checkout</T>;
      },
    },
    { key: 'type', label: 'Hotel type', ...text(categoryLabel) },
    ...(variants.some((v) => v.mealPlan) ? [{ key: 'meals', label: 'Meals', ...text((v) => mealLabel(v.mealPlan)) }] : []),
    ...(variants.some((v) => v.roomType) ? [{ key: 'room', label: 'Room', ...text((v) => v.roomType || '') }] : []),
    ...cities.map((c) => ({
      key: `city-${c}`,
      label: c,
      value: (v: StayVariant) => (byCity(v.hotels).get(c) || []).map((h) => h.name).join('|'),
      render: (v: StayVariant, dim: boolean) => {
        const hs = byCity(v.hotels).get(c);
        if (!hs?.length) return <T dim>—</T>;
        return (
          <View style={{ gap: 4 }}>
            {hs.slice(0, 2).map((h) => (
              <View key={h.name}>
                <Text style={[st.cText, { color: dim ? colors.textSecondary : colors.text, fontWeight: dim ? '400' : '700' }]} numberOfLines={2}>{h.name}</Text>
                {h.rating ? <Text style={[st.cRating, { color: colors.textTertiary }]}>★ {h.rating.toFixed(1)} on Google</Text> : null}
              </View>
            ))}
          </View>
        );
      },
    })),
  ];
  // Rows where every option says the same thing are dimmed so differences stand out.
  const same = (r: RowDef) => r.key !== 'pp' && r.key !== 'total' && new Set(variants.map(r.value)).size === 1;
  const onRow = (key: string) => (e: any) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    setHeights((m) => (m[key] === h ? m : { ...m, [key]: h }));
  };
  const cellBg = (v: StayVariant) => (selected === v ? { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f5f5f7' } : null);

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={st.backdrop} onPress={onClose} />
      <View style={[st.sheet, { backgroundColor: colors.surface, paddingBottom: 14 + insets.bottom }]}>
        <View style={st.grab} />
        <View style={st.sheetHead}>
          <View style={{ flex: 1 }}>
            <Text style={[st.sheetTitle, { color: colors.text }]}>Compare options</Text>
            <Text style={[st.basis, { color: colors.textSecondary, marginTop: 2 }]}>
              {basis ? `Prices ${basis}. ` : ''}Totals for {adults} include taxes and fees. Rows that are the same for all are greyed out.
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: Dimensions.get('window').height * 0.64 }}>
          <View style={{ flexDirection: 'row', paddingLeft: 16 }}>
            {/* Pinned labels */}
            <View style={{ width: LABEL_W }}>
              <View style={{ height: heights.head }} />
              {rows.map((r) => (
                <View key={r.key} style={[st.cLabelCell, { height: heights[r.key], borderTopColor: colors.border }]}>
                  <Text style={[st.cLabel, { color: same(r) ? colors.textTertiary : colors.textSecondary }]} numberOfLines={3}>{r.label}</Text>
                </View>
              ))}
              <View style={{ height: heights.pick, borderTopWidth: 1, borderTopColor: colors.border }} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={variants.length * colW > SCREEN_W - 32 - LABEL_W} contentContainerStyle={{ paddingRight: 16 }}>
              <View>
                <View style={st.cRow} onLayout={onRow('head')}>
                  {variants.map((v) => (
                    <View key={v._id || v.name} style={[st.cCell, { width: colW }]}>
                      {photos ? <Image source={{ uri: normalizeImageUrl(photos.get(v)!) }} style={st.cPhoto} contentFit="cover" cachePolicy="memory-disk" /> : null}
                      <Text style={[st.cName, { color: colors.text }]} numberOfLines={3}>{optionLabel(v, variants)}</Text>
                    </View>
                  ))}
                </View>
                {rows.map((r) => {
                  const dim = same(r);
                  return (
                    <View key={r.key} style={[st.cRow, { borderTopWidth: 1, borderTopColor: colors.border }]} onLayout={onRow(r.key)}>
                      {variants.map((v) => (
                        <View key={v._id || v.name} style={[st.cCell, { width: colW }, cellBg(v)]}>{r.render(v, dim)}</View>
                      ))}
                    </View>
                  );
                })}
                <View style={[st.cRow, { borderTopWidth: 1, borderTopColor: colors.border }]} onLayout={onRow('pick')}>
                  {variants.map((v) => {
                    const on = selected === v;
                    return (
                      <View key={v._id || v.name} style={[st.cCell, { width: colW }]}>
                        <Pressable
                          onPress={() => onPick(v)}
                          style={[st.cPick, on ? { backgroundColor: colors.text } : { borderWidth: 1.5, borderColor: colors.text }]}
                          accessibilityRole="button"
                          accessibilityLabel={on ? `${optionLabel(v, variants)} selected` : `Choose ${optionLabel(v, variants)}`}
                        >
                          {on ? <Ionicons name="checkmark" size={14} color={colors.surface} /> : null}
                          <Text style={[st.cPickText, { color: on ? colors.surface : colors.text }]}>{on ? 'Selected' : 'Choose'}</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
          </View>
          {cities.length === 0 ? (
            <Text style={[st.cFoot, { color: colors.textSecondary }]}>The operator hasn&apos;t listed hotel names for these options yet.</Text>
          ) : null}
          {sameDetails || cities.length === 0 ? (
            <Pressable
              onPress={() => Linking.openURL(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hi! What's the difference between the stay options on "${packageTitle}"?`)}`).catch(() => {})}
              style={[st.askBtn, { borderColor: colors.border }]}
              accessibilityRole="button"
            >
              <Ionicons name="logo-whatsapp" size={17} color="#16a34a" />
              <Text style={[st.linkText, { color: colors.text }]}>
                {sameDetails ? 'Some options list the same details. Ask us what differs' : 'Ask us which hotels each option uses'}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 18, marginTop: 22, marginBottom: 12, gap: 10 },
  h2: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  basis: { fontSize: 12.5, fontWeight: '500', marginTop: 2 },
  seg: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  segBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, shadowColor: '#000', shadowOpacity: 0, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segText: { fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 18 },
  tile: { borderRadius: 18, overflow: 'hidden', minHeight: 132, flexGrow: 1 },
  tilePhoto: { width: '100%', height: 70 },
  tileBody: { padding: 10, alignItems: 'center' },
  tileName: { fontSize: 14.5, lineHeight: 18, fontWeight: '800', textAlign: 'center' },
  tileSub: { fontSize: 11.5, fontWeight: '500', marginTop: 2, marginBottom: 6 },
  tilePrice: { fontSize: 15.5, fontWeight: '800' },
  tileNote: { fontSize: 10.5, fontWeight: '600' },
  badge: { marginTop: 6, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { fontSize: 10.5, fontWeight: '700' },
  delta: { fontSize: 11, fontWeight: '600', marginTop: 6 },
  extras: { fontSize: 11, fontWeight: '600', marginTop: 6, textAlign: 'center', lineHeight: 15 },
  check: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  linkRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, marginTop: 12, flexWrap: 'wrap' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  linkText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#9ca3af', opacity: 0.5, marginBottom: 6 },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18, paddingVertical: 8 },
  sheetTitle: { fontSize: 19, fontWeight: '800' },
  cRow: { flexDirection: 'row', alignItems: 'stretch' },
  cLabelCell: { borderTopWidth: 1, paddingVertical: 10, paddingRight: 6 },
  cRating: { fontSize: 11, marginTop: 1 },
  cLabel: { fontSize: 12, fontWeight: '600' },
  cCell: { paddingHorizontal: 6, paddingVertical: 10 },
  cPhoto: { width: '100%', height: 64, borderRadius: 10, marginBottom: 6 },
  cName: { fontSize: 14, fontWeight: '800' },
  cText: { fontSize: 12.5, lineHeight: 17 },
  cPick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 999, paddingVertical: 8 },
  cPickText: { fontSize: 13, fontWeight: '800' },
  cFoot: { fontSize: 12, paddingHorizontal: 18, marginTop: 6 },
  askBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, marginHorizontal: 16, marginTop: 12, padding: 12 },
});

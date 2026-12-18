import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { normalizeImageUrl } from '../../../lib/imageUrl';
import { openInApp } from '../../../lib/openInApp';
import { useIsha, type IshaPalette } from '../ishaTheme';
import { appRouteFor, webUrlFor } from '../links';
import { SectionLabel } from '../ui';
import type { InventoryItem } from '../types';
import { compareRows, type CompareRow } from './compare';

// Header above the cards. `mixed` covers a turn that returned more than one kind.
const HEADERS: Record<string, string> = {
  package: 'Holiday packages',
  transport: 'Rentals for you',
  cab: 'Outstation cabs',
  activity: 'Things to book',
  global_activity: 'Experiences to book',
  captain_tour: 'Captain-led group trips',
  bus: 'Buses',
  flight: 'Flights',
  monument: 'Tickets',
  screen: 'Open in the app',
  mixed: 'Available to book',
};

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const KIND_ICON: Record<string, IconName> = {
  package: 'cube-outline',
  transport: 'car-outline',
  cab: 'car-outline',
  activity: 'ticket-outline',
  global_activity: 'compass-outline',
  captain_tour: 'people-outline',
  bus: 'bus-outline',
  flight: 'airplane-outline',
  monument: 'business-outline',
  screen: 'arrow-forward-circle-outline',
};

// Partner inventory is priced in its own currency, so ₹ can't be assumed
const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SGD: 'S$',
  THB: '฿',
  AUD: 'A$',
  JPY: '¥',
};
export const formatMoney = (amount: number, currency = 'INR') =>
  `${CURRENCY_SYMBOLS[currency] || `${currency} `}${Math.round(amount).toLocaleString('en-IN')}`;

const kindOf = (items: InventoryItem[]) => {
  const kinds = [...new Set(items.map((i) => i?.kind).filter(Boolean))];
  if (kinds.length === 1 && HEADERS[kinds[0]]) return kinds[0];
  return kinds.length > 1 ? 'mixed' : 'activity';
};

function detailLine(item: InventoryItem) {
  if (item.routeTo)
    return `${item.routeFrom} → ${item.routeTo}${item.distanceKm ? ` · ${item.distanceKm} km` : ''}`;
  const parts: string[] = [];
  if (item.nights != null && item.days != null) parts.push(`${item.nights}N / ${item.days}D`);
  if (item.duration) parts.push(item.duration);
  if (typeof item.seatsLeft === 'number' && item.seatsLeft > 0 && item.seatsLeft <= 10)
    parts.push(`${item.seatsLeft} seats left`);
  if (item.location) parts.push(item.location);
  return parts.join(' · ');
}

// Only evidence the server actually sent: no reviews shows none, not a made-up count
function Evidence({ item, t }: { item: InventoryItem; t: IshaPalette }) {
  const hasRating =
    typeof item.rating === 'number' && item.rating > 0 && (item.reviewCount || 0) > 0;
  const hasBookings = typeof item.bookings === 'number' && item.bookings > 0;
  if (!hasRating && !hasBookings) return null;
  return (
    <View style={styles.evidence}>
      {hasRating && (
        <View style={styles.inline}>
          <Ionicons name="star" size={13} color={t.star} />
          <Text style={[styles.evText, { color: t.body }]}>
            <Text style={{ fontWeight: '600' }}>{(item.rating as number).toFixed(1)}</Text> from{' '}
            {(item.reviewCount as number).toLocaleString('en-IN')} reviews
          </Text>
        </View>
      )}
      {hasRating && hasBookings && <Text style={{ color: t.borderStrong }}>|</Text>}
      {hasBookings && (
        <Text style={[styles.evText, { color: t.body }]}>
          {(item.bookings as number).toLocaleString('en-IN')} booked
        </Text>
      )}
    </View>
  );
}

function Price({
  item,
  t,
  large = false,
}: {
  item: InventoryItem;
  t: IshaPalette;
  large?: boolean;
}) {
  if (item.price == null) return null;
  const size = large ? 18 : 13;
  return (
    <Text style={{ color: t.text }} numberOfLines={1}>
      <Text style={{ fontSize: size, fontWeight: '700' }}>
        {formatMoney(item.offer ? item.offer.finalPrice : item.price, item.currency)}
      </Text>
      {item.offer ? (
        <Text style={[styles.strike, { color: t.faint }]}>
          {' '}
          {formatMoney(item.price, item.currency)}
        </Text>
      ) : null}
      {item.priceSuffix ? (
        <Text style={[styles.suffix, { color: t.muted }]}> {item.priceSuffix}</Text>
      ) : null}
    </Text>
  );
}

function Thumb({
  item,
  style,
  iconSize = 22,
  t,
}: {
  item: InventoryItem;
  style: object;
  iconSize?: number;
  t: IshaPalette;
}) {
  return item.image ? (
    <Image
      source={{ uri: normalizeImageUrl(item.image) }}
      style={[{ backgroundColor: t.sunken }, style]}
      contentFit="cover"
      transition={150}
    />
  ) : (
    <View
      style={[{ backgroundColor: t.sunken, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <Ionicons name={KIND_ICON[item.kind] || 'map-outline'} size={iconSize} color={t.faint} />
    </View>
  );
}

// Options side by side: what it costs, how long, how it's rated
function CompareTable({
  rows,
  t,
  onOpen,
}: {
  rows: CompareRow[];
  t: IshaPalette;
  onOpen: (i: InventoryItem) => void;
}) {
  // A column no option has a value for is only dashes: leave it out
  const showTime = rows.some((r) => r.time);
  const showRating = rows.some((r) => r.rating != null);
  return (
    <View style={[styles.table, { borderColor: t.border, backgroundColor: t.surface }]}>
      <View style={[styles.tr, styles.th, { borderColor: t.border }]}>
        <Text style={[styles.thText, styles.colName, { color: t.muted }]}>Option</Text>
        <Text style={[styles.thText, styles.colPrice, { color: t.muted, textAlign: 'right' }]}>
          Price
        </Text>
        {showTime && <Text style={[styles.thText, styles.colTime, { color: t.muted }]}>Time</Text>}
        {showRating && (
          <Text style={[styles.thText, styles.colRating, { color: t.muted }]}>Rating</Text>
        )}
      </View>
      {rows.map((r, idx) => (
        <Pressable
          key={r.item.id || idx}
          onPress={() => onOpen(r.item)}
          accessibilityRole="button"
          accessibilityLabel={[
            r.item.title,
            r.price != null ? formatMoney(r.price, r.item.currency) : 'no price',
            r.time,
            r.rating != null ? `rated ${r.rating.toFixed(1)}` : null,
            ...r.tags,
          ]
            .filter(Boolean)
            .join(', ')}
          style={({ pressed }) => [
            styles.tr,
            idx < rows.length - 1 && {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderColor: t.border,
            },
            pressed && { backgroundColor: t.pressed },
          ]}
        >
          <View style={styles.colName}>
            <Text style={[styles.tdName, { color: t.text }]} numberOfLines={2}>
              {r.item.title}
            </Text>
            {r.tags.length > 0 && (
              <View style={styles.tags}>
                {r.tags.map((tag) => (
                  <View key={tag} style={[styles.tag, { backgroundColor: t.ink }]}>
                    <Text style={[styles.tagText, { color: t.onInk }]}>{tag}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
          <View style={styles.colPrice}>
            <Text
              style={[styles.td, { color: t.text, fontWeight: '700', textAlign: 'right' }]}
              numberOfLines={1}
            >
              {r.price != null ? formatMoney(r.price, r.item.currency) : '—'}
            </Text>
            {!!r.item.offer && r.item.price != null && (
              <Text
                style={[styles.tdSmall, styles.strike, { color: t.faint, textAlign: 'right' }]}
                numberOfLines={1}
              >
                {formatMoney(r.item.price, r.item.currency)}
              </Text>
            )}
            {!!r.item.priceSuffix && r.price != null && (
              <Text
                style={[styles.tdSmall, { color: t.muted, textAlign: 'right' }]}
                numberOfLines={1}
              >
                {r.item.priceSuffix}
              </Text>
            )}
          </View>
          {showTime && (
            <Text style={[styles.td, styles.colTime, { color: t.body }]} numberOfLines={2}>
              {r.time || '—'}
            </Text>
          )}
          {showRating && (
            <View style={[styles.colRating, styles.inline, { justifyContent: 'flex-end' }]}>
              {r.rating != null ? (
                <>
                  <Ionicons name="star" size={11} color={t.text} />
                  <Text style={[styles.td, { color: t.text }]}>{r.rating.toFixed(1)}</Text>
                </>
              ) : (
                <Text style={[styles.td, { color: t.faint }]}>—</Text>
              )}
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Prayana's own bookable products for this reply. The first is Isha's pick,
 * shown in full with the evidence behind it; the rest are compact alternatives.
 */
export default function InventoryCards({ inventory }: { inventory: InventoryItem[] }) {
  const t = useIsha();
  const router = useRouter();
  const items = (inventory || []).filter((i) => i && i.title).slice(0, 4);
  const rows = useMemo(() => compareRows(items), [inventory]); // eslint-disable-line react-hooks/exhaustive-deps
  const [comparing, setComparing] = useState(false);
  if (!items.length) return null;
  const [pick, ...rest] = items;

  // Partner listings open the partner's page; ours open the app's screen
  const open = (item: InventoryItem) => {
    const web = !!item.url && /^https?:/i.test(item.url);
    const route = appRouteFor(item.url);
    const browser = webUrlFor(item.url);
    if (item.external && web) openInApp(item.url as string);
    else if (route) router.push(route as never);
    else if (browser) openInApp(browser);
    else router.push('/activities' as never);
  };

  // Pages in the app (My expenses, Travel guides…): plain rows to tap through
  if (items.every((i) => i.kind === 'screen')) {
    return (
      <View
        style={[styles.screens, { borderColor: t.border, backgroundColor: t.surface }]}
        accessibilityLabel="Open in the app"
      >
        {items.map((item, i) => (
          <Pressable
            key={item.id || item.title}
            onPress={() => open(item)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.title}`}
            style={({ pressed }) => [
              styles.screenRow,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.divider },
              pressed && { backgroundColor: t.pressed },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.screenTitle, { color: t.text }]} numberOfLines={1}>
                {item.title}
              </Text>
              {!!item.location && (
                <Text style={[styles.detail, { color: t.muted }]} numberOfLines={2}>
                  {item.location.charAt(0).toUpperCase() + item.location.slice(1)}
                </Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.faint} />
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }} accessibilityLabel={HEADERS[kindOf(items)]}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <SectionLabel>{HEADERS[kindOf(items)]}</SectionLabel>
        </View>
        {rows.length > 0 && (
          <View style={[styles.seg, { borderColor: t.borderStrong }]} accessibilityRole="tablist">
            {(['Cards', 'Compare'] as const).map((label) => {
              const on = (label === 'Compare') === comparing;
              return (
                <Pressable
                  key={label}
                  onPress={() => setComparing(label === 'Compare')}
                  hitSlop={4}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.segBtn, on && { backgroundColor: t.ink }]}
                >
                  <Text style={[styles.segText, { color: on ? t.onInk : t.body }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {comparing && rows.length > 0 ? (
        <CompareTable rows={rows} t={t} onOpen={open} />
      ) : (
        <>
          <Pressable
            onPress={() => open(pick)}
            accessibilityRole="button"
            accessibilityLabel={`${pick.title}. View`}
            style={({ pressed }) => [
              styles.pick,
              { borderColor: t.border, backgroundColor: t.surface },
              pressed && { opacity: 0.9 },
            ]}
          >
            {/* No photo (monument tickets): no empty grey box, just the details */}
            <View style={!pick.image && items.length === 1 ? { display: 'none' } : undefined}>
              <Thumb item={pick} style={styles.pickPhoto} iconSize={32} t={t} />
              {items.length > 1 && (
                <View style={[styles.badge, { backgroundColor: t.ink }]}>
                  <Ionicons name="star" size={10} color={t.onInk} />
                  <Text style={[styles.badgeText, { color: t.onInk }]}>Isha's pick</Text>
                </View>
              )}
            </View>
            <View style={styles.pickBody}>
              <View>
                <Text style={[styles.pickTitle, { color: t.text }]} numberOfLines={2}>
                  {pick.title}
                </Text>
                {!!detailLine(pick) && (
                  <Text style={[styles.detail, { color: t.muted }]} numberOfLines={1}>
                    {detailLine(pick)}
                  </Text>
                )}
              </View>
              <Evidence item={pick} t={t} />
              {!!pick.offer?.label && (
                <View
                  style={[
                    styles.offer,
                    { backgroundColor: t.isDark ? 'rgba(6,78,59,0.5)' : '#ecfdf5' },
                  ]}
                >
                  <Ionicons name="pricetag-outline" size={13} color={t.success} />
                  <Text style={[styles.offerText, { color: t.isDark ? '#6ee7b7' : '#065f46' }]}>
                    {pick.offer.label}
                  </Text>
                </View>
              )}
              <View style={styles.pickFoot}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Price item={pick} t={t} large />
                </View>
                <View style={[styles.view, { backgroundColor: t.ink }]}>
                  <Text style={[styles.viewText, { color: t.onInk }]}>View</Text>
                  <Ionicons name="chevron-forward" size={15} color={t.onInk} />
                </View>
              </View>
            </View>
          </Pressable>

          {rest.map((item, idx) => (
            <Pressable
              key={item.id || idx}
              onPress={() => open(item)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              style={({ pressed }) => [
                styles.alt,
                { borderColor: t.border, backgroundColor: pressed ? t.pressed : t.surface },
              ]}
            >
              <Thumb item={item} style={styles.altPhoto} iconSize={18} t={t} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.altTitle, { color: t.text }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.inline}>
                  <Price item={item} t={t} />
                  {!!detailLine(item) && (
                    <Text style={[styles.altDetail, { color: t.muted }]} numberOfLines={1}>
                      · {detailLine(item)}
                    </Text>
                  )}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={t.faint} />
            </Pressable>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screens: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  screenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 52,
  },
  screenTitle: { fontSize: 14.5, fontWeight: '600' },
  pick: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  pickPhoto: { width: '100%', height: 132 },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  pickBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 8 },
  pickTitle: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  detail: { fontSize: 12.5, marginTop: 2 },
  evidence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  evText: { fontSize: 12.5, lineHeight: 18 },
  offer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  offerText: { fontSize: 12.5, fontWeight: '500' },
  pickFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  view: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  viewText: { fontSize: 13.5, fontWeight: '600' },
  strike: { fontSize: 12, textDecorationLine: 'line-through' },
  suffix: { fontSize: 12 },
  alt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 8,
  },
  altPhoto: { width: 48, height: 48, borderRadius: 12 },
  altTitle: { fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  altDetail: { fontSize: 12, flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: 999, padding: 2 },
  segBtn: {
    height: 26,
    paddingHorizontal: 12,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: { fontSize: 12.5, fontWeight: '600' },
  table: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  th: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  thText: { fontSize: 11.5, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  colName: { flex: 1, minWidth: 0 },
  colPrice: { width: 84, alignItems: 'flex-end' },
  colTime: { width: 62 },
  colRating: { width: 44, textAlign: 'right' },
  td: { fontSize: 13 },
  tdSmall: { fontSize: 11 },
  tdName: { fontSize: 13, fontWeight: '600', lineHeight: 17 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  tag: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  tagText: { fontSize: 10.5, fontWeight: '700' },
});

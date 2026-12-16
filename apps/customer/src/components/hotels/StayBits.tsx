// Pieces the instant-booking screens share: what a rate includes and its
// cancellation terms, what the hotel itself collects, and long text that opens.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { inr, type HotelOption, type PayAtHotelItem } from '../../lib/hotels';
import { Fact, useHotelColors } from './HotelBits';

export const money = (amount: number, currency?: string | null) =>
  currency && currency !== 'INR' ? `${currency} ${Math.round(Number(amount) || 0).toLocaleString()}` : inr(amount);

/** A rate's meal, whether it can be cancelled, what comes with it, and offers. */
export function RateFacts({ option, limit = 5 }: { option: HotelOption; limit?: number }) {
  const extras = [...new Set([...(option.inclusions || []), ...(option.promotions || [])])].slice(0, limit);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <Fact icon="restaurant-outline" text={option.mealLabel} />
      {option.freeToCancel ? <Fact icon="checkmark" text="Free cancellation" tone="good" /> : option.refundable ? <Fact text="Partly refundable" /> : <Fact text="Non-refundable" tone="bad" />}
      {extras.map((x) => <Fact key={x} text={x} />)}
    </View>
  );
}

/** Charges the hotel collects itself at check-in: never part of our price. */
export function PayAtHotel({ items }: { items?: PayAtHotelItem[] | null }) {
  const c = useHotelColors();
  if (!items?.length) return null;
  return (
    <View style={{ backgroundColor: c.warnBg, borderRadius: 12, padding: 12 }}>
      <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: c.warn }}>To pay at the hotel</Text>
      {items.map((x, i) => (
        <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 5 }}>
          <Text style={{ flex: 1, fontSize: 13, color: c.warn, textTransform: 'capitalize' }}>{x.description || 'Hotel charge'}{x.room ? ` · room ${x.room}` : ''}</Text>
          <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: c.warn }}>{money(x.price, x.currency)}</Text>
        </View>
      ))}
      <Text style={{ fontSize: 12, color: c.warn, marginTop: 6 }}>Not in the price here. The hotel collects it at check-in.</Text>
    </View>
  );
}

/** A heading that opens its details; closed to start with. */
export function Fold({ title, children, open: start = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  const c = useHotelColors();
  const [open, setOpen] = useState(start);
  return (
    <View>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.fold}>
        <Text style={{ flex: 1, fontSize: 15, fontFamily: fonts.bold, color: c.text }}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.textSecondary} />
      </Pressable>
      {open ? <View style={{ paddingBottom: 12 }}>{children}</View> : null}
    </View>
  );
}

/** Lines of rules or facilities, each with a dot. */
export function Bullets({ lines, limit }: { lines: string[]; limit?: number }) {
  const c = useHotelColors();
  const [all, setAll] = useState(false);
  const shown = limit && !all ? lines.slice(0, limit) : lines;
  return (
    <View style={{ gap: 6 }}>
      {shown.map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted }}>•</Text>
          <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 19, color: c.textSecondary }}>{l}</Text>
        </View>
      ))}
      {limit && lines.length > limit ? (
        <Pressable onPress={() => setAll((x) => !x)} hitSlop={8} accessibilityRole="button">
          <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: c.text, marginTop: 4 }}>{all ? 'Show less' : `Show all ${lines.length}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fold: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 },
});

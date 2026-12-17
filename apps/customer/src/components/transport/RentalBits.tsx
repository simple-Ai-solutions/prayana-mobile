// Small pieces shared by the vehicle booking steps and the booking's own page.
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { borderRadius, colors, fontSize, fontWeight, spacing, useTheme } from '@prayana/shared-ui';
import { clock, priceLines, rupees, type PickupPoint, type PriceEstimate } from '../../lib/vehicles';

/** A row of times to tap, 7 am to 9 pm. */
export function TimeChips({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: string[];
  onChange: (t: string) => void;
}) {
  const { themeColors, brand } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={[s.label, { color: themeColors.text }]}>{label}</Text>
      {options.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {options.map((t) => {
            const on = t === value;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => onChange(t)}
                activeOpacity={0.7}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${label}, ${clock(t)}`}
                style={[
                  s.chip,
                  { backgroundColor: themeColors.surface, borderColor: themeColors.border },
                  on && { backgroundColor: brand[500], borderColor: brand[500] },
                ]}
              >
                <Text style={[s.chipText, { color: on ? '#fff' : themeColors.text }]}>{clock(t)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: themeColors.textSecondary }}>No times left today. Pick another day.</Text>
      )}
    </View>
  );
}

/** Where the vehicle is collected or returned: one tap per place, with its charge. */
export function PointPicker({ question, points, shop, value, onChange }: {
  question: string;
  points: PickupPoint[];
  /** Shown as a free choice only when every point has a charge. */
  shop: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const { themeColors, brand } = useTheme();
  const allCharged = points.every((p) => Number(p.deliveryCharge) > 0);
  const rows: PickupPoint[] = allCharged ? [{ _id: '', name: shop }, ...points] : points;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={[s.label, { color: themeColors.text }]}>{question}</Text>
      {rows.map((p) => {
        const id = String(p._id || '');
        const on = id === value;
        const charge = Number(p.deliveryCharge) || 0;
        return (
          <TouchableOpacity
            key={id || 'shop'}
            onPress={() => onChange(id)}
            activeOpacity={0.7}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[
              s.option,
              { backgroundColor: themeColors.surface, borderColor: on ? brand[500] : themeColors.border },
            ]}
          >
            <Ionicons
              name={p.isAirport ? 'airplane-outline' : p.isRailway ? 'train-outline' : 'location-outline'}
              size={18}
              color={on ? brand[500] : themeColors.textSecondary}
            />
            <View style={{ flex: 1 }}>
              <Text style={[s.optionTitle, { color: themeColors.text }]}>{p.name}</Text>
              {p.address ? <Text style={[s.small, { color: themeColors.textSecondary }]}>{p.address}</Text> : null}
            </View>
            <Text style={[s.small, { color: charge ? themeColors.text : colors.success, fontWeight: fontWeight.semibold }]}>
              {charge ? `+${rupees(charge)}` : 'Free'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** A line with an icon: where, when, who. */
export function InfoLine({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text?: string }) {
  const { themeColors } = useTheme();
  return (
    <View style={s.info}>
      <Ionicons name={icon} size={18} color={themeColors.textSecondary} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={[s.optionTitle, { color: themeColors.text }]}>{title}</Text>
        {text ? <Text style={[s.small, { color: themeColors.textSecondary }]}>{text}</Text> : null}
      </View>
    </View>
  );
}

/** The bill: the server's lines and the server's total. */
export function RentalBill({ price, total, totalLabel, deposit, depositNote }: {
  price: PriceEstimate | null | undefined;
  total: number;
  totalLabel: string;
  deposit?: number;
  depositNote?: string;
}) {
  const { themeColors } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {priceLines(price).map((l) => (
        <View key={l.label} style={s.billRow}>
          <Text style={{ fontSize: fontSize.sm, color: themeColors.textSecondary }}>{l.label}</Text>
          <Text style={{ fontSize: fontSize.sm, color: themeColors.text }}>{rupees(l.amount)}</Text>
        </View>
      ))}
      <View style={[s.billRow, s.billTotal, { borderTopColor: themeColors.border }]}>
        <Text style={[s.optionTitle, { color: themeColors.text }]}>{totalLabel}</Text>
        <Text style={{ fontSize: fontSize.lg, fontWeight: fontWeight.bold, color: themeColors.text }}>{rupees(total)}</Text>
      </View>
      {deposit ? (
        <Text style={[s.small, { color: themeColors.textSecondary }]}>
          {depositNote || `Plus a ${rupees(deposit)} refundable deposit, paid at the shop when you collect it.`}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  chip: { borderWidth: 1, borderRadius: borderRadius.full, paddingHorizontal: spacing.md, minHeight: 40, justifyContent: 'center' },
  chipText: { fontSize: fontSize.sm, fontWeight: fontWeight.medium },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md },
  optionTitle: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  small: { fontSize: fontSize.sm, lineHeight: 19 },
  info: { flexDirection: 'row', gap: spacing.md },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  billTotal: { borderTopWidth: 1, paddingTop: spacing.sm, marginTop: 2 },
});

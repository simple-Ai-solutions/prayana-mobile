// The seller's price, line by line (web components/monuments/QuoteBreakdown.jsx).
// Amounts are exactly what the seller's quote says; zero lines other than the
// tickets are left out.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme, fonts } from '@prayana/shared-ui';
import { quoteLines, money } from '../../lib/ondcCatalog';

type Props = { quote: any; names?: Record<string, string>; title?: string; cardBg: string; note?: string | null };

export function QuoteBreakdown({ quote, names = {}, title = "Seller's price", cardBg, note }: Props) {
  const { themeColors } = useTheme();
  if (!quote?.price) return null;
  const lines = quoteLines(quote, names);
  return (
    <View style={[s.card, { backgroundColor: cardBg }]}>
      <Text style={[s.title, { color: themeColors.text }]}>{title}</Text>
      {lines.map((l) => (
        <View key={l.key} style={s.row}>
          <Text style={[s.label, { color: themeColors.textSecondary }]}>{l.label}</Text>
          <Text style={[s.amount, { color: themeColors.text }]}>{money(l.amount)}</Text>
        </View>
      ))}
      <View style={[s.totalRow, { borderTopColor: themeColors.border }]}>
        <Text style={[s.totalLabel, { color: themeColors.text }]}>Total</Text>
        <Text style={[s.totalAmount, { color: themeColors.text }]}>{money(quote.price.value)}</Text>
      </View>
      {note ? <Text style={[s.note, { color: themeColors.textTertiary }]}>{note}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, marginTop: 14 },
  title: { fontSize: 16, fontFamily: fonts.extrabold, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  label: { flex: 1, fontSize: 14 },
  amount: { fontSize: 14, fontFamily: fonts.semibold },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  totalLabel: { fontSize: 16, fontFamily: fonts.extrabold },
  totalAmount: { fontSize: 18, fontFamily: fonts.extrabold },
  note: { fontSize: 12, marginTop: 8 },
});

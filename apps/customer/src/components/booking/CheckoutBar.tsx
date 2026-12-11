// Sticky checkout bar shared by monuments and holiday packages, in the checkout's visual language
// (app/activity/book/[id].tsx): the amount and a short line on the left, the
// one action on the right in the app's Book colour.
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';

type Props = {
  amount: string | null;
  line?: string | null;
  hint?: string | null;
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap | null;
  barBg: string;
};

export function CheckoutBar({ amount, line, hint, title, onPress, disabled, loading, icon = 'arrow-forward', barBg }: Props) {
  const { themeColors, isDarkMode } = useTheme();
  const bk = bookColors(isDarkMode);
  const insets = useSafeAreaInsets();
  const off = !!disabled || !!loading;
  return (
    <View style={[s.bar, { backgroundColor: barBg, borderTopColor: themeColors.border, paddingBottom: Math.max(12, insets.bottom + 6) }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {amount != null ? <Text style={[s.amount, { color: themeColors.text }]} numberOfLines={1}>{amount}</Text> : null}
        {line ? <Text style={[s.line, { color: themeColors.textSecondary }]} numberOfLines={1}>{line}</Text> : null}
        {hint ? <Text style={[s.hint, { color: themeColors.textTertiary }]} numberOfLines={1}>{hint}</Text> : null}
      </View>
      <TouchableOpacity
        onPress={onPress}
        disabled={off}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityState={{ disabled: off, busy: !!loading }}
        style={[s.btn, { backgroundColor: bk.bg }, disabled && !loading && { opacity: 0.4 }]}
      >
        {loading ? (
          <ActivityIndicator color={bk.fg} />
        ) : (
          <>
            <Text style={[s.btnText, { color: bk.fg }]} numberOfLines={1}>{title}</Text>
            {icon ? <Ionicons name={icon} size={17} color={bk.fg} /> : null}
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1 },
  amount: { fontSize: 20, fontFamily: fonts.extrabold },
  line: { fontSize: 13, fontFamily: fonts.semibold, marginTop: 1 },
  hint: { fontSize: 11.5, marginTop: 1 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 22, minHeight: 50, minWidth: 130, borderRadius: 999, justifyContent: 'center' },
  btnText: { fontSize: 16, fontFamily: fonts.bold },
});

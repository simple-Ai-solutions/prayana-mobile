// App-wide look for react-native-toast-message: a rounded card with an icon,
// instead of the library default (a white strip with a coloured left edge
// that sat over the screen header).
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ToastConfig, ToastConfigParams } from 'react-native-toast-message';

type Kind = 'success' | 'error' | 'info';

const LOOK: Record<Kind, { icon: keyof typeof Ionicons.glyphMap; tint: string; bg: string }> = {
  success: { icon: 'checkmark-circle', tint: '#16A34A', bg: '#F0FDF4' },
  error: { icon: 'alert-circle', tint: '#DC2626', bg: '#FEF2F2' },
  info: { icon: 'information-circle', tint: '#2563EB', bg: '#EFF6FF' },
};

function Card({ kind, text1, text2 }: { kind: Kind } & ToastConfigParams<unknown>) {
  const look = LOOK[kind];
  return (
    <View style={s.card} accessibilityRole="alert">
      <View style={[s.iconWrap, { backgroundColor: look.bg }]}>
        <Ionicons name={look.icon} size={22} color={look.tint} />
      </View>
      <View style={{ flex: 1 }}>
        {!!text1 && <Text style={s.title} numberOfLines={2}>{text1}</Text>}
        {!!text2 && <Text style={s.body} numberOfLines={3}>{text2}</Text>}
      </View>
    </View>
  );
}

export const toastConfig: ToastConfig = {
  success: (p) => <Card kind="success" {...p} />,
  error: (p) => <Card kind="error" {...p} />,
  info: (p) => <Card kind="info" {...p} />,
};

const s = StyleSheet.create({
  card: {
    width: '92%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  iconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: '#111827' },
  body: { fontSize: 13, lineHeight: 18, color: '#4B5563', marginTop: 2 },
});

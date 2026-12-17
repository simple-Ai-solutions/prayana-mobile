// Under each trip step, for a member the owner made a viewer: they can look,
// share and add expenses, but the plan itself is the owner's to change.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@prayana/shared-ui';
import { useCreateTripStore } from '@prayana/shared-stores';

export const useIsViewer = () => useCreateTripStore((s: any) => s.userRole === 'viewer');

export function ViewOnlyBanner() {
  const viewer = useIsViewer();
  const { isDarkMode } = useTheme();
  if (!viewer) return null;
  return (
    <View
      style={[s.bar, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#F4F4F5' }]}
      accessibilityRole="text"
      accessibilityLabel="View only. The trip's owner can change this plan; ask them to make you an editor."
    >
      <Ionicons name="eye-outline" size={16} color={isDarkMode ? '#FFFFFF' : '#111111'} />
      <Text style={[s.text, { color: isDarkMode ? '#FFFFFF' : '#111111' }]}>
        <Text style={s.bold}>View only. </Text>
        Ask the trip’s owner to make you an editor to change the plan.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  bold: { fontWeight: '800' },
});

// The home search bar. It sits under the hero and pins to the top of the
// page once the hero scrolls away, so search is one tap from anywhere on home.
//
// The hint cycles through things people actually book ("Search 'Kedarnath'",
// "Search 'bungee jumping'"…) to show the range in one line. The changing word
// is its own component, so only it re-renders as it turns over.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme } from '@prayana/shared-ui';
import { PressableScale } from '../ui/PressableScale';

const HINTS = ['Kedarnath', 'bungee jumping', 'Coorg weekend', 'Bali packages', 'Kodachadri trek', 'eSIM for Dubai'];
const STEP_MS = 2600;
const ACCENT = '#3FAE9C'; // the home teal (2026-12-12 look)

function RotatingHint({ color, still }: { color: string; still: boolean }) {
  const [i, setI] = useState(0);
  const anim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (still) return;
    const id = setInterval(() => {
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
        setI((n) => (n + 1) % HINTS.length);
        Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
      });
    }, STEP_MS);
    return () => clearInterval(id);
  }, [still, anim]);

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  return (
    <Animated.Text style={[styles.hintWord, { color, opacity: anim, transform: [{ translateY }] }]} numberOfLines={1}>
      ‘{HINTS[i]}’
    </Animated.Text>
  );
}

export function HomeSearchBar({ still = false }: { still?: boolean }) {
  const { themeColors, isDarkMode } = useTheme();
  const muted = isDarkMode ? '#9A9AA6' : '#71717A';
  return (
    // The page colour behind the bar, so content scrolling under it while it
    // is pinned doesn't show through the gaps around the pill.
    <View style={[styles.wrap, { backgroundColor: themeColors.background }]}>
      <PressableScale
        onPress={() => router.push('/search')}
        haptic={false}
        accessibilityRole="search"
        accessibilityLabel="Search treks, places and deals"
        style={[
          styles.bar,
          {
            backgroundColor: isDarkMode ? '#1A1A23' : '#FFFFFF',
            borderColor: isDarkMode ? 'rgba(255,255,255,0.10)' : 'rgba(17,24,39,0.10)',
          },
        ]}
      >
        <Ionicons name="search-outline" size={20} color={muted} />
        <View style={styles.hintRow}>
          <Text style={[styles.hintLead, { color: muted }]}>Search </Text>
          <RotatingHint color={themeColors.text} still={still} />
        </View>
        <View style={[styles.divider, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(17,24,39,0.1)' }]} />
        <Ionicons name="sparkles" size={18} color={ACCENT} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, borderWidth: 1,
    paddingLeft: 16, paddingRight: 16,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  hintRow: { flex: 1, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  hintLead: { fontSize: 14.5 },
  hintWord: { flexShrink: 1, fontSize: 14.5, fontWeight: '600' },
  divider: { width: 1, height: 22 },
});

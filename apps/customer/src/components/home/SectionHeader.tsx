// The one title style for every home section: a bold left-aligned heading and,
// when there's more to see, a quiet "See all" on the right. Keeping every
// section on this one header is what makes the home page read as one app.
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { SECTION_TITLE } from '../../lib/typeScale';

export const SECTION_PAD = 16;

export function SectionHeader({
  title, eyebrow, onSeeAll, align = 'left', color, live,
}: {
  /** A small pulsing red dot after the title, for a section that is live. */
  live?: boolean;
  title: string;
  /** Small coloured label above the title, for a section with its own theme. */
  eyebrow?: string;
  onSeeAll?: () => void;
  align?: 'left' | 'center';
  /** Title colour, for sections drawn on their own backdrop. */
  color?: string;
}) {
  const { themeColors } = useTheme();
  return (
    <View style={[styles.row, align === 'center' && styles.center]}>
      <View style={[styles.text, align === 'center' && { alignItems: 'center' }]}>
        {!!eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, { color: color ?? themeColors.text }, align === 'center' && { textAlign: 'center' }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {live ? <LiveDot /> : null}
        </View>
      </View>
      {onSeeAll && (
        <Pressable
          onPress={onSeeAll}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`See all ${title}`}
          style={({ pressed }) => [styles.seeAll, pressed && { opacity: 0.5 }]}
        >
          <Text style={[styles.seeAllText, { color: themeColors.textSecondary }]}>See all</Text>
          <Ionicons name="chevron-forward" size={15} color={themeColors.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

/** A red dot with a soft ring that breathes out, like a "live" badge. Still when
 *  the phone asks for reduced motion. */
function LiveDot() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!alive || still) return;
      loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }));
      loop.start();
    }).catch(() => {});
    return () => { alive = false; loop?.stop(); };
  }, [pulse]);
  return (
    <View style={styles.liveWrap} accessibilityLabel="Live">
      <Animated.View
        style={[styles.liveRing, {
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
        }]}
      />
      <View style={styles.liveDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  liveWrap: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  liveRing: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#E11D48' },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E11D48' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: SECTION_PAD,
    marginBottom: 16,
  },
  center: { justifyContent: 'center' },
  text: { flex: 1 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: '#D97706',
    marginBottom: 4,
  },
  title: SECTION_TITLE,
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 3, marginLeft: 12 },
  seeAllText: { fontSize: 14, fontFamily: fonts.semibold },
});

export default SectionHeader;

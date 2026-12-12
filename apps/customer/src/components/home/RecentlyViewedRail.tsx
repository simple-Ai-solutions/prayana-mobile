// "Continue where you left off" on home, near the bottom: the activities this phone opened last (stored
// on the device by the activity page), refreshed every time home comes back
// into view, so a trek you just looked at is waiting when you return. Hidden
// until there's history, so a first-time visitor sees nothing empty.
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useTheme, spacing, fonts } from '@prayana/shared-ui';
import { PressableScale } from '../ui/PressableScale';
import { SectionHeader } from './SectionHeader';
import { Rail, useRailPlayback } from './HomeRails';
import { HeartButton } from '../ui/HeartButton';
import { TWO_UP_W } from '../../lib/railLayout';
import { getRecentlyViewed, RecentActivity } from '../../lib/recentlyViewedActivities';
import { handOffPhoto } from '../../lib/photoHandoff';
import { normalizeImageUrl, sizedImageUrl } from '../../lib/imageUrl';

// A little wider than the photo rails' cards so the title has room; the
// next card still peeks in at the edge.
const CARD_W = Math.round(TWO_UP_W * 1.15);
const THUMB = 72;
const ACCENT = '#1F7A6C'; // home teal (2026-12-12)


/** Tidies ALL-CAPS names ("KODACHADRI TREK" → "Kodachadri Trek"). */
function cleanTitle(t: string) {
  const s = String(t || '').trim();
  return s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s;
}

/** "Viewed today", "Viewed yesterday", "Viewed 3 days ago". */
function viewedLabel(at?: number) {
  if (!at) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((start.getTime() - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return 'Viewed today';
  if (days === 1) return 'Viewed yesterday';
  if (days < 7) return `Viewed ${days} days ago`;
  return null;
}

export function RecentlyViewedRail() {
  const { themeColors, isDarkMode } = useTheme();
  const { scrollProps } = useRailPlayback(CARD_W, 12);
  const [items, setItems] = useState<RecentActivity[]>([]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getRecentlyViewed().then((list) => alive && setItems(list));
      return () => { alive = false; };
    }, []),
  );

  if (items.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title="Continue where you left off" />
      {/* Compact "pick up where you left off" cards: a small square photo,
          the save heart, then what it was, where, and a View details link.
          Lighter than the photo rails above, so it reads as history rather
          than another shelf to browse. */}
      <Rail scrollProps={scrollProps} contentContainerStyle={styles.row}>
        {items.map((a) => {
          const image = a.image ? normalizeImageUrl(a.image) || a.image : null;
          const seen = viewedLabel(a.viewedAt);
          const open = () => {
            handOffPhoto(a.id, image ? sizedImageUrl(image, CARD_W) : null);
            router.push(`/activity/${a.id}` as any);
          };
          return (
            <PressableScale
              key={a.id}
              onPress={open}
              accessibilityRole="link"
              accessibilityLabel={[cleanTitle(a.title), a.city, seen].filter(Boolean).join(', ')}
              wrapperStyle={{ width: CARD_W }}
              style={[
                styles.card,
                {
                  backgroundColor: isDarkMode ? '#141B26' : '#FFFFFF',
                  borderColor: isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(17,24,39,0.1)',
                },
              ]}
            >
              <View style={styles.top}>
                <View style={[styles.thumb, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
                  {!!image && (
                    <Image source={{ uri: sizedImageUrl(image, THUMB) }} style={StyleSheet.absoluteFill}
                      contentFit="cover" transition={200} cachePolicy="memory-disk" />
                  )}
                </View>
                <HeartButton id={String(a.id)} plain size={20} color={themeColors.text} />
              </View>
              <Text style={[styles.title, { color: themeColors.text }]} numberOfLines={1}>{cleanTitle(a.title)}</Text>
              <Text style={[styles.meta, { color: themeColors.textSecondary }]} numberOfLines={1}>
                {a.city || seen || ' '}
              </Text>
              <View style={styles.link}>
                <Text style={styles.linkText}>View details</Text>
                <Ionicons name="chevron-forward" size={14} color={ACCENT} />
              </View>
            </PressableScale>
          );
        })}
      </Rail>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 36, paddingBottom: 4 },
  row: { paddingHorizontal: spacing.lg, gap: 12 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 10, overflow: 'hidden' },
  title: { fontSize: 15, fontFamily: fonts.bold, letterSpacing: -0.2 },
  meta: { fontSize: 13, marginTop: 3 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 12 },
  linkText: { color: ACCENT, fontSize: 14, fontFamily: fonts.bold },
});

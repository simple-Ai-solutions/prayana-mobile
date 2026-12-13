// "Next group departures": a thin row of real fixed-date trips — photo, the
// date on it, the trip's short name and the per-person price for that date —
// so the first screens of home give a reason to book today. Same data as the
// Holidays page's Group tours tab (only packages with a bookable upcoming
// date). It shows nothing until there are at least two.
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { holidayPackagesAPI } from '@prayana/shared-services';
import { retryOnce } from '../../lib/retryOnce';
import { sizedImageUrl } from '../../lib/imageUrl';
import { indiaDay } from '../../lib/packageTrip';
import { MONTH, inr, photoKey, photosOf, priceOf, shortTitle, upcomingDepartures } from '../../lib/darshana';
import { PressableScale } from '../ui/PressableScale';
import { SectionHeader, SECTION_PAD } from './SectionHeader';

const W = 168;
const PHOTO_H = 108;

type Item = { id: string; title: string; photo?: string; date: string; dateISO: string; price?: number };

export function DeparturesRow() {
  const { themeColors, isDarkMode } = useTheme();
  const [pkgs, setPkgs] = useState<any[] | null>(null);

  useEffect(() => {
    let alive = true;
    retryOnce(() => holidayPackagesAPI.search({ hasDepartures: true, limit: 60, view: 'card' } as any))
      .then((res: any) => {
        const list = res?.data?.packages || res?.packages || res?.data || [];
        if (alive) setPkgs(Array.isArray(list) ? list : []);
      })
      .catch(() => alive && setPkgs([]));
    return () => { alive = false; };
  }, []);

  // Soonest first, one card per trip, and no two cards on the same photo.
  const items = useMemo<Item[]>(() => {
    if (!pkgs) return [];
    const used = new Set<string>();
    return pkgs
      .map((p) => ({ p, dep: upcomingDepartures(p)[0] }))
      .filter((x) => x.dep)
      .sort((a, b) => new Date(a.dep.startDate).getTime() - new Date(b.dep.startDate).getTime())
      .map(({ p, dep }) => {
        const photo = photosOf(p).find((u) => !used.has(photoKey(u)));
        if (photo) used.add(photoKey(photo));
        const d = new Date(dep.startDate);
        return {
          id: String(p._id),
          title: shortTitle(p.title),
          photo,
          date: `${d.getDate()} ${MONTH[d.getMonth()]}`,
          dateISO: indiaDay(dep.startDate),
          price: priceOf(dep, p),
        };
      })
      .slice(0, 8);
  }, [pkgs]);

  if (!pkgs || items.length < 2) return null;
  const cardBg = isDarkMode ? '#15191C' : '#FFFFFF';
  const line = isDarkMode ? 'rgba(255,255,255,0.07)' : 'rgba(17,24,39,0.06)';

  return (
    <View style={s.section}>
      <SectionHeader title="Next group departures" onSeeAll={() => router.push('/packages?tab=departures' as any)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        {items.map((it) => (
          <PressableScale
            key={it.id}
            scaleTo={0.96}
            onPress={() => router.push({ pathname: `/packages/${encodeURIComponent(it.id)}`, params: { date: it.dateISO } } as any)}
            style={[s.card, { backgroundColor: cardBg, borderColor: line }]}
            accessibilityRole="link"
            accessibilityLabel={`${it.title}, departs ${it.date}${it.price ? `, ${inr(it.price)} per person` : ''}`}
          >
            <View style={[s.photo, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
              {it.photo ? (
                <Image source={{ uri: sizedImageUrl(it.photo, W * 2) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />
              ) : null}
              <View style={s.datePill}>
                <Text style={s.dateText}>{it.date}</Text>
              </View>
            </View>
            <View style={s.body}>
              <Text style={[s.title, { color: themeColors.text }]} numberOfLines={2}>{it.title}</Text>
              {it.price ? (
                <Text style={[s.price, { color: themeColors.text }]}>
                  {inr(it.price)}<Text style={[s.per, { color: themeColors.textSecondary }]}> /person</Text>
                </Text>
              ) : null}
            </View>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  section: { paddingTop: 28 },
  row: { paddingHorizontal: SECTION_PAD, gap: 12, paddingBottom: 6 },
  card: {
    width: W, borderRadius: 20, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  photo: { height: PHOTO_H, overflow: 'hidden' },
  datePill: {
    position: 'absolute', left: 8, top: 8, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999,
    paddingHorizontal: 9, paddingVertical: 4,
  },
  dateText: { color: '#163A35', fontSize: 11.5, fontFamily: fonts.extrabold },
  body: { padding: 10, gap: 4, minHeight: 74, justifyContent: 'space-between' },
  title: { fontSize: 13.5, lineHeight: 17, fontFamily: fonts.bold },
  price: { fontSize: 14.5, fontFamily: fonts.extrabold },
  per: { fontSize: 11.5, fontFamily: fonts.medium },
});

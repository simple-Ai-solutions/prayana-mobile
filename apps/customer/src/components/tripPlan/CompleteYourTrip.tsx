// Book the trip from its plan: our holiday packages and things to do for the
// place (real listings and the prices they list at), a cab, and an eSIM when
// it's abroad. The website's CompleteYourTrip.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { sizedImageUrl } from '../../lib/imageUrl';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { holidayPackagesAPI, activityMarketplaceAPI } from '@prayana/shared-services';
import { packageItems, activityItems, type BookItem } from '../../lib/bookSearch';
import type { PlanColors } from './colors';

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function CompleteYourTrip({ c, destination, countryCode }: { c: PlanColors; destination: string; countryCode: string | null }) {
  const [packages, setPackages] = useState<BookItem[]>([]);
  const [things, setThings] = useState<BookItem[]>([]);
  const place = destination.split(',')[0].trim();

  useEffect(() => {
    let alive = true;
    if (!place) return;
    (holidayPackagesAPI as any)
      .search({ q: place, limit: 8 })
      .then((r: any) => alive && setPackages(packageItems(r, place).slice(0, 6)))
      .catch(() => {});
    (activityMarketplaceAPI as any)
      .searchActivities({ query: place, limit: 8 })
      .then((r: any) => alive && setThings(activityItems(r).slice(0, 6)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [place]);

  const abroad = !!countryCode && countryCode !== 'IN';

  const Rail = ({ title, items, seeAll }: { title: string; items: BookItem[]; seeAll: () => void }) =>
    items.length ? (
      <View style={{ marginTop: 16 }}>
        <View style={s.railHead}>
          <Text style={[s.railTitle, { color: c.ink }]}>{title}</Text>
          <Pressable onPress={seeAll} accessibilityRole="button" hitSlop={8}>
            <Text style={[s.seeAll, { color: c.muted }]}>See all ›</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }}>
          {items.map((it) => (
            <Pressable key={it.id} onPress={() => router.push(it.href as any)} accessibilityRole="button" accessibilityLabel={it.title} style={[s.card, { borderColor: c.line, backgroundColor: c.card }]}>
              {it.image ? <Image source={{ uri: sizedImageUrl(it.image, 160) }} style={[s.img, { backgroundColor: c.soft }]} contentFit="cover" transition={150} cachePolicy="memory-disk" /> : <View style={[s.img, { backgroundColor: c.soft }]} />}
              <View style={s.cardBody}>
                <Text style={[s.cardTitle, { color: c.ink }]} numberOfLines={2}>{it.title}</Text>
                {!!it.sub && <Text style={[s.cardSub, { color: c.muted }]} numberOfLines={1}>{it.sub}</Text>}
                {it.price ? <Text style={[s.price, { color: c.ink }]}>from {rupees(it.price)}</Text> : null}
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    ) : null;

  return (
    <View style={s.wrap}>
      <Text style={[s.h2, { color: c.ink }]}>Book this trip</Text>
      <Text style={[s.lede, { color: c.muted }]}>Packages, tickets and rides for {place} on Prayana.</Text>

      <View style={s.quickRow}>
        <Pressable onPress={() => router.push({ pathname: '/packages', params: { q: place } } as any)} accessibilityRole="button" style={[s.quick, { borderColor: c.line }]}>
          <Ionicons name="gift-outline" size={20} color={c.ink} />
          <Text style={[s.quickText, { color: c.ink }]}>Holidays</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/global-experiences', params: { q: place } } as any)} accessibilityRole="button" style={[s.quick, { borderColor: c.line }]}>
          <Ionicons name="ticket-outline" size={20} color={c.ink} />
          <Text style={[s.quickText, { color: c.ink }]}>Things to do</Text>
        </Pressable>
        {abroad ? (
          <Pressable onPress={() => router.push(`/esim/${countryCode}` as any)} accessibilityRole="button" style={[s.quick, { borderColor: c.line }]}>
            <Ionicons name="cellular-outline" size={20} color={c.ink} />
            <Text style={[s.quickText, { color: c.ink }]}>eSIM</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.push('/outstation-cabs' as any)} accessibilityRole="button" style={[s.quick, { borderColor: c.line }]}>
            <Ionicons name="car-outline" size={20} color={c.ink} />
            <Text style={[s.quickText, { color: c.ink }]}>Cabs</Text>
          </Pressable>
        )}
      </View>

      <Rail title={`Holiday packages`} items={packages} seeAll={() => router.push({ pathname: '/packages', params: { q: place } } as any)} />
      <Rail title={`Things to do`} items={things} seeAll={() => router.push({ pathname: '/global-experiences', params: { q: place } } as any)} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginTop: 32 },
  h2: { fontFamily: fonts.extrabold, fontSize: 20 },
  lede: { fontFamily: fonts.medium, fontSize: 13.5, marginTop: 4 },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  quick: { flex: 1, height: 70, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 5 },
  quickText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  railHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
  railTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  seeAll: { fontFamily: fonts.semibold, fontSize: 13 },
  card: { width: 200, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  img: { width: '100%', height: 110 },
  cardBody: { padding: 10, gap: 3 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 18 },
  cardSub: { fontFamily: fonts.medium, fontSize: 12 },
  price: { fontFamily: fonts.extrabold, fontSize: 14, marginTop: 2 },
});

// One yatra as a full-width row: photo, length and group-date tags, a short
// title with the route under it (so the five "Varanasi Pilgrimage" packages
// read differently), what's included, and the price checkout will charge.
// Used by the Divya Darshana home ("More yatras") and All Yatras.
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { normalizeImageUrl } from '../../lib/imageUrl';
import {
  MONTH, fromPriceOf, inclusionsOf, inr, isGroupTour, nightsDays, routeOf, shortTitle,
  upcomingDepartures, type PackagePerk,
} from '../../lib/darshana';
import { useDDPalette, type DDPalette } from '../../lib/darshanaTheme';

const PERK_ICON: Record<PackagePerk, keyof typeof Ionicons.glyphMap> = {
  Camping: 'bonfire-outline', Stay: 'bed-outline', Meals: 'restaurant-outline',
  Transfers: 'bus-outline', Guide: 'person-outline', Sightseeing: 'camera-outline',
};

export function YatraRow({ pkg, photo, onPress }: { pkg: any; photo?: string; onPress: () => void }) {
  const next = isGroupTour(pkg) ? upcomingDepartures(pkg)[0] : undefined;
  const nextLabel = next ? (() => { const d = new Date(next.startDate); return `${d.getDate()} ${MONTH[d.getMonth()]}`; })() : null;
  const price = fromPriceOf(pkg);
  const perks = inclusionsOf(pkg).slice(0, 3);
  const route = routeOf(pkg);
  const title = shortTitle(pkg.title);
  const C = useDDPalette();
  const s = useMemo(() => makeStyles(C), [C]);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.row, { opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${nightsDays(pkg)}${price ? `, from ${inr(price)} per person` : ''}`}
    >
      <View style={s.img}>
        {photo ? (
          <Image source={{ uri: normalizeImageUrl(photo) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={pkg._id} />
        ) : (
          <View style={[StyleSheet.absoluteFill, s.imgEmpty]}><Ionicons name="flower-outline" size={24} color={C.SAFFRON} /></View>
        )}
      </View>
      <View style={s.body}>
        <View style={s.tags}>
          {nightsDays(pkg) ? <View style={s.dur}><Text style={s.durText}>{nightsDays(pkg)}</Text></View> : null}
          {nextLabel ? (
            <View style={s.group}>
              <Ionicons name="people" size={11} color={C.ON_SOLID} />
              <Text style={s.groupText}>Group · {nextLabel}</Text>
            </View>
          ) : null}
        </View>
        <Text style={s.title} numberOfLines={2}>{title}</Text>
        {route && !title.toLowerCase().includes(route.toLowerCase()) ? <Text style={s.route} numberOfLines={1}>{route}</Text> : null}
        {perks.length ? (
          <View style={s.perks}>
            {perks.map((k) => (
              <View key={k} style={s.perk}>
                <Ionicons name={PERK_ICON[k]} size={12} color={C.MUTED} />
                <Text style={s.perkText}>{k}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={s.priceRow}>
          {price ? <Text style={s.price}>from {inr(price)}<Text style={s.per}> / person</Text></Text> : <Text style={s.per}>Price on request</Text>}
          <Ionicons name="chevron-forward" size={18} color={C.MUTED} />
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (C: DDPalette) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, backgroundColor: C.CARD, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: C.SAND },
  img: { width: 104, height: 128, borderRadius: 14, overflow: 'hidden', backgroundColor: C.SAND },
  imgEmpty: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 4, paddingVertical: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dur: { backgroundColor: C.PEACH, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 },
  durText: { fontSize: 11, color: C.RUST, fontFamily: fonts.extrabold },
  group: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.SOLID, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 },
  groupText: { fontSize: 11, color: C.ON_SOLID, fontFamily: fonts.bold },
  title: { fontSize: 15, lineHeight: 19, color: C.INK, fontFamily: fonts.extrabold },
  route: { fontSize: 12, color: C.MUTED, fontFamily: fonts.medium },
  perks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  perkText: { fontSize: 11.5, color: C.MUTED, fontFamily: fonts.semibold },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' },
  price: { fontSize: 15, color: C.INK, fontFamily: fonts.extrabold },
  per: { fontSize: 12, color: C.MUTED, fontFamily: fonts.medium },
});

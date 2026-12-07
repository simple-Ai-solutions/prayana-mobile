// The trek rail's poster card, ported from the web's
// components/activities/TrekPosterClassic.jsx: a tall poster with the trek's
// name set big in yellow block capitals, a one-line strap, and a glass strip
// of what the price includes; beneath it a plain block with when it runs,
// the title, where it is and the price. No operator name — the card sells the
// experience.
//
// The commissioned clip plays over the poster on Wi-Fi only.
import React from 'react';
import { CARD_TITLE } from '../../lib/typeScale';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { PressableScale } from '../ui/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { HeartButton } from '../ui/HeartButton';
import { TicketTear } from '../ui/TicketTear';
import { seatsBadge, useSeats } from '../../lib/seats';
import { handOffPhoto } from '../../lib/photoHandoff';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowRight, Bus, CalendarDays, Camera, Coffee, FileCheck2, HeartPulse, MapPin, Tent,
  UserRound, UtensilsCrossed,
} from 'lucide-react-native';
import { useTheme, fonts } from '@prayana/shared-ui';
import { trekArtFor, trekLocalArt } from '../../lib/trekArt';
import { coverPhotoFor } from '../../lib/coverPhotos';
import { normalizeImageUrl, sizedImageUrl } from '../../lib/imageUrl';
import { Dimensions } from 'react-native';
import { RAIL_GAP, RAIL_PAD, TWO_UP_W } from '../../lib/railLayout';
import {
  displayTitle, hashOf, inclusions, isTrekking, posterName, regionOf, scheduleLine, strapFor,
  type Inclusion,
} from '../../lib/trekPoster';

export const POSTER_CARD_W = TWO_UP_W;
// The width the poster's type was designed at (half the screen); a card of any
// other width scales its name from here, so the type keeps its proportions.
const DESIGN_W = Math.floor((Dimensions.get('window').width - RAIL_PAD * 2 - RAIL_GAP) / 2);
const ORANGE = '#EA580C'; // the web's brand-600

const PERK_ICONS: Record<Inclusion, React.ComponentType<any>> = {
  Travel: Bus, Guide: UserRound, Permits: FileCheck2, Food: UtensilsCrossed, Stay: Tent,
  'First aid': HeartPulse, Photos: Camera, Tea: Coffee,
};

const inr = (n: number) => Math.round(n).toLocaleString('en-IN');

const primaryImage = (images?: any[]): string | undefined => {
  const list = (Array.isArray(images) ? images : []).filter((i) => i?.url);
  const pick = list.find((i) => i.isPrimary) || list[0];
  return pick?.url ? normalizeImageUrl(pick.url) : undefined;
};

/** "Today", "Tomorrow", or "Fri, 20 Nov". */
function nextLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function TrekPosterCard({ activity, video, onPress, width = POSTER_CARD_W }: {
  activity: any;
  /** The playing clip, when there is one to play now; the rail decides. */
  video?: React.ReactNode;
  onPress: () => void;
  /** Card width; the poster keeps its 4:5 shape. Defaults to the two-up size. */
  width?: number;
}) {
  const { isDarkMode, themeColors } = useTheme();
  const trek = isTrekking(activity);
  const seed = hashOf(String(activity._id || activity.title || ''));
  const art = trek ? trekArtFor(activity) : null;
  const imageUrl = art?.poster || coverPhotoFor(activity) || primaryImage(activity.images);
  // A bundled rich still, for treks without commissioned art.
  const localArt = trek && !art?.poster ? trekLocalArt(activity) : null;

  const price = activity.platformSellingPrice || activity.pricing?.basePrice || 0;
  const hasDiscount = activity.platformDiscountPercent > 0 && activity.platformMRP > price;
  const perLabel = activity.pricing?.priceType === 'per_group' ? 'per group' : 'per person';
  const durationLabel = activity.duration?.label
    || (activity.duration?.value ? `${activity.duration.value} ${activity.duration.unit || 'days'}` : null);
  const region = regionOf(activity, trek);
  const title = displayTitle(activity.title, trek ? region : null);
  // The next real departure ("Fri, 20 Nov"), else the weekly pattern.
  const nextDate: string | null = Array.isArray(activity.upcomingDates) ? activity.upcomingDates[0] || null : null;
  const when = nextDate ? [nextLabel(nextDate), durationLabel].filter(Boolean).join(' · ') : scheduleLine(activity, durationLabel);
  const badge = seatsBadge(useSeats(activity?._id ? String(activity._id) : null, nextDate));
  const { name, kind } = posterName(activity.title, trek);
  const perks = inclusions(activity);
  // The web scales the name up 1.25× tall; sized here so the longest names fit,
  // then grown with the card so a wider poster keeps the same proportions.
  // Stepped by length so a long name never splits mid-word ("CHIKMAGALU/R").
  const base = name.length > 18 ? 14 : name.length > 12 ? 16 : name.length > 8 ? 19 : 22;
  const nameSize = Math.round(base * (width / DESIGN_W));
  // A one-word name stays on one line and shrinks to fit rather than breaking.
  const nameLines = /\s/.test(name.trim()) ? 2 : 1;

  return (
    <PressableScale
      onPress={() => { handOffPhoto(activity?._id, imageUrl ? sizedImageUrl(imageUrl, width) : null); onPress(); }}
      style={() => [
        styles.card,
        { width },
        isDarkMode && styles.cardDark,
      ]}
      accessibilityRole="link"
      accessibilityLabel={[title, region, when].filter(Boolean).join(', ')}
    >
      {/* ── The poster ─────────────────────────────────────────────── */}
      <View style={[styles.poster, { height: width /* square: about a fifth shorter than the old 5:4 */ }]}>
        {localArt || imageUrl ? (
          <Image
            source={localArt ?? { uri: sizedImageUrl(imageUrl!, width) }}
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
            transition={250}
            cachePolicy="memory-disk"
          />
        ) : (
          <LinearGradient colors={['#374151', '#111827']} style={StyleSheet.absoluteFill} />
        )}
        {video}

        {/* Top and bottom washes so white and yellow type hold on any
            photo, while the middle of the picture stays clear. */}
        <LinearGradient
          colors={['rgba(0,0,0,0.72)', 'rgba(0,0,0,0.38)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']}
          locations={[0, 0.26, 0.46, 0.62, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        {!!activity?._id && <HeartButton id={String(activity._id)} style={styles.heart} />}
        {/* Just above the perks strip, so it reads with the price info. */}
        {!!badge && (
          <View style={styles.seatsWrap} pointerEvents="none">
            <View style={[styles.seats, badge.tone === 'gone' ? styles.seatsGone : badge.tone === 'warm' ? styles.seatsWarm : styles.seatsHot]}>
              <Ionicons name={badge.tone === 'gone' ? 'close-circle' : 'flame'} size={11} color="#fff" />
              <Text style={styles.seatsText}>{badge.text}</Text>
            </View>
          </View>
        )}

        <View style={styles.head}>
          {!!kind && <Text style={styles.kind}>{kind.toUpperCase()}</Text>}
          <Text
            style={[styles.name, { fontSize: nameSize, lineHeight: Math.round(nameSize * 1.05) }]}
            numberOfLines={nameLines}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {name.toUpperCase()}
          </Text>
          <View style={styles.strapPill}>
            <Text style={styles.strap} numberOfLines={1}>{strapFor(activity, trek, seed)}</Text>
          </View>
        </View>

        {perks.length > 0 && (
          <View style={styles.perkWrap}>
            <View style={styles.perkStrip}>
              {perks.map((label, k) => {
                const Icon = PERK_ICONS[label];
                return (
                  <View key={label} style={[styles.perk, k > 0 && styles.perkDivider]}>
                    <Icon size={15} color="#fff" strokeWidth={1.6} />
                    <Text style={styles.perkText}>{label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {/* ── Boarding pass: the torn edge, then the stub ──────────────── */}
      <TicketTear pageColor={themeColors.background} lineColor={isDarkMode ? 'rgba(255,255,255,0.18)' : undefined} />
      <View style={styles.facts}>
        {!!when && (
          <View style={styles.whenRow}>
            <CalendarDays size={14} color={isDarkMode ? '#FB923C' : ORANGE} />
            <Text style={[styles.when, isDarkMode && { color: '#FB923C' }]} numberOfLines={1}>
              {when.toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={[styles.title, isDarkMode && { color: '#fff' }]} numberOfLines={1}>{title}</Text>
        {!!region && (
          <View style={styles.regionRow}>
            <MapPin size={14} color="#6B7280" />
            <Text style={styles.region} numberOfLines={1}>{region}</Text>
          </View>
        )}
        {price > 0 && (
          <View style={styles.priceRow}>
            <View style={{ flexShrink: 1 }}>
              {hasDiscount && (
                <Text style={styles.mrp}>
                  <Text style={styles.strike}>₹{inr(activity.platformMRP)}</Text>
                  <Text style={styles.off}>  {Math.round(activity.platformDiscountPercent)}% off</Text>
                </Text>
              )}
              <Text numberOfLines={1}>
                <Text style={[styles.price, isDarkMode && { color: '#fff' }]}>₹{inr(price)}</Text>
              </Text>
            </View>
            <View style={styles.view} accessibilityElementsHidden>
              <ArrowRight size={16} color="#fff" strokeWidth={2.4} />
            </View>
          </View>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  heart: { position: 'absolute', top: 10, right: 10, zIndex: 3 },
  seatsWrap: { position: 'absolute', left: 0, right: 0, bottom: 58, alignItems: 'center', zIndex: 3 },
  seats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  seatsHot: { backgroundColor: '#E11D48' },
  seatsWarm: { backgroundColor: '#EA580C' },
  seatsGone: { backgroundColor: 'rgba(17,24,39,0.85)' },
  seatsText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.2 },
  card: {
    borderRadius: 22, overflow: 'hidden', backgroundColor: '#fff',
    borderWidth: 1, borderColor: 'rgba(229,231,235,0.8)',
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cardDark: { backgroundColor: '#111827', borderColor: '#1F2937' },
  poster: { overflow: 'hidden', backgroundColor: '#111827' },

  head: { position: 'absolute', top: 14, left: 10, right: 10, alignItems: 'center' },
  kind: {
    color: 'rgba(255,255,255,0.9)', fontSize: 10, fontWeight: '700', letterSpacing: 2.2,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 },
  },
  name: {
    // Anton is a tall condensed poster face, so the name no longer needs the
    // stretched heavy system font it used to fake that look.
    marginTop: 4, color: '#FFE135', fontFamily: fonts.display, letterSpacing: 0.4, textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 1, textShadowOffset: { width: 0, height: 3 },
  },
  strapPill: { marginTop: 10, maxWidth: '100%', borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 10, paddingVertical: 4 },
  strap: { color: 'rgba(255,255,255,0.95)', fontSize: 9.5, fontWeight: '600' },

  perkWrap: { position: 'absolute', left: 6, right: 6, bottom: 8, alignItems: 'center' },
  perkStrip: { flexDirection: 'row', borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 3, paddingVertical: 5 },
  perk: { alignItems: 'center', gap: 2, paddingHorizontal: 5 },
  perkDivider: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.3)' },
  perkText: { color: '#fff', fontSize: 9, fontWeight: '600' },

  facts: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  when: { flexShrink: 1, color: ORANGE, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.5 },
  title: { ...CARD_TITLE, marginTop: 4, color: '#111827' },
  regionRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 4 },
  region: { flexShrink: 1, color: '#6B7280', fontSize: 12 },
  priceRow: { marginTop: 12, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  mrp: { marginBottom: 2, fontSize: 11, color: '#9CA3AF' },
  strike: { textDecorationLine: 'line-through' },
  off: { fontWeight: '700', color: ORANGE },
  price: { color: '#111827', fontSize: 16, fontWeight: '800', letterSpacing: -0.4 },
  per: { color: '#6B7280', fontSize: 11 },
  view: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#f97316',
  },
  viewText: { color: '#fff', fontSize: 11.5, fontWeight: '600' },
});

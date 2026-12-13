// The home category grid: everything we sell, two rows of four tiles, each a
// soft category-coloured square with its 3D icon and the name underneath.
// It replaces the row of four pastel cards, which left treks, hotels,
// monuments and cabs without a way in from home.
//
// Four of the eight have no 3D icon yet (trek, hotels, monuments, cabs); they
// show an emoji in its place. Drop the PNG into assets/hero-icons/cutout and
// set `icon` on the tile to switch it over.
import React from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTheme, fonts } from '@prayana/shared-ui';
import { PressableScale } from '../ui/PressableScale';

type Tile = {
  id: string;
  label: string;
  route: string;
  icon?: ImageSourcePropType;
  /** Stand-in until the tile has its 3D icon. */
  emoji?: string;
  badge?: string;
  light: [string, string];
  dark: [string, string];
};

const TILES: Tile[] = [
  // Row 1: what people come for. Holidays sits in row 2; Bus is still
  // "soon", so it is last.
  { id: 'treks', label: 'Treks', route: '/experiences/trekking', emoji: '🏔️',
    light: ['#E8F7EE', '#CDEFD9'], dark: ['#123222', '#0B2016'] },
  // Things to do opens the "All categories" panel, as the old home card did;
  // each category there (Adventure, Water sports...) opens its own page.
  { id: 'things', label: 'Things to do', route: '/activities',
    icon: require('../../../assets/hero-icons/cutout/activities.png'),
    light: ['#FFF4E0', '#FDE4BA'], dark: ['#33250F', '#21180A'] },
  { id: 'divya', label: 'Yatras', route: '/divya-darshana',
    icon: require('../../../assets/hero-icons/cutout/divya-darshana.png'),
    light: ['#FFF0DF', '#FCDDBA'], dark: ['#36200E', '#231508'] },
  { id: 'monuments', label: 'Monuments', route: '/monuments', emoji: '🏛️',
    light: ['#FDE9EC', '#F9D0D7'], dark: ['#34141B', '#230D12'] },
  { id: 'esim', label: 'eSIM', route: '/esim',
    icon: require('../../../assets/hero-icons/cutout/esim.png'),
    light: ['#F1EBFE', '#E0D3FD'], dark: ['#22183A', '#171028'] },
  { id: 'cabs', label: 'Cabs', route: '/outstation-cabs', emoji: '🚕',
    light: ['#FFF9DB', '#FDEFAF'], dark: ['#302A10', '#211D0B'] },
  { id: 'holidays', label: 'Holidays', route: '/packages', badge: 'DEALS',
    icon: require('../../../assets/hero-icons/cutout/holiday-packages.png'),
    light: ['#E6F1FD', '#CFE3FB'], dark: ['#12243B', '#0B1828'] },
  // Bus tickets aren't on sale yet, so the tile says so and opens a page that
  // points to cabs and rentals. (Hotels has its own big card above the grid.)
  { id: 'bus', label: 'Bus', route: '/bus', emoji: '🚌', badge: 'SOON',
    light: ['#E2F6F5', '#C6EEEA'], dark: ['#0F2E2C', '#0A1F1E'] },
];

const COLS = 4;
const PAD = 16; // page edge to the card
const INNER = 10; // card edge to the first circle
const BORDER = 1; // the card's hairline border, on each side

export function CategoryGrid({ onOpenCategories }: { onOpenCategories?: () => void } = {}) {
  const { themeColors, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  // Everything we sell in one white card: a round soft-coloured circle per
  // line with its 3D icon, the name underneath (2026-12-12 home redesign).
  // Each tile is a quarter of the row ('25%'), so four always fit; cellW only
  // sizes the circle. (Fixed pixel widths left out the border and wrapped the
  // fourth tile on 360dp phones.)
  const cellW = Math.floor((width - PAD * 2 - INNER * 2 - BORDER * 2) / COLS);
  const circle = Math.min(64, Math.round(cellW * 0.74));
  const iconSize = Math.round(circle * 0.78);
  const cardBg = isDarkMode ? '#15191C' : '#FFFFFF';

  return (
    <View
      style={[styles.card, { backgroundColor: cardBg, borderColor: isDarkMode ? 'rgba(255,255,255,0.07)' : 'rgba(17,24,39,0.05)' }]}
      accessibilityRole="menu"
    >
      {TILES.map((t) => (
        <PressableScale
          key={t.id}
          scaleTo={0.92}
          onPress={() => (t.id === 'things' && onOpenCategories ? onOpenCategories() : router.push(t.route as any))}
          wrapperStyle={{ width: `${100 / COLS}%`, alignItems: 'center' }}
          accessibilityRole="button"
          accessibilityLabel={t.label}
        >
          <LinearGradient
            colors={isDarkMode ? t.dark : t.light}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.circle, { width: circle, height: circle, borderRadius: circle / 2 }]}
          >
            {t.icon ? (
              <Image source={t.icon} style={{ width: iconSize, height: iconSize }} resizeMode="contain" />
            ) : (
              <Text style={{ fontSize: Math.round(circle * 0.46), lineHeight: Math.round(circle * 0.6) }}>{t.emoji}</Text>
            )}
          </LinearGradient>
          {!!t.badge && (
            <View style={[styles.badge, { borderColor: cardBg }, t.badge === 'SOON' && styles.badgeSoon]}>
              <Text style={styles.badgeText}>{t.badge}</Text>
            </View>
          )}
          <Text style={[styles.label, { color: themeColors.text }]} numberOfLines={1}>{t.label}</Text>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', flexWrap: 'wrap', rowGap: 16,
    marginHorizontal: PAD, marginTop: 14, paddingHorizontal: INNER, paddingVertical: 16,
    borderRadius: 26, borderWidth: 1,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  },
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: {
    position: 'absolute', top: -5, right: 2, backgroundColor: '#F59E0B', borderRadius: 8, borderWidth: 2,
    paddingHorizontal: 5, paddingVertical: 1,
  },
  badgeSoon: { backgroundColor: '#6B7280' },
  badgeText: { color: '#fff', fontSize: 8.5, fontFamily: fonts.extrabold, letterSpacing: 0.4 },
  label: {
    marginTop: 7, alignSelf: 'stretch', textAlign: 'center',
    fontSize: 12, lineHeight: 15, fontFamily: fonts.bold,
  },
});

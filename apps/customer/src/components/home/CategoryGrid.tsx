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
  { id: 'treks', label: 'Treks', route: '/experiences/trekking', emoji: '🏔️',
    light: ['#E8F7EE', '#CDEFD9'], dark: ['#123222', '#0B2016'] },
  // Things to do opens the "All categories" panel, as the old home card did;
  // each category there (Adventure, Water sports...) opens its own page.
  { id: 'things', label: 'Things to do', route: '/activities',
    icon: require('../../../assets/hero-icons/cutout/activities.png'),
    light: ['#FFF4E0', '#FDE4BA'], dark: ['#33250F', '#21180A'] },
  { id: 'holidays', label: 'Holidays', route: '/packages', badge: 'DEALS',
    icon: require('../../../assets/hero-icons/cutout/holiday-packages.png'),
    light: ['#E6F1FD', '#CFE3FB'], dark: ['#12243B', '#0B1828'] },
  { id: 'divya', label: 'Divya Darshana', route: '/divya-darshana',
    icon: require('../../../assets/hero-icons/cutout/divya-darshana.png'),
    light: ['#FFF0DF', '#FCDDBA'], dark: ['#36200E', '#231508'] },
  // The hotels page is still a "coming soon" page, so the tile says so.
  { id: 'hotels', label: 'Hotels', route: '/hotels', emoji: '🏨', badge: 'SOON',
    light: ['#E2F6F5', '#C6EEEA'], dark: ['#0F2E2C', '#0A1F1E'] },
  { id: 'esim', label: 'eSIM', route: '/esim',
    icon: require('../../../assets/hero-icons/cutout/esim.png'),
    light: ['#F1EBFE', '#E0D3FD'], dark: ['#22183A', '#171028'] },
  { id: 'monuments', label: 'Monuments', route: '/monuments', emoji: '🏛️',
    light: ['#FDE9EC', '#F9D0D7'], dark: ['#34141B', '#230D12'] },
  { id: 'cabs', label: 'Cabs', route: '/outstation-cabs', emoji: '🚕',
    light: ['#FFF9DB', '#FDEFAF'], dark: ['#302A10', '#211D0B'] },
];

const COLS = 4;
const GAP = 10;
const PAD = 16;

export function CategoryGrid({ onOpenCategories }: { onOpenCategories?: () => void } = {}) {
  const { themeColors, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const tileW = Math.floor((width - PAD * 2 - GAP * (COLS - 1)) / COLS);
  const iconSize = Math.round(tileW * 0.72);

  return (
    <View style={styles.grid} accessibilityRole="menu">
      {TILES.map((t) => (
        <PressableScale
          key={t.id}
          scaleTo={0.92}
          onPress={() => (t.id === 'things' && onOpenCategories ? onOpenCategories() : router.push(t.route as any))}
          wrapperStyle={{ width: tileW }}
          accessibilityRole="button"
          accessibilityLabel={t.label}
        >
          <LinearGradient
            colors={isDarkMode ? t.dark : t.light}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.tile,
              { width: tileW, height: tileW, borderColor: isDarkMode ? 'rgba(255,255,255,0.07)' : 'rgba(17,24,39,0.05)' },
            ]}
          >
            {t.icon ? (
              <Image source={t.icon} style={{ width: iconSize, height: iconSize }} resizeMode="contain" />
            ) : (
              <Text style={{ fontSize: Math.round(tileW * 0.44), lineHeight: Math.round(tileW * 0.56) }}>{t.emoji}</Text>
            )}
          </LinearGradient>
          {!!t.badge && (
            <View style={[styles.badge, { borderColor: themeColors.background }, t.badge === 'SOON' && styles.badgeSoon]}>
              <Text style={styles.badgeText}>{t.badge}</Text>
            </View>
          )}
          <Text style={[styles.label, { color: themeColors.text }]} numberOfLines={2}>{t.label}</Text>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 14,
    paddingHorizontal: PAD, paddingTop: 8,
  },
  tile: {
    borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  badge: {
    position: 'absolute', top: -6, right: -4, backgroundColor: '#F59E0B', borderRadius: 8, borderWidth: 2,
    paddingHorizontal: 5, paddingVertical: 1,
  },
  badgeSoon: { backgroundColor: '#6B7280' },
  badgeText: { color: '#fff', fontSize: 8.5, fontFamily: fonts.extrabold, letterSpacing: 0.4 },
  label: {
    marginTop: 7, alignSelf: 'stretch', textAlign: 'center',
    fontSize: 12, lineHeight: 15, fontFamily: fonts.semibold,
  },
});

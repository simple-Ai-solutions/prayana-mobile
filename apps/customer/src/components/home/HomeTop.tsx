// The top of home: where you are (city + live weather), the bell and your
// avatar; a short "Hi Tejas, where to?"; and the two big doors — Holiday
// packages (photo) and Plan with AI (dark teal). Calm off-white ground, white
// cards, one dark accent: the look the team picked on 2026-12-12.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { useAuth } from '@prayana/shared-hooks';
import { useNotificationStore } from '../../lib/notifications';
import { PressableScale } from '../ui/PressableScale';
import { loadWeather } from './HomeGreeting';

/** The soft ground at the top of home; it fades into the page below. */
export const homeTint = (dark: boolean) => (dark ? '#0E1917' : '#EEF4F1');
export const TEAL_INK = '#163A35';
export const TEAL = '#4FBFAE';

// Isha waving, from the website. Swap this one URL when the new Isha picture is ready.
const ISHA_HERO = 'https://prayanaai.com/mascot/isha-wave.png';

const firstName = (user: any) =>
  user && user.uid !== 'guest-user' && user.displayName ? String(user.displayName).trim().split(/\s+/)[0] : '';

function RoundBtn({ children, onPress, label }: { children: React.ReactNode; onPress: () => void; label: string }) {
  const { isDarkMode } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        s.round,
        { backgroundColor: isDarkMode ? '#1B2422' : '#FFFFFF', borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(17,24,39,0.06)' },
        pressed && { opacity: 0.8 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function HomeTopBar() {
  const { themeColors, isDarkMode } = useTheme();
  const { user } = useAuth();
  const unread = useNotificationStore((st) => st.unread);
  const [weather, setWeather] = useState<{ temp: number; icon: any; city: string } | null>(null);
  useEffect(() => {
    let alive = true;
    loadWeather().then((w) => alive && setWeather(w));
    return () => { alive = false; };
  }, []);
  const name = firstName(user);

  return (
    <View style={[s.bar, { backgroundColor: homeTint(isDarkMode) }]}>
      <RoundBtn onPress={() => router.push('/search')} label="Search places">
        <Ionicons name="location" size={18} color={isDarkMode ? '#E5F3EF' : TEAL_INK} />
      </RoundBtn>
      <View style={{ flex: 1 }}>
        {weather ? (
          <>
            <Text style={[s.city, { color: themeColors.text }]} numberOfLines={1}>{weather.city}</Text>
            <View style={s.wxRow}>
              <Ionicons name={weather.icon} size={12} color={isDarkMode ? '#FCD34D' : '#D97706'} />
              <Text style={[s.wx, { color: themeColors.textSecondary }]} numberOfLines={1}>{weather.temp}° right now</Text>
            </View>
          </>
        ) : (
          <Text style={[s.city, { color: themeColors.text }]}>PrayanaAI</Text>
        )}
      </View>
      <RoundBtn onPress={() => router.push('/notifications' as any)} label="Notifications">
        <Ionicons name="notifications-outline" size={19} color={themeColors.text} />
        {unread > 0 ? <View style={[s.dot, { borderColor: isDarkMode ? '#1B2422' : '#FFFFFF' }]} /> : null}
      </RoundBtn>
      <Pressable
        onPress={() => router.push('/(tabs)/profile' as any)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Your profile"
        style={[s.avatar, { backgroundColor: isDarkMode ? '#E5F3EF' : TEAL_INK }]}
      >
        {name ? (
          <Text style={[s.avatarText, { color: isDarkMode ? TEAL_INK : '#FFFFFF' }]}>{name[0].toUpperCase()}</Text>
        ) : (
          <Ionicons name="person" size={18} color={isDarkMode ? TEAL_INK : '#FFFFFF'} />
        )}
      </Pressable>
    </View>
  );
}

export function HomeHello() {
  const { themeColors, isDarkMode } = useTheme();
  const { user } = useAuth();
  const name = firstName(user);
  return (
    <LinearGradient colors={[homeTint(isDarkMode), themeColors.background]} style={s.hello}>
      <Text style={[s.helloText, { color: themeColors.text }]} accessibilityRole="header">
        <Text style={{ color: isDarkMode ? '#7D8B88' : '#9CA3A0' }}>{name ? `Hi ${name},` : 'Hi there,'}</Text> where to?
      </Text>
    </LinearGradient>
  );
}

function SmallTile({ icon, title, sub, bg, fg, onPress }: {
  icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; bg: string; fg: string; onPress: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} style={[s.tile, { backgroundColor: bg }]} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`}>
      <View style={[s.tileIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }]}>
        <Ionicons name={icon} size={20} color={fg} />
      </View>
      <Ionicons name="chevron-forward" size={18} color={fg} style={s.tileChev} />
      <View>
        <Text style={[s.tileTitle, { color: isDarkMode ? themeColors.text : TEAL_INK }]}>{title}</Text>
        <Text style={[s.tileSub, { color: themeColors.textSecondary }]} numberOfLines={2}>{sub}</Text>
      </View>
    </PressableScale>
  );
}

export function HomeHeroCards({ onPlan }: { onPlan: () => void }) {
  const { isDarkMode } = useTheme();
  return (
    <View style={s.cards}>
      <View style={s.leftCol}>
        <SmallTile
          icon="airplane-outline"
          title="Flights"
          sub="Domestic & international"
          bg={isDarkMode ? '#15212C' : '#E4F0FB'}
          fg={isDarkMode ? '#8EC2F0' : '#3477C2'}
          onPress={() => router.push({ pathname: '/chat', params: { initialMessage: 'Help me find flights', context: 'home' } } as any)}
        />
        <SmallTile
          icon="bed-outline"
          title="Hotels"
          sub="Stays near your trip"
          bg={isDarkMode ? '#1D1A27' : '#F1ECF8'}
          fg={isDarkMode ? '#C3AEE8' : '#7A5AB0'}
          onPress={() => router.push('/hotels' as any)}
        />
      </View>

      <PressableScale
        onPress={onPlan}
        scaleTo={0.97}
        wrapperStyle={{ flex: 1 }}
        style={[s.card, { borderWidth: isDarkMode ? 1 : 0, borderColor: 'rgba(255,255,255,0.08)' }]}
        accessibilityRole="button"
        accessibilityLabel="Plan with Isha, a day-by-day trip in a minute"
      >
        <LinearGradient colors={['#2C6A60', TEAL_INK, '#0E2724']} locations={[0, 0.55, 1]} start={{ x: 0.9, y: 0 }} end={{ x: 0.1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={s.glow} />
        <Image source={{ uri: ISHA_HERO }} style={s.isha} contentFit="contain" transition={200} cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
        <View style={s.planText}>
          <Text style={s.cardTitle}>Plan with Isha</Text>
          <Text style={s.cardSub}>Day-by-day trip in a minute</Text>
        </View>
        <Pressable
          onPress={() => router.push({ pathname: '/chat', params: { initialMessage: '', context: 'home' } } as any)}
          style={({ pressed }) => [s.ask, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="Ask Isha anything"
        >
          <Text style={s.askText} numberOfLines={1}>Ask anything</Text>
          <Ionicons name="arrow-forward" size={17} color="#FFFFFF" style={{ marginRight: 8 }} />
        </Pressable>
      </PressableScale>
    </View>
  );
}

const SHADOW = { shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 };

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', ...SHADOW, shadowOpacity: 0.05 },
  city: { fontSize: 16.5, fontFamily: fonts.extrabold },
  wxRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  wx: { fontSize: 12, fontFamily: fonts.medium },
  dot: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: '#F97316', borderWidth: 1.5 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontFamily: fonts.extrabold },

  hello: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 },
  helloText: { fontSize: 27, lineHeight: 34, fontFamily: fonts.extrabold, letterSpacing: -0.5 },

  cards: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 6 },
  card: { height: 234, borderRadius: 24, overflow: 'hidden', padding: 16, ...SHADOW },
  leftCol: { flex: 1, gap: 10 },
  tile: { height: 112, borderRadius: 22, padding: 12, paddingLeft: 14, justifyContent: 'space-between', overflow: 'hidden' },
  tileIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tileChev: { position: 'absolute', top: 14, right: 12 },
  tileTitle: { fontSize: 17, lineHeight: 21, fontFamily: fonts.extrabold },
  tileSub: { fontSize: 12, lineHeight: 16, fontFamily: fonts.medium, marginTop: 1 },
  glow: { position: 'absolute', right: -40, top: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(111,211,193,0.16)' },
  isha: { position: 'absolute', right: -6, top: 0, width: 118, height: 118 },
  planText: { position: 'absolute', left: 14, right: 12, bottom: 64 },
  cardTitle: { color: '#FFFFFF', fontSize: 19, lineHeight: 23, fontFamily: fonts.extrabold },
  cardSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, lineHeight: 17, fontFamily: fonts.medium, marginTop: 4 },
  ask: {
    position: 'absolute', left: 12, right: 12, bottom: 12, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 5,
  },
  askText: { flex: 1, color: 'rgba(255,255,255,0.88)', fontSize: 13, fontFamily: fonts.medium },
});

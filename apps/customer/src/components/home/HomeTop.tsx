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
import { sizedImageUrl } from '../../lib/imageUrl';
import { PressableScale } from '../ui/PressableScale';
import { loadWeather } from './HomeGreeting';

/** The soft ground at the top of home; it fades into the page below. */
export const homeTint = (dark: boolean) => (dark ? '#0E1917' : '#EEF4F1');
export const TEAL_INK = '#163A35';
export const TEAL = '#4FBFAE';

// The Holidays page opens on the same Havelock beach, so the card and the
// page it opens feel like one place.
const HOLIDAY_PHOTO =
  'https://prayanaai.com/images/destination-galleries/havelock-island-india/havelock-island/gallery-10_google_places_3dccaea1.jpg';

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

export function HomeHeroCards({ onPlan }: { onPlan: () => void }) {
  const { isDarkMode } = useTheme();
  return (
    <View style={s.cards}>
      <PressableScale
        onPress={() => router.push('/packages' as any)}
        scaleTo={0.97}
        wrapperStyle={{ flex: 1 }}
        style={s.card}
        accessibilityRole="button"
        accessibilityLabel="Holiday packages"
      >
        <Image source={{ uri: sizedImageUrl(HOLIDAY_PHOTO, 500) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />
        <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
        <Text style={s.cardTitle}>Holiday{'\n'}packages</Text>
        <View style={s.dealPill}>
          <Text style={s.dealText}>See deals</Text>
        </View>
      </PressableScale>

      <PressableScale
        onPress={onPlan}
        scaleTo={0.97}
        wrapperStyle={{ flex: 1 }}
        style={[s.card, { borderWidth: isDarkMode ? 1 : 0, borderColor: 'rgba(255,255,255,0.08)' }]}
        accessibilityRole="button"
        accessibilityLabel="Plan with AI, a day-by-day trip in a minute"
      >
        <LinearGradient colors={['#2C6A60', TEAL_INK, '#0E2724']} locations={[0, 0.55, 1]} start={{ x: 0.9, y: 0 }} end={{ x: 0.1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Text style={s.cardTitle}>Plan with AI</Text>
        <Text style={s.cardSub}>Day-by-day trip in a minute</Text>
        <Pressable
          onPress={() => router.push({ pathname: '/chat', params: { initialMessage: '', context: 'home' } } as any)}
          style={({ pressed }) => [s.ask, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="Ask Isha anything"
        >
          <Text style={s.askText} numberOfLines={1}>Ask anything</Text>
          <View style={s.askGo}><Ionicons name="sparkles" size={14} color="#FFFFFF" /></View>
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
  card: { height: 172, borderRadius: 24, overflow: 'hidden', padding: 16, ...SHADOW },
  cardTitle: { color: '#FFFFFF', fontSize: 19, lineHeight: 23, fontFamily: fonts.extrabold },
  cardSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, lineHeight: 17, fontFamily: fonts.medium, marginTop: 4 },
  dealPill: { position: 'absolute', left: 14, bottom: 14, backgroundColor: '#EA7A30', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  dealText: { color: '#FFFFFF', fontSize: 12.5, fontFamily: fonts.bold },
  ask: {
    position: 'absolute', left: 12, right: 12, bottom: 12, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 5,
  },
  askText: { flex: 1, color: 'rgba(255,255,255,0.88)', fontSize: 13, fontFamily: fonts.medium },
  askGo: { width: 32, height: 32, borderRadius: 16, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center' },
});

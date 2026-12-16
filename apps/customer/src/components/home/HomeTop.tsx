// The top of home: the PrayanaAI logo and name, the bell and your avatar; a short "Hi Tejas, where to?"; and the two big doors — Holiday
// packages (photo) and Plan with AI (dark teal). Calm off-white ground, white
// cards, one dark accent: the look the team picked on 2026-12-12.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { useAuth } from '@prayana/shared-hooks';
import { useNotificationStore } from '../../lib/notifications';
import { PressableScale } from '../ui/PressableScale';
import * as Location from 'expo-location';
import { PrayanaLogo } from '../brand/PrayanaLogo';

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
  // The city isn't shown any more, but nearby things (treks, monuments, Isha)
  // need the location: ask once, the first time home opens.
  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then((p) => (p.status === 'undetermined' && p.canAskAgain ? Location.requestForegroundPermissionsAsync() : null))
      .catch(() => {});
  }, []);
  const name = firstName(user);

  return (
    <View style={[s.bar, { backgroundColor: homeTint(isDarkMode) }]}>
      {/* The logo and wordmark, as on the website */}
      <View style={s.brandRow} accessibilityRole="header" accessibilityLabel="PrayanaAI">
        <PrayanaLogo size={34} />
        <Text style={s.brand} numberOfLines={1}>PrayanaAI</Text>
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

// The three ways to plan. A white highlight walks down them, 2 s on each,
// so each gets its turn and none looks like the only choice. Still on the
// first when the phone asks for reduced motion.
const ISHA_CHOICES: { icon: keyof typeof Ionicons.glyphMap; label: string; go: () => void }[] = [
  { icon: 'flash', label: '1-min trip plan', go: () => router.push('/quick-itinerary' as any) },
  { icon: 'people-outline', label: 'Plan with friends', go: () => router.push('/trip/setup' as any) },
  { icon: 'chatbubble-ellipses-outline', label: 'Ask Isha anything', go: () => router.push({ pathname: '/chat', params: { initialMessage: '', context: 'home' } } as any) },
];
const BTN_H = 40;
const BTN_GAP = 6;

function IshaChoices() {
  const [on, setOn] = useState(0);
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!alive || still) return;
      timer = setInterval(() => setOn((i) => (i + 1) % ISHA_CHOICES.length), 2000);
    });
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, []);
  useEffect(() => {
    Animated.timing(y, { toValue: on * (BTN_H + BTN_GAP), duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [on, y]);

  return (
    <View style={{ gap: BTN_GAP }}>
      <Animated.View pointerEvents="none" style={[s.ishaPill, { transform: [{ translateY: y }] }]} />
      {ISHA_CHOICES.map((c, i) => (
        <Pressable
          key={c.label}
          onPress={c.go}
          accessibilityRole="button"
          accessibilityLabel={c.label}
          style={({ pressed }) => [s.ishaBtn, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name={c.icon} size={16} color={i === on ? TEAL_INK : '#FFFFFF'} />
          <Text style={[s.ishaBtnText, { color: i === on ? TEAL_INK : '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>{c.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function HomeHeroCards() {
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

      {/* Plan with Isha: three plain buttons, one per way to plan, so nothing
          hides behind a tap on the card (2026-12-13, option A). */}
      <View style={[s.card, { borderWidth: isDarkMode ? 1 : 0, borderColor: 'rgba(255,255,255,0.08)' }]}>
        <LinearGradient colors={['#2F8273', '#1D5148', TEAL_INK, '#0E2724']} locations={[0, 0.35, 0.7, 1]} start={{ x: 0.9, y: 0 }} end={{ x: 0.1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={s.glow} />
        <Image source={{ uri: ISHA_HERO }} style={s.isha} contentFit="contain" transition={200} cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
        <Text style={s.cardTitle} numberOfLines={1} accessibilityRole="header">Plan with Isha</Text>
        <IshaChoices />
      </View>
    </View>
  );
}

const SHADOW = { shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 };

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', ...SHADOW, shadowOpacity: 0.05 },
  brandRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // #4AC0CC: the swoosh in the logo, the website's wordmark colour
  brand: { fontSize: 22, fontFamily: fonts.extrabold, letterSpacing: -0.5, color: '#4AC0CC' },
  dot: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: '#F97316', borderWidth: 1.5 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontFamily: fonts.extrabold },

  hello: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 },
  helloText: { fontSize: 27, lineHeight: 34, fontFamily: fonts.extrabold, letterSpacing: -0.5 },

  cards: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 6 },
  card: { flex: 1, height: 234, borderRadius: 24, overflow: 'hidden', padding: 12, justifyContent: 'flex-end', gap: 6, ...SHADOW },
  leftCol: { flex: 1, gap: 10 },
  tile: { height: 112, borderRadius: 22, padding: 12, paddingLeft: 14, justifyContent: 'space-between', overflow: 'hidden' },
  tileIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tileChev: { position: 'absolute', top: 14, right: 12 },
  tileTitle: { fontSize: 17, lineHeight: 21, fontFamily: fonts.extrabold },
  tileSub: { fontSize: 12, lineHeight: 16, fontFamily: fonts.medium, marginTop: 1 },
  glow: { position: 'absolute', right: -40, top: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(111,211,193,0.22)' },
  isha: { position: 'absolute', right: -4, top: -2, width: 62, height: 62 },
  cardTitle: { color: '#FFFFFF', fontSize: 17, lineHeight: 22, fontFamily: fonts.extrabold, marginBottom: 2 },
  ishaBtn: {
    height: BTN_H, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  ishaPill: { position: 'absolute', left: 0, right: 0, top: 0, height: BTN_H, borderRadius: 12, backgroundColor: '#FFFFFF' },
  ishaBtnText: { flex: 1, fontSize: 13, fontFamily: fonts.bold },
});

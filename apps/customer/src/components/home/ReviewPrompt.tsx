// "How was it?" on the home screen: the most recent completed booking that has
// no review yet (within the last 30 days) asks for one, with five stars. A tap
// opens the existing review form with that rating filled in; the X hides the
// prompt for that booking for good. Signed-out users never see it.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme, fonts } from '@prayana/shared-ui';
import { bookingAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';

const DISMISSED = 'reviewprompt:dismissed';
const WINDOW_DAYS = 30;

export function ReviewPrompt() {
  const { themeColors, isDarkMode } = useTheme();
  const { user, isAuthenticated } = useAuth() as any;
  const signedIn = isAuthenticated && !!user?.uid && user.uid !== 'guest-user';
  const [booking, setBooking] = useState<any>(null);

  useEffect(() => {
    if (!signedIn) { setBooking(null); return; }
    let alive = true;
    (async () => {
      try {
        const [res, raw] = await Promise.all([bookingAPI.getMyBookings(), AsyncStorage.getItem(DISMISSED)]);
        const dismissed: string[] = raw ? JSON.parse(raw) : [];
        const since = Date.now() - WINDOW_DAYS * 86400000;
        const pick = (Array.isArray(res?.data) ? res.data : [])
          .filter((b: any) => b?.status === 'completed' && !b?.review && !dismissed.includes(String(b?._id)))
          .filter((b: any) => new Date(b.bookingDate).getTime() >= since)
          .sort((a: any, b: any) => new Date(b.bookingDate).getTime() - new Date(a.bookingDate).getTime())[0];
        if (alive) setBooking(pick || null);
      } catch {
        // Signed out or offline: no prompt.
      }
    })();
    return () => { alive = false; };
  }, [signedIn]);

  if (!booking) return null;

  const title: string = booking.activity?.title || 'your trip';
  const rate = (n: number) =>
    router.push({ pathname: '/bookings', params: { reviewBookingId: String(booking._id), reviewRating: String(n) } } as any);
  const dismiss = async () => {
    setBooking(null);
    try {
      const raw = await AsyncStorage.getItem(DISMISSED);
      const list: string[] = raw ? JSON.parse(raw) : [];
      await AsyncStorage.setItem(DISMISSED, JSON.stringify([...list, String(booking._id)].slice(-50)));
    } catch {}
  };

  return (
    <View style={[s.card, { backgroundColor: isDarkMode ? '#111827' : '#FFF7ED', borderColor: isDarkMode ? '#1F2937' : '#FED7AA' }]}>
      <Pressable onPress={dismiss} hitSlop={10} style={s.close} accessibilityRole="button" accessibilityLabel="Hide">
        <Ionicons name="close" size={18} color={themeColors.textTertiary} />
      </Pressable>
      <Text style={s.eyebrow}>RATE YOUR TRIP</Text>
      <Text style={[s.title, { color: themeColors.text }]} numberOfLines={2}>How was {title}?</Text>
      <View style={s.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => rate(n)} hitSlop={6} style={s.star} accessibilityRole="button" accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}>
            <Ionicons name="star-outline" size={30} color="#F97316" />
          </Pressable>
        ))}
      </View>
      <Text style={[s.sub, { color: themeColors.textSecondary }]}>Takes a few seconds and helps other travellers choose.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 20, padding: 16, borderRadius: 20, borderWidth: 1, gap: 6 },
  close: { position: 'absolute', top: 10, right: 10, zIndex: 2, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: '#C2410C', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.6 },
  title: { fontSize: 17, lineHeight: 23, fontFamily: fonts.bold, paddingRight: 28 },
  stars: { flexDirection: 'row', gap: 6, marginTop: 4 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sub: { fontSize: 12.5 },
});

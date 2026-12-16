// Full-screen wait while Isha writes the plan: the real day titles appear as
// the model writes them (GET /itinerary/progress/:id, as on the website), and
// Cancel stops the request — the server then doesn't charge.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, Animated, Easing, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';
import { fetchProgress, type ProgressSnapshot } from '../../lib/tripPlan/api';
import { dayOneFromPreview, type DayOnePreview } from '../../lib/tripPlan/preview';

const STEPS = ['Reading your trip', 'Picking the best places', 'Planning each day', 'Adding food and tips', 'Finishing your guide'];

interface Props {
  visible: boolean;
  progressId: string | null;
  destination: string;
  days: number;
  onCancel: () => void;
}

export function PlanLoader({ visible, progressId, destination, days, onCancel }: Props) {
  const { isDarkMode } = useTheme();
  const ink = isDarkMode ? '#FFFFFF' : '#111111';
  const bg = isDarkMode ? '#0B0B0C' : '#FFFFFF';
  const muted = isDarkMode ? '#A1A1AA' : '#52525B';
  const line = isDarkMode ? 'rgba(255,255,255,0.12)' : '#E4E4E7';

  const [snap, setSnap] = useState<ProgressSnapshot | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [dayOne, setDayOne] = useState<DayOnePreview | null>(null);
  const [reading, setReading] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      setSnap(null);
      setElapsed(0);
      setDayOne(null);
      setReading(false);
      return;
    }
    const started = Date.now();
    const tick = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => {
      clearInterval(tick);
      loop.stop();
    };
  }, [visible, spin]);

  useEffect(() => {
    if (!visible || !progressId) return;
    let alive = true;
    const poll = async () => {
      const s = await fetchProgress(progressId);
      if (!alive || !s) return;
      setSnap(s);
      if (s.preview) setDayOne((cur) => cur || dayOneFromPreview(s.preview));
    };
    poll();
    const t = setInterval(poll, 1200);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [visible, progressId]);

  const written = snap?.days || [];
  const total = snap?.total || days;
  // The steps move on with the clock until real days arrive, then with them.
  const step = written.length
    ? Math.min(4, 2 + Math.floor((written.length / Math.max(1, total)) * 2))
    : Math.min(2, Math.floor(elapsed / 5));
  const pct = written.length ? Math.min(96, 40 + (written.length / Math.max(1, total)) * 56) : Math.min(38, 6 + elapsed * 2.2);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <SafeAreaView style={[s.root, { backgroundColor: bg }]}>
        <View style={s.top}>
          <Pressable
            onPress={onCancel}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Cancel. You won't be charged"
            style={[s.cancel, { borderColor: line }]}
          >
            <Ionicons name="close" size={18} color={ink} />
            <Text style={[s.cancelText, { color: ink }]}>Cancel</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
          <Animated.View style={[s.spinner, { borderColor: line, borderTopColor: ink, transform: [{ rotate }] }]} />
          <Text style={[s.kicker, { color: muted }]}>ISHA IS WRITING</Text>
          <Text style={[s.title, { color: ink }]} numberOfLines={2}>
            Your {days}-day {destination || 'trip'} plan
          </Text>

          <View style={[s.bar, { backgroundColor: line }]}>
            <View style={[s.barFill, { width: `${pct}%`, backgroundColor: ink }]} />
          </View>

          {dayOne && (
            <View style={[s.dayOne, { borderColor: ink }]}>
              <Text style={[s.daysHead, { color: muted }]}>DAY 1 IS READY</Text>
              <Text style={[s.dayOneTitle, { color: ink }]}>{dayOne.title}</Text>
              {!reading && dayOne.stops.length > 0 && (
                <Text style={[s.dayOneStops, { color: muted }]} numberOfLines={3}>
                  {dayOne.stops.join(' · ')}
                </Text>
              )}
              {reading && <Text style={[s.dayOneText, { color: ink }]}>{dayOne.text}</Text>}
              <Pressable onPress={() => setReading((r) => !r)} accessibilityRole="button" style={[s.dayOneBtn, { backgroundColor: ink }]}>
                <Ionicons name={reading ? 'chevron-up' : 'book-outline'} size={15} color={bg} />
                <Text style={[s.dayOneBtnText, { color: bg }]}>{reading ? 'Show less' : 'Read Day 1 now'}</Text>
              </Pressable>
            </View>
          )}

          <View style={s.steps}>
            {STEPS.map((label, i) => {
              const done = i < step;
              const now = i === step;
              return (
                <View key={label} style={s.stepRow}>
                  <View style={[s.dot, { borderColor: done || now ? ink : line, backgroundColor: done ? ink : 'transparent' }]}>
                    {done ? <Ionicons name="checkmark" size={11} color={bg} /> : null}
                  </View>
                  <Text style={[s.stepText, { color: done || now ? ink : muted, fontFamily: now ? fonts.bold : fonts.medium }]}>{label}</Text>
                </View>
              );
            })}
          </View>

          {written.length > 0 && (
            <View style={[s.daysCard, { borderColor: line }]}>
              <Text style={[s.daysHead, { color: muted }]}>
                {written.length} of {total} days written
              </Text>
              {written.map((d) => (
                <View key={d.day} style={s.dayRow}>
                  <Text style={[s.dayNum, { color: ink }]}>Day {d.day}</Text>
                  <Text style={[s.dayTitle, { color: ink }]} numberOfLines={2}>
                    {d.title}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <Text style={[s.note, { color: muted }]}>
            {elapsed < 25 ? 'This usually takes 20–40 seconds.' : 'Almost there — long trips take a little longer.'}
            {'\n'}Cancel any time; you won't be charged.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 8 },
  cancel: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 40 },
  cancelText: { fontFamily: fonts.semibold, fontSize: 14 },
  body: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 40, alignItems: 'stretch' },
  spinner: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, marginBottom: 22 },
  kicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2 },
  title: { fontFamily: fonts.extrabold, fontSize: 26, lineHeight: 32, marginTop: 6 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 20 },
  barFill: { height: 6, borderRadius: 3 },
  steps: { marginTop: 24, gap: 14 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 15 },
  daysCard: { marginTop: 26, borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  daysHead: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.6 },
  dayRow: { flexDirection: 'row', gap: 10 },
  dayNum: { fontFamily: fonts.bold, fontSize: 14, width: 48 },
  dayTitle: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  dayOne: { marginTop: 22, borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 6 },
  dayOneTitle: { fontFamily: fonts.extrabold, fontSize: 18, lineHeight: 24 },
  dayOneStops: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  dayOneText: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 21 },
  dayOneBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, borderRadius: 12, marginTop: 6 },
  dayOneBtnText: { fontFamily: fonts.bold, fontSize: 14.5 },
  note: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, marginTop: 26, textAlign: 'center' },
});

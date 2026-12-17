// "Add to trip" on a place Isha suggested: pick one of your trips, then the
// day, and it becomes a stop on that day (saved straight away). Only trips you
// own or edit are offered; a trip you only view can't be changed.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { createTripAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { useCreateTripStore } from '@prayana/shared-stores';
import { useIsha } from './ishaTheme';
import { goToLogin } from './links';
import { dayHas, editableTrips, stopFrom, type TripDay, type TripLite } from './addToTrip';
import type { Place } from './types';

const dateLabel = (d?: string | null) => {
  if (!d) return null;
  const x = new Date(d);
  return isNaN(x.getTime()) ? null : x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function AddToTripSheet({ place, image, onClose }: { place: Place | null; image?: string | null; onClose: () => void }) {
  const t = useIsha();
  const router = useRouter();
  const { user } = useAuth() as { user?: { uid?: string } | null };
  const uid = user?.uid && user.uid !== 'guest-user' ? user.uid : null;
  const [trips, setTrips] = useState<TripLite[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [trip, setTrip] = useState<TripLite | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const visible = !!place;

  useEffect(() => {
    if (!visible) return;
    setTrip(null);
    if (!uid) return;
    let alive = true;
    setTrips(null);
    setFailed(false);
    createTripAPI
      .getUserTrips(uid)
      .then((res: any) => {
        if (!alive) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setTrips(editableTrips(list, uid));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [visible, uid]);

  const days = useMemo(() => (trip?.days || []).slice().sort((a, b) => a.dayNumber - b.dayNumber), [trip]);

  const add = async (day: TripDay) => {
    if (!place || !trip || saving != null) return;
    if (dayHas(day, place)) {
      Toast.show({ type: 'info', text1: `${place.name} is already on Day ${day.dayNumber}` });
      return;
    }
    setSaving(day.dayNumber);
    const stop = stopFrom(place, day, image);
    const activities = [...(day.activities || []), stop];
    try {
      const res: any = await createTripAPI.updateDayActivities(trip.tripId, day.dayNumber, activities);
      if (res?.success === false) throw new Error(res?.message || 'Not saved');
      // The planner has this trip open: show the stop there too, or its next
      // save would put the day back without it
      const store: any = useCreateTripStore.getState();
      if (store.tripId === trip.tripId && Array.isArray(store.days)) {
        useCreateTripStore.setState({
          days: store.days.map((d: any) => (d.dayNumber === day.dayNumber ? { ...d, activities: [...(d.activities || []), stop] } : d)),
        } as any);
      }
      onClose();
      Toast.show({
        type: 'success',
        text1: `Added to Day ${day.dayNumber} of ${trip.name || 'your trip'}`,
        text2: 'Tap to open the trip',
        onPress: () => {
          Toast.hide();
          router.push(`/trip/${trip.tripId}` as never);
        },
      });
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't add it. Check your connection and try again." });
    } finally {
      setSaving(null);
    }
  };

  let body: React.ReactNode;
  if (!uid) {
    body = (
      <View style={styles.center}>
        <Text style={[styles.muted, { color: t.muted }]}>Sign in to add places to your trips.</Text>
        <Pressable onPress={() => { onClose(); goToLogin(router); }} style={[styles.ink, { backgroundColor: t.ink }]} accessibilityRole="button">
          <Text style={[styles.inkText, { color: t.onInk }]}>Sign in</Text>
        </Pressable>
      </View>
    );
  } else if (failed) {
    body = <Text style={[styles.muted, styles.center, { color: t.muted }]}>Couldn't load your trips. Check your connection.</Text>;
  } else if (!trips) {
    body = <ActivityIndicator style={{ paddingVertical: 32 }} color={t.muted} accessibilityLabel="Loading your trips" />;
  } else if (!trip) {
    body = trips.length ? (
      trips.map((x) => (
        <Pressable
          key={x.tripId}
          onPress={() => setTrip(x)}
          accessibilityRole="button"
          accessibilityLabel={`${x.name || 'Trip'}, ${x.days?.length || 0} days`}
          style={({ pressed }) => [styles.row, { borderTopColor: t.divider }, pressed && { backgroundColor: t.surfaceMuted }]}
        >
          <Ionicons name="map-outline" size={18} color={t.body} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.rowTitle, { color: t.text }]} numberOfLines={1}>{x.name || 'Untitled trip'}</Text>
            <Text style={[styles.rowSub, { color: t.muted }]} numberOfLines={1}>
              {[dateLabel(x.startDate), `${x.days?.length} days`, (x.destinations || []).map((d) => d?.name).filter(Boolean).join(' · ')]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={t.faint} />
        </Pressable>
      ))
    ) : (
      <View style={styles.center}>
        <Text style={[styles.muted, { color: t.muted }]}>No trips to add to yet.</Text>
        <Pressable onPress={() => { onClose(); router.push('/trip/setup' as never); }} style={[styles.ink, { backgroundColor: t.ink }]} accessibilityRole="button">
          <Text style={[styles.inkText, { color: t.onInk }]}>Plan a trip</Text>
        </Pressable>
      </View>
    );
  } else {
    body = days.map((d) => {
      const has = place ? dayHas(d, place) : false;
      return (
        <Pressable
          key={d.dayNumber}
          onPress={() => add(d)}
          disabled={saving != null}
          accessibilityRole="button"
          accessibilityLabel={`Day ${d.dayNumber}${has ? ', already added' : ''}`}
          style={({ pressed }) => [styles.row, { borderTopColor: t.divider }, pressed && { backgroundColor: t.surfaceMuted }]}
        >
          <View style={[styles.dayTag, { borderColor: t.border }]}>
            <Text style={[styles.dayTagText, { color: t.text }]}>Day {d.dayNumber}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.rowTitle, { color: t.text }]} numberOfLines={1}>
              {(d.title || '').replace(/^Day\s*\d+\s*[-–:]\s*/i, '') || `Day ${d.dayNumber}`}
            </Text>
            <Text style={[styles.rowSub, { color: t.muted }]} numberOfLines={1}>
              {[dateLabel(d.date), `${(d.activities || []).length} stops`].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {saving === d.dayNumber ? (
            <ActivityIndicator size="small" color={t.text} />
          ) : has ? (
            <Ionicons name="checkmark" size={18} color={t.muted} />
          ) : (
            <Ionicons name="add-circle-outline" size={20} color={t.text} />
          )}
        </Pressable>
      );
    });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={trip ? () => setTrip(null) : onClose}>
      <Pressable style={[styles.scrim, { backgroundColor: t.scrim }]} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.surface }]} onPress={() => {}}>
          <View style={[styles.handle, { backgroundColor: t.border }]} />
          <View style={styles.head}>
            {trip && (
              <Pressable onPress={() => setTrip(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back to your trips" style={styles.back}>
                <Ionicons name="arrow-back" size={20} color={t.text} />
              </Pressable>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.title, { color: t.text }]} numberOfLines={1}>
                {trip ? `Which day of ${trip.name || 'the trip'}?` : 'Add to a trip'}
              </Text>
              <Text style={[styles.rowSub, { color: t.muted }]} numberOfLines={1}>{place?.name}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={t.muted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 8 }}>{body}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingBottom: 28 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 8, marginBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  back: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 12.5, marginTop: 1 },
  dayTag: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, minWidth: 52, alignItems: 'center' },
  dayTagText: { fontSize: 11.5, fontWeight: '800' },
  center: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  muted: { fontSize: 14, textAlign: 'center' },
  ink: { height: 44, paddingHorizontal: 22, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  inkText: { fontSize: 15, fontWeight: '700' },
});

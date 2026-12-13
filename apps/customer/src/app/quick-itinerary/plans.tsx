// Your plans: every trip plan kept with the account (made or opened on any
// device), newest first. Tap to open; the bin takes one off the list.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, ActivityIndicator, Alert } from 'react-native';
import { Stack, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import { fonts } from '@prayana/shared-ui';
import { useAuth } from '@prayana/shared-hooks';
import { isGuest } from '../../lib/guestSession';
import { goBack } from '../../lib/goBack';
import { sizedImageUrl } from '../../lib/imageUrl';
import { usePlanColors } from '../../components/tripPlan/colors';
import { fetchSavedPlans, fetchPlaceImages, fetchPlanBySlug, removeSavedPlan, type AccountPlan } from '../../lib/tripPlan/api';
import { offlinePlan, savePlanOffline } from '../../lib/tripPlan/store';
import { madeWhen } from '../../lib/tripPlan/when';

export default function YourPlans() {
  const c = usePlanColors();
  const { user } = useAuth();
  const guest = isGuest(user);
  const [plans, setPlans] = useState<AccountPlan[] | null>(null);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});

  const load = useCallback(async () => {
    const list = await fetchSavedPlans();
    setPlans(list);
    // A photo for plans saved without a cover (one look-up per place).
    const need = [...new Set(list.filter((p) => !p.cover).map((p) => p.destination))];
    for (const d of need) fetchPlaceImages([d], d).then((m) => setPhotos((cur) => ({ ...cur, [d]: m[d] || null })));
    // Keep a copy of the newest plans on the phone, so they open at once
    // (and with no signal) — one at a time, after the list is showing.
    for (const p of list.slice(0, 6)) {
      if (await offlinePlan([p.slug])) continue;
      const rec = await fetchPlanBySlug(p.slug);
      if (rec?.markdown) await savePlanOffline([p.slug], { markdown: rec.markdown, record: rec, coords: {}, request: null, cover: p.cover });
    }
  }, []);
  useEffect(() => {
    if (guest) setPlans([]);
    else load();
  }, [guest, load]);

  const remove = (p: AccountPlan) =>
    Alert.alert('Remove this plan?', `${p.destination} · ${p.days} days will leave your list. You can open it again from its link.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setPlans((cur) => (cur || []).filter((x) => x.slug !== p.slug));
          if (!(await removeSavedPlan(p.slug))) load();
        },
      },
    ]);

  return (
    <SafeAreaView style={[s.root, { backgroundColor: c.bg }]} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.header}>
        <Pressable onPress={() => goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={[s.iconBtn, { borderColor: c.line }]}>
          <Ionicons name="chevron-back" size={20} color={c.ink} />
        </Pressable>
        <Text style={[s.headerTitle, { color: c.ink }]}>Your plans</Text>
        <View style={{ width: 40 }} />
      </View>

      {plans == null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.ink} />
      ) : (
        <FlatList
          data={plans}
          keyExtractor={(p) => p.slug}
          contentContainerStyle={s.list}
          ListHeaderComponent={
            plans.length ? <Text style={[s.note, { color: c.muted }]}>On every phone you sign in to.</Text> : null
          }
          ListEmptyComponent={
            <View style={s.empty}>
              <Ionicons name="map-outline" size={34} color={c.faint} />
              <Text style={[s.emptyTitle, { color: c.ink }]}>{guest ? 'Sign in to keep your plans' : 'No plans yet'}</Text>
              <Text style={[s.emptySub, { color: c.muted }]}>
                {guest ? 'Your trip plans stay with your account, on every phone.' : 'Plans you make or open show up here.'}
              </Text>
              <Pressable
                onPress={() => (guest ? router.push('/(auth)/login' as any) : router.replace('/quick-itinerary' as any))}
                accessibilityRole="button"
                style={[s.emptyBtn, { backgroundColor: c.ink }]}
              >
                <Text style={[s.emptyBtnText, { color: c.onInk }]}>{guest ? 'Sign in' : 'Plan a trip'}</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item: p }) => {
            const img = p.cover || photos[p.destination];
            return (
              <Pressable
                onPress={() => router.push({ pathname: '/quick-itinerary/result', params: { slug: p.slug } } as any)}
                accessibilityRole="button"
                accessibilityLabel={`Open your ${p.destination} plan`}
                style={({ pressed }) => [s.row, { borderColor: c.line, backgroundColor: c.card }, pressed && { opacity: 0.85 }]}
              >
                <View style={[s.thumb, { backgroundColor: c.soft }]}>
                  {img ? (
                    <ExpoImage source={{ uri: sizedImageUrl(img, 64) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
                  ) : (
                    <Ionicons name="map-outline" size={20} color={c.faint} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.title, { color: c.ink }]} numberOfLines={1}>
                    {p.destination}
                    {p.days ? ` · ${p.days} ${p.days === 1 ? 'day' : 'days'}` : ''}
                  </Text>
                  {!!p.title && (
                    <Text style={[s.sub, { color: c.muted }]} numberOfLines={1}>
                      {p.title}
                    </Text>
                  )}
                  <Text style={[s.when, { color: c.faint }]}>{madeWhen(p.savedAt, Date.now(), 'Saved')}</Text>
                </View>
                <Pressable onPress={() => remove(p)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${p.destination} plan`} style={s.bin}>
                  <Ionicons name="trash-outline" size={18} color={c.muted} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.bold, fontSize: 16 },
  list: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
  note: { fontFamily: fonts.medium, fontSize: 13, marginTop: 4, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 10 },
  thumb: { width: 64, height: 64, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16 },
  sub: { fontFamily: fonts.medium, fontSize: 13.5, marginTop: 2 },
  when: { fontFamily: fonts.medium, fontSize: 12.5, marginTop: 3 },
  bin: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 70, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontFamily: fonts.extrabold, fontSize: 18, marginTop: 6 },
  emptySub: { fontFamily: fonts.medium, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyBtn: { marginTop: 10, borderRadius: 999, paddingHorizontal: 22, height: 44, justifyContent: 'center' },
  emptyBtnText: { fontFamily: fonts.bold, fontSize: 15 },
});

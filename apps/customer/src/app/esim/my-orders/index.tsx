// My eSIMs — the mobile port of app/esim/my-orders/page.jsx.
//
// The previous version was wrong in two ways that made it unusable:
//
//  - It read `order.fulfilment` (one L) to show the QR inline. The server field
//    is `fulfillment`, so that object was always undefined and the QR could
//    never render.
//  - It invented its own status vocabulary — paid / fulfilling / fulfilled /
//    cancelled — none of which the server emits. The real enum is
//    pending_payment / pending_kyc / pending_validation / processing / active /
//    completed / failed / refunded, so every order fell through to an unknown
//    status.
//
// Statuses now come from one shared table, and orders link to
// /esim/order/[orderId], which owns the QR, usage, KYC and install guide.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { ScrollView, TouchableOpacity } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  useTheme,
  PartnerPointBadge,
  isPartnerPointBooking,
  bookingCustomer,
} from '@prayana/shared-ui';
import { esimAPI } from '@prayana/shared-services';
import { formatData } from '../../../lib/esim';
import { EsimOrder, statusStyle } from '../../../lib/esimOrder';
import { CountryFlag } from '../../../components/esim/CountryFlag';
import { EsimUsageRing, daysLabel, useLiveUsage, usageWithLive } from '../../../components/esim/EsimLive';
import { bookColors } from '../../../lib/bookButton';
import { goBack } from '../../../lib/goBack';
import { inr } from '../../../components/esim/EsimPass';

// Dev-only: /esim/my-orders?sample=1 lists one order in each state worth seeing.
const SAMPLE_LIST: EsimOrder[] = __DEV__ ? [
  { _id: 'sample-old', orderReference: 'ESIM-SAMPLE04', status: 'completed', provider: 'esimgo',
    bundle: { country: 'JP', countryName: 'Japan', dataAmountMB: 5000, durationDays: 28 }, pricing: { sellingPrice: 899 },
    fulfillment: { bundleState: 'expired', remainingDataMB: 0 } },
  { _id: 'sample', orderReference: 'ESIM-SAMPLE01', status: 'active', provider: 'esimgo',
    bundle: { country: 'SG', countryName: 'Singapore', dataAmountMB: 5000, durationDays: 7 }, pricing: { sellingPrice: 399 },
    fulfillment: { bundleState: 'in_use', remainingDataMB: 900, expiresAt: new Date(Date.now() + 4.2 * 86_400_000).toISOString(), validityEstimated: true } as any },
  { _id: 'sample-kyc', orderReference: 'ESIM-SAMPLE02', status: 'pending_kyc', provider: 'matrix',
    bundle: { country: 'TH', countryName: 'Thailand', dataAmountMB: 50000, durationDays: 10 }, pricing: { sellingPrice: 759 },
    kyc: { required: true, status: 'pending' } },
  { _id: 'sample-wait', orderReference: 'ESIM-SAMPLE03', status: 'processing', provider: 'esimgo',
    bundle: { country: 'AE', countryName: 'United Arab Emirates', dataAmountMB: 3000, durationDays: 15 }, pricing: { sellingPrice: 599 } },
] : [];

// What the customer should see first: things needing them, then live eSIMs.
const RANK: Record<string, number> = {
  pending_kyc: 0, active: 1, processing: 2, pending_validation: 2, pending_payment: 3,
  completed: 5, refunded: 6, failed: 7,
};
const isCurrent = (o: EsimOrder) => (RANK[o.status] ?? 9) < 5;

export default function MyEsimOrdersScreen() {
  const router = useRouter();
  const { themeColors, isDarkMode } = useTheme();
  const { sample } = useLocalSearchParams<{ sample?: string }>();
  const bk = bookColors(isDarkMode);
  const pageBg = isDarkMode ? themeColors.background : '#F5F6F8';

  const [orders, setOrders] = useState<EsimOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    if (__DEV__ && sample === '1') {
      setOrders(SAMPLE_LIST);
      return;
    }
    try {
      const res: any = await esimAPI.getMyOrders();
      const data = res?.data;
      const list: EsimOrder[] = Array.isArray(data) ? data : (data?.orders ?? []);
      setOrders(list);
    } catch {
      // Surface this: a failed request and an empty list look identical to the
      // customer otherwise, and only one of them is worth retrying.
      setError("Couldn't load your eSIMs. Please try again.");
    }
  }, [sample]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const retry = () => {
    setLoading(true);
    load().finally(() => setLoading(false));
  };

  const sorted = useMemo(() => [...orders].sort((a, b) => {
    const r = (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9);
    if (r) return r;
    return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
  }), [orders]);
  const current = sorted.filter(isCurrent);
  const past = sorted.filter((o) => !isCurrent(o));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => goBack('/esim')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={[styles.round, { backgroundColor: themeColors.surface }]} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={themeColors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.topTitle, { color: themeColors.text }]}>My eSIMs</Text>
          <Text style={[styles.topSub, { color: themeColors.textSecondary }]}>
            {orders.length ? `${current.length} current · ${past.length} past` : 'Your plans and QR codes'}
          </Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/esim')} style={[styles.buyMore, { backgroundColor: bk.bg }]} accessibilityRole="button">
          <Ionicons name="add" size={16} color={bk.fg} />
          <Text style={[styles.buyMoreText, { color: bk.fg }]}>New eSIM</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeColors.text} />}
      >
        {loading ? (
          <View style={styles.centre}>
            <ActivityIndicator size="large" color={themeColors.text} />
          </View>
        ) : error ? (
          <View style={styles.centre}>
            <Ionicons name="alert-circle-outline" size={40} color={themeColors.textTertiary} />
            <Text style={[styles.msg, { color: themeColors.textSecondary }]}>{error}</Text>
            <TouchableOpacity onPress={retry} style={[styles.cta, { backgroundColor: bk.bg }]} accessibilityRole="button">
              <Text style={[styles.ctaText, { color: bk.fg }]}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.centre}>
            <View style={[styles.emptyIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#E5F1FF' }]}>
              <Ionicons name="phone-portrait-outline" size={26} color={isDarkMode ? '#fff' : '#1D4ED8'} />
            </View>
            <Text style={[styles.emptyTitle, { color: themeColors.text }]}>No eSIMs yet</Text>
            <Text style={[styles.msg, { color: themeColors.textSecondary }]}>Stay connected on your next trip abroad.</Text>
            <TouchableOpacity onPress={() => router.push('/esim')} style={[styles.cta, { backgroundColor: bk.bg }]} accessibilityRole="button">
              <Text style={[styles.ctaText, { color: bk.fg }]}>Browse plans</Text>
              <Ionicons name="arrow-forward" size={14} color={bk.fg} />
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {current.length ? <Text style={[styles.group, { color: themeColors.textSecondary }]}>CURRENT</Text> : null}
            {current.map((o) => <OrderCard key={o._id} order={o} onPress={() => router.push(`/esim/order/${o._id}`)} />)}
            {past.length ? <Text style={[styles.group, { color: themeColors.textSecondary, marginTop: current.length ? 10 : 0 }]}>PAST</Text> : null}
            {past.map((o) => <OrderCard key={o._id} order={o} past onPress={() => router.push(`/esim/order/${o._id}`)} />)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function OrderCard({ order: o, onPress, past }: { order: EsimOrder; onPress: () => void; past?: boolean }) {
  const { themeColors, isDarkMode } = useTheme();
  const st = statusStyle(o.status);
  const b = o.bundle ?? {};
  const dataLabel = b.isUnlimited ? 'Unlimited' : formatData(b.dataAmountMB);
  // Partner Point sale: this account is the shop — name the walk-in customer.
  const walkIn = isPartnerPointBooking(o) ? bookingCustomer(o) : null;
  const live = useLiveUsage(o._id, o.status === 'active' && !b.isUnlimited);
  const usage = !b.isUnlimited && o.status === 'active' ? usageWithLive(o, live) : null;
  const leftPct = usage ? Math.max(0, 100 - usage.percent) : 0;
  const low = usage ? leftPct <= 20 : false;
  const daysLeft = o.status === 'active' ? daysLabel(o as any, live) : null;
  const issued = ['active', 'pending_kyc', 'completed'].includes(o.status);
  const needsKyc = !!o.kyc?.required && issued && o.kyc.status !== 'approved' && o.kyc.status !== 'submitted';
  const creating = o.status === 'processing' || o.status === 'pending_validation';
  const line = isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';

  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.card, { backgroundColor: themeColors.surface, borderColor: line }, past && { opacity: 0.78 }]}
      accessibilityRole="button"
      accessibilityLabel={`${b.countryName ?? 'eSIM'} eSIM, ${st.label}${usage ? `, ${formatData(usage.remainingMB)} left` : ''}`}
    >
      <View style={styles.cardTop}>
        <View style={styles.flag}><CountryFlag countryCode={b.country} size={30} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.country, { color: themeColors.text }]} numberOfLines={1}>{b.countryName || b.country || 'eSIM'}</Text>
          <Text style={[styles.meta, { color: themeColors.textSecondary }]} numberOfLines={1}>
            {dataLabel}{b.durationDays ? ` · ${b.durationDays} days` : ''} · {inr(o.pricing?.sellingPrice ?? 0)}
          </Text>
          {!!walkIn?.name && (
            <Text style={[styles.meta, { color: themeColors.textSecondary }]} numberOfLines={1}>
              For {walkIn.name}{walkIn.phone ? ` · ${walkIn.phone}` : ''}
            </Text>
          )}
          <PartnerPointBadge bookedVia={o.bookedVia} style={{ marginTop: 4 }} />
        </View>
        <View style={[styles.status, { backgroundColor: st.bg }]}>
          <View style={[styles.dot, { backgroundColor: st.dot }]} />
          <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
        </View>
      </View>

      {usage ? (
        <View style={[styles.usage, { borderTopColor: line }]}>
          <EsimUsageRing leftPct={leftPct} size={58} stroke={6} low={low} center={`${leftPct}%`} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.usageBig, { color: themeColors.text }]}>
              {formatData(usage.remainingMB)} left
              <Text style={[styles.usageOf, { color: themeColors.textSecondary }]}> of {formatData(usage.totalMB)}</Text>
            </Text>
            <Text style={[styles.usageSub, { color: low ? '#C2410C' : themeColors.textSecondary }]}>
              {low ? (daysLeft ? `Running low · ${daysLeft.toLowerCase()}` : 'Running low · tap to top up') : daysLeft ?? (live ? 'Live usage' : 'Last checked usage')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.textTertiary} />
        </View>
      ) : needsKyc ? (
        <View style={[styles.nudge, { backgroundColor: isDarkMode ? 'rgba(245,158,11,0.14)' : '#FFFBEB' }]}>
          <Ionicons name="id-card-outline" size={16} color="#B45309" />
          <Text style={[styles.nudgeText, { color: isDarkMode ? '#FCD34D' : '#92400E' }]}>Add your passport to switch this eSIM on</Text>
          <Text style={[styles.nudgeCta, { color: isDarkMode ? '#FCD34D' : '#B45309' }]}>Add</Text>
        </View>
      ) : creating ? (
        <View style={[styles.nudge, { backgroundColor: isDarkMode ? 'rgba(59,130,246,0.14)' : '#EFF6FF' }]}>
          <ActivityIndicator size="small" color="#3B82F6" />
          <Text style={[styles.nudgeText, { color: isDarkMode ? '#93C5FD' : '#1D4ED8' }]}>Creating your eSIM…</Text>
        </View>
      ) : o.status === 'active' ? (
        <View style={[styles.nudge, { backgroundColor: isDarkMode ? 'rgba(16,185,129,0.14)' : '#ECFDF5' }]}>
          <Ionicons name="qr-code-outline" size={16} color="#10B981" />
          <Text style={[styles.nudgeText, { color: isDarkMode ? '#6EE7B7' : '#047857' }]}>
            {b.isUnlimited ? 'Unlimited data · ' : ''}Ready · install before you fly
          </Text>
          <Text style={[styles.nudgeCta, { color: isDarkMode ? '#6EE7B7' : '#047857' }]}>Install</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0f172a', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  topTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  topSub: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  buyMore: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  buyMoreText: { fontSize: 12.5, fontWeight: '800' },

  body: { paddingHorizontal: 16, paddingTop: 4, gap: 12, paddingBottom: 40 },
  group: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2, marginLeft: 4 },

  centre: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 48 },
  msg: { fontSize: 14, textAlign: 'center', paddingHorizontal: 16 },
  emptyIcon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '800' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 999 },
  ctaText: { fontSize: 14, fontWeight: '800' },

  card: { borderRadius: 22, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#0f172a', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  flag: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    shadowColor: '#0f172a', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  country: { fontSize: 16.5, fontWeight: '800', letterSpacing: -0.3 },
  meta: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '800' },

  usage: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  usageBig: { fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },
  usageOf: { fontSize: 12.5, fontWeight: '600' },
  usageSub: { fontSize: 12.5, fontWeight: '700' },

  nudge: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginBottom: 14, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14 },
  nudgeText: { flex: 1, fontSize: 12.5, fontWeight: '700' },
  nudgeCta: { fontSize: 12.5, fontWeight: '900' },
});

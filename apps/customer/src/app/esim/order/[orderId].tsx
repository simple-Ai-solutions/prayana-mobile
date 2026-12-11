// eSIM order detail — the mobile port of app/esim/order/[orderId]/page.jsx.
//
// This route did not exist. My eSIMs listed orders but had nowhere to send you,
// so after buying an eSIM there was no way to reach the QR code and install it.
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { ScrollView, TouchableOpacity } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  useTheme,
  spacing,
  fontSize,
  fontWeight,
  borderRadius,
  PartnerPointBadge,
  isPartnerPointBooking,
  bookingCustomer,
  paymentMethodLabel,
} from '@prayana/shared-ui';
import { esimAPI } from '@prayana/shared-services';
import { formatData } from '../../../lib/esim';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { bookColors } from '../../../lib/bookButton';
import { goBack } from '../../../lib/goBack';
import { countryImage } from '../../../lib/countryAssets';
import { PassTear, inr } from '../../../components/esim/EsimPass';
import { EsimRateCard } from '../../../components/esim/EsimReviews';
import { EsimAskAi, EsimStatusTracker, EsimUsageRing, daysLabel, orderSteps, useLiveUsage, usageWithLive } from '../../../components/esim/EsimLive';
import { EsimOrder, resolveEsim, statusStyle } from '../../../lib/esimOrder';
import { CountryFlag } from '../../../components/esim/CountryFlag';
import { EsimQRCode } from '../../../components/esim/EsimQRCode';
import { EsimInstallGuide } from '../../../components/esim/EsimInstallGuide';
import { EsimRechargeSection } from '../../../components/esim/EsimRechargeSection';
import { useInstallStatus, EsimInvoiceButton, EsimTroubleshoot } from '../../../components/esim/EsimOrderExtras';
import { EsimInstallCard, lpaOf } from '../../../components/esim/EsimInstallCard';
import { EsimKycUpload } from '../../../components/esim/EsimKycUpload';


// Dev-only sample orders to check each state without buying an eSIM:
//   prayana://esim/order/sample?paid=1      issued, ready to install
//   prayana://esim/order/sample-kyc          issued Matrix order needing passport
//   prayana://esim/order/sample-wait?paid=1  just paid, still being created
const SAMPLE_BASE: EsimOrder = {
  _id: 'sample',
  orderReference: 'ESIM-SAMPLE01',
  status: 'active',
  provider: 'esimgo',
  createdAt: new Date().toISOString(),
  bundle: { country: 'TH', countryName: 'Thailand', dataAmountMB: 5000, durationDays: 15 },
  pricing: { sellingPrice: 899 },
  payment: { status: 'paid', paidAt: new Date().toISOString() },
  fulfillment: { iccid: '8900000000000000001', smdpAddress: 'rsp.example.com', activationCode: 'SAMPLE-ACTIVATION-CODE', bundleState: 'unknown' },
  kyc: { required: false, status: 'not_required' },
};
const SAMPLE_ORDERS: Record<string, EsimOrder> = __DEV__ ? {
  sample: SAMPLE_BASE,
  'sample-kyc': { ...SAMPLE_BASE, _id: 'sample-kyc', provider: 'matrix', status: 'pending_kyc', kyc: { required: true, status: 'pending' } },
  'sample-wait': { ...SAMPLE_BASE, _id: 'sample-wait', status: 'processing', fulfillment: {} },
  'sample-used': { ...SAMPLE_BASE, _id: 'sample-used', fulfillment: { ...SAMPLE_BASE.fulfillment, bundleState: 'in_use', remainingDataMB: 3200, expiresAt: new Date(Date.now() + 5.3 * 86_400_000).toISOString(), validityEstimated: true } as any },
} : {};

export default function EsimOrderScreen() {
  const router = useRouter();
  const { themeColors, isDarkMode } = useTheme();
  const { orderId, paid } = useLocalSearchParams<{ orderId: string; paid?: string }>();
  // Arrived straight from a successful payment.
  const justPaid = paid === '1';

  const [order, setOrder] = useState<EsimOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const isSample = __DEV__ && !!orderId && !!SAMPLE_ORDERS[orderId];
  const installStatus = useInstallStatus(isSample ? undefined : (orderId as string | undefined), order?.status === 'active');

  const load = useCallback(async () => {
    if (!orderId) return;
    setError('');
    if (__DEV__ && SAMPLE_ORDERS[orderId]) {
      setOrder(SAMPLE_ORDERS[orderId]);
      return;
    }
    try {
      const res: any = await esimAPI.getOrderById(orderId);
      const found: EsimOrder | null = res?.data ?? null;
      if (!found) {
        setError('Order not found.');
        return;
      }
      setOrder(found);
    } catch {
      setError("Couldn't load this order. Please try again.");
    }
  }, [orderId]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  // An active eSIM's usage moves, so refresh it while the screen is open —
  // but only while active, or we would poll a completed order forever.
  useEffect(() => {
    if (order?.status !== 'active') return;
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [order?.status, load]);

  // Just paid: the provider is still issuing the eSIM. Check every few seconds
  // so the install button appears by itself (for about two minutes).
  const waiting = order?.status === 'processing' || order?.status === 'pending_validation'
    || (justPaid && order?.status === 'pending_payment');
  useEffect(() => {
    if (!waiting) return;
    let n = 0;
    const id = setInterval(() => { n += 1; if (n > 30) clearInterval(id); else load(); }, 4000);
    return () => clearInterval(id);
  }, [waiting, load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const live = useLiveUsage(orderId as string | undefined, !isSample && order?.status === 'active');
  const pageBg = isDarkMode ? themeColors.background : '#F5F6F8';
  const bk = bookColors(isDarkMode);
  const card = [styles.card, { backgroundColor: themeColors.surface, borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }];
  const sectionHead = (title: string, sub: string | null, icon: keyof typeof Ionicons.glyphMap, tint: { bg: string; ink: string }) => (
    <View style={styles.stepHead}>
      <View style={[styles.stepIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : tint.bg }]}>
        <Ionicons name={icon} size={18} color={isDarkMode ? '#fff' : tint.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: themeColors.text }]}>{title}</Text>
        {sub ? <Text style={[styles.muted, { color: themeColors.textSecondary }]}>{sub}</Text> : null}
      </View>
    </View>
  );
  const topBar = (o: EsimOrder | null) => (
    <View style={[styles.topBar, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <TouchableOpacity onPress={() => goBack('/esim/my-orders')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={[styles.round, { backgroundColor: themeColors.surface }]} accessibilityRole="button" accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={21} color={themeColors.text} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={[styles.topBarTitle, { color: themeColors.text }]}>Your eSIM</Text>
        {o?.orderReference ? <Text style={[styles.topBarSub, { color: themeColors.textSecondary }]} numberOfLines={1}>{o.orderReference}</Text> : null}
      </View>
      <TouchableOpacity onPress={() => router.push('/esim/my-orders')} style={[styles.mine, { backgroundColor: themeColors.surface }]} accessibilityRole="button">
        <Ionicons name="albums-outline" size={14} color={themeColors.text} />
        <Text style={[styles.mineText, { color: themeColors.text }]}>All eSIMs</Text>
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom']}>
        {topBar(null)}
        <View style={styles.centre}>
          <ActivityIndicator size="large" color={themeColors.text} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !order) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom']}>
        {topBar(null)}
        <View style={styles.centre}>
          <Ionicons name="alert-circle-outline" size={40} color={themeColors.textTertiary} />
          <Text style={[styles.errorText, { color: themeColors.textSecondary }]}>
            {error || 'Order not found.'}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setLoading(true);
              load().finally(() => setLoading(false));
            }}
            style={[styles.retry, { backgroundColor: bk.bg }]}
            accessibilityRole="button"
          >
            <Text style={[styles.retryText, { color: bk.fg }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const esim = resolveEsim(order);
  const st = statusStyle(order.status);
  const bundle = order.bundle ?? {};
  const totalMB = bundle.dataAmountMB;
  const usage = usageWithLive(order, live);
  const leftPct = usage ? Math.max(0, 100 - usage.percent) : 0;
  const low = !!usage && leftPct <= 20;
  const daysLeft = daysLabel(order as any, live);

  // The QR is only meaningful once the provider has issued the profile.
  const canInstall =
    ['active', 'completed', 'pending_kyc'].includes(order.status) &&
    (esim.installUrl || esim.smdpAddress || esim.base64QRCode);

  const showInstall = ['processing', 'pending_validation', 'active', 'pending_kyc'].includes(order.status)
    || (justPaid && order.status === 'pending_payment');

  const dataLabel = bundle.isUnlimited ? 'Unlimited' : formatData(totalMB);
  const bundleState = live?.bundleState ?? (order.fulfillment ?? order.esimGo)?.bundleState;
  // Already on the network: the install card's "do this now" no longer applies.
  const connected = bundleState === 'in_use' || bundleState === 'depleted' || bundleState === 'expired';
  const steps = orderSteps(order, {
    qrReady: !!canInstall,
    installed: installStatus?.installed === true,
    bundleState,
  });

  // Partner Point sale: this account is the shop; show the walk-in customer.
  const partnerPoint = isPartnerPointBooking(order);
  const walkIn = partnerPoint ? bookingCustomer(order) : null;
  // Old orders carry no method — they were all Razorpay, so say nothing.
  const paidVia = paymentMethodLabel(order.payment?.method);
  const iso = bundle.country?.toUpperCase();
  const img = countryImage(iso, 900);
  const name = bundle.countryName || bundle.country || 'eSIM';
  const paidINR = order.pricing?.sellingPrice ?? 0;
  const showUsage = ['active', 'pending_kyc', 'completed'].includes(order.status);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom']}>
      {topBar(order)}
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeColors.text} />
        }
      >
        {justPaid ? (
          <View style={[styles.paid, { backgroundColor: isDarkMode ? 'rgba(16,185,129,0.14)' : '#ECFDF5', borderColor: isDarkMode ? 'rgba(16,185,129,0.3)' : '#A7F3D0' }]}>
            <View style={styles.paidTick}><Ionicons name="checkmark" size={22} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.paidTitle, { color: isDarkMode ? '#A7F3D0' : '#065F46' }]}>Payment done</Text>
              <Text style={[styles.paidSub, { color: isDarkMode ? '#D1FAE5' : '#047857' }]}>
                {inr(paidINR)} paid · your QR code is also sent to your email
              </Text>
            </View>
          </View>
        ) : null}

        {/* The plan as a ticket, with where the order is on the stub. */}
        <View style={card}>
          <View style={styles.hero}>
            <LinearGradient colors={['#1E3A8A', '#0F172A']} style={StyleSheet.absoluteFill} />
            {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} /> : null}
            <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
            <View style={styles.heroTop}>
              <View style={styles.glass}><Ionicons name="cellular" size={12} color="#fff" /><Text style={styles.glassText}>eSIM</Text></View>
              <View style={[styles.statusPill, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>
                <View style={[styles.dot, { backgroundColor: st.dot }]} />
                <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
              </View>
            </View>
            <View style={styles.heroBottom}>
              <View style={{ flex: 1 }}>
                <View style={styles.heroName}>
                  {iso ? <View style={styles.heroFlag}><CountryFlag countryCode={iso} size={20} /></View> : null}
                  <Text style={styles.heroTitle} numberOfLines={1}>{name}</Text>
                </View>
                <Text style={styles.heroSub} numberOfLines={1}>{dataLabel} · {bundle.durationDays ?? '—'} days</Text>
              </View>
              <Text style={styles.heroPrice}>{inr(paidINR)}</Text>
            </View>
          </View>
          <PassTear background={pageBg} />
          <View style={styles.trackerWrap}>
            <EsimStatusTracker steps={steps} />
          </View>
          <PartnerPointBadge bookedVia={order.bookedVia} style={{ marginHorizontal: 16, marginBottom: 12 }} />
        </View>

        {/* Install first: it's the one thing to do after paying. */}
        {showInstall && !connected ? (
          <EsimInstallCard
            lpa={lpaOf(esim)}
            ready={!!canInstall}
            installed={installStatus?.installed === true}
          />
        ) : null}

        <EsimKycUpload
          orderId={String(orderId)}
          kyc={order.kyc}
          issued={['active', 'pending_kyc', 'completed'].includes(order.status)}
          onDone={load}
        />

        {/* Data left — live from the provider every minute while active. */}
        {showUsage ? (
          <View style={[card, styles.section]}>
            {sectionHead('Data', live ? 'Live · updates every minute' : 'From your last check', 'cellular-outline', { bg: '#E5F1FF', ink: '#1D4ED8' })}
            {bundle.isUnlimited ? (
              <View style={styles.usageRow}>
                <View style={[styles.unlim, { backgroundColor: isDarkMode ? 'rgba(16,185,129,0.14)' : '#ECFDF5' }]}>
                  <Ionicons name="infinite" size={26} color="#10B981" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.usageBig, { color: themeColors.text }]}>Unlimited data</Text>
                  <Text style={[styles.muted, { color: themeColors.textSecondary }]}>
                    {daysLeft ?? (connected ? 'Usage from your provider' : `Valid ${bundle.durationDays ?? '—'} days from first use`)}
                  </Text>
                </View>
              </View>
            ) : usage ? (
              <View style={styles.usageRow}>
                <EsimUsageRing leftPct={leftPct} size={86} stroke={9} low={low} center={`${leftPct}%`} sub="left" />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.usageBig, { color: themeColors.text }]}>{formatData(usage.remainingMB)} left</Text>
                  <Text style={[styles.muted, { color: themeColors.textSecondary }]}>
                    {formatData(usage.usedMB)} used of {formatData(usage.totalMB)}
                  </Text>
                  <Text style={[styles.muted, { color: low ? '#C2410C' : themeColors.textSecondary, fontWeight: '700' }]}>
                    {low ? 'Running low — top up below' : daysLeft ?? (connected ? 'Usage from your provider' : `Valid ${bundle.durationDays ?? '—'} days from first use`)}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.usageRow}>
                <EsimUsageRing leftPct={0} size={86} stroke={9} center={dataLabel} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.usageBig, { color: themeColors.text }]}>Not connected yet</Text>
                  <Text style={[styles.muted, { color: themeColors.textSecondary }]}>
                    Usage shows here once the eSIM connects at your destination. Your days start then too.
                  </Text>
                </View>
              </View>
            )}
          </View>
        ) : null}

        {/* Recharge / top-up — active Matrix eSIMs only (web parity). */}
        <EsimRechargeSection
          orderId={String(orderId)}
          isMatrix={esim.isMatrix}
          status={order.status}
          onRecharged={load}
        />

        {/* QR code — for installing on another phone, or where one-tap doesn't open */}
        {canInstall && (
          <EsimQRCode
            installUrl={esim.installUrl}
            smdpAddress={esim.smdpAddress}
            activationCode={esim.activationCode}
            iccid={esim.iccid}
            base64QRCode={esim.base64QRCode}
          />
        )}

        {(order.status === 'active' || order.status === 'processing' || order.status === 'pending_kyc') ? (
          <EsimAskAi
            title="eSIM not working? Ask AI"
            sub="Get step-by-step help for your phone"
            message={`My ${name} eSIM (${dataLabel}, ${bundle.durationDays ?? ''} days, order ${order.orderReference ?? ''}) is not working. Its status is "${st.label}"${usage ? ` and it shows ${formatData(usage.remainingMB)} left` : ''}. What should I check on my phone?`}
          />
        ) : null}

        {/* Rating: once the plan has actually been used (or is finished). */}
        {!partnerPoint && (order.status === 'completed' || (order.status === 'active' && (isSample || usage))) ? (
          <EsimRateCard orderId={order._id} sample={isSample} />
        ) : null}

        {/* Order details */}
        <View style={[card, styles.section]}>
          {sectionHead('Order details', null, 'receipt-outline', { bg: '#FFF0E5', ink: '#C2410C' })}
          <View>
            <Row label="Reference" value={order.orderReference} mono />
            {partnerPoint && <Row label="Customer" value={walkIn?.name} />}
            {partnerPoint && <Row label="Customer phone" value={walkIn?.phone} mono />}
            <Row label="ICCID" value={esim.iccid} mono />
            <Row label="Mobile number" value={esim.mobileNumber} mono />
            <Row
              label="Ordered"
              value={
                order.createdAt
                  ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                  : undefined
              }
            />
            <Row label="Paid via" value={paidVia} />
            {order.pricing?.couponCode ? (
              <Row
                label={`Promo ${order.pricing.couponCode}`}
                value={order.pricing.discount ? `−${inr(order.pricing.discount)}` : 'Applied'}
              />
            ) : null}
            <Row label="Total paid" value={inr(paidINR)} bold />
          </View>
        </View>

        {order.payment?.status === 'paid' || order.payment?.paidAt ? (
          <EsimInvoiceButton orderId={order._id ?? (orderId as string)} reference={order.orderReference} />
        ) : null}

        {(order.status === 'active' || order.status === 'processing') && <EsimInstallGuide />}
        {(order.status === 'active' || order.status === 'processing') && <EsimTroubleshoot />}
      </ScrollView>
    </SafeAreaView>
  );
}

/** A label/value row. Renders nothing when the value is absent — no "—" filler. */
const Row: React.FC<{ label: string; value?: string | null; mono?: boolean; bold?: boolean }> = ({
  label,
  value,
  mono,
  bold,
}) => {
  const { themeColors } = useTheme();
  if (!value) return null;
  return (
    <View style={[styles.row, { borderTopColor: themeColors.border }]}>
      <Text style={[styles.rowLabel, { color: themeColors.textSecondary }]}>{label}</Text>
      <Text
        style={[
          styles.rowValue,
          { color: themeColors.text },
          mono && styles.mono,
          bold && { fontWeight: fontWeight.bold },
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: spacing.lg, paddingTop: 4, gap: 14, paddingBottom: spacing['2xl'] },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  errorText: { fontSize: fontSize.sm, textAlign: 'center' },
  retry: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: 999 },
  retryText: { fontSize: fontSize.sm, fontWeight: fontWeight.bold },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.lg, paddingTop: 6, paddingBottom: 10 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0f172a', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  topBarTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  topBarSub: { fontSize: 11.5, fontWeight: '600', marginTop: 1, fontFamily: 'Courier' },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 8,
    shadowColor: '#0f172a', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  mineText: { fontSize: 12.5, fontWeight: '700' },

  card: { borderRadius: 22, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#0f172a', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  section: { padding: spacing.md, gap: 12 },

  hero: { height: 150, justifyContent: 'space-between', padding: 14 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  glass: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.22)', borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  glassText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 11.5, fontWeight: '800' },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  heroName: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroFlag: { borderRadius: 4, overflow: 'hidden' },
  heroTitle: { color: '#fff', fontSize: 25, fontWeight: '900', letterSpacing: -0.6, flexShrink: 1 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  heroPrice: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  trackerWrap: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 16 },

  stepHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  stepIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  muted: { fontSize: 12.5, lineHeight: 17 },

  usageRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  usageBig: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  unlim: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },

  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: fontSize.sm },
  rowValue: { flex: 1, fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textAlign: 'right' },
  mono: { fontFamily: 'Courier', fontSize: fontSize.xs },

  paid: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: 20, padding: 14 },
  paidTick: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' },
  paidTitle: { fontSize: 18, fontWeight: '900', letterSpacing: -0.4 },
  paidSub: { fontSize: 12.5, marginTop: 2, fontWeight: '600' },
});

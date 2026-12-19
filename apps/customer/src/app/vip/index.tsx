// /vip — VIP membership upgrade + checkout, the mobile port of the web
// app/vip/VipUpgradeClient + VipCheckoutClient. ₹999/year: unlimited AI
// itineraries, 12% off every booking, +500 credits, and more. Payment is
// hybrid — redeem Planner Credits first, pay the rest via Razorpay (if credits
// cover the full ₹999 the server upgrades synchronously, no payment sheet).
//
// Look: the "VIP membership · option B" design (dark, gold accents, a photo
// hero, perks in one card, a gold sticky button and result sheets).
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Image, Modal, Pressable } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { membershipAPI, openCheckout } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { ENV } from '../../config/env';
import { goBack } from '../../lib/goBack';

const VIP_PRICE = 999;

// The design's palette
const BG = '#0b0f10';
const GOLD = '#ffe135';
const GOLD_DEEP = '#ffc400';
const TEXT = '#f9fafb';
const SOFT = '#c9ced6';
const MUTED = '#9ca3af';
const GLASS = 'rgba(255,255,255,0.06)';
const GLASS_LINE = 'rgba(255,255,255,0.08)';
const GOLD_TINT = 'rgba(255,225,53,0.12)';

type Icon = keyof typeof Ionicons.glyphMap;

// The four at a glance, each one a real VIP benefit from the list below
const HIGHLIGHTS: { icon: Icon; title: string; body: string }[] = [
  { icon: 'pricetag-outline', title: 'Member prices', body: '12% off packages, stays, activities' },
  { icon: 'chatbubble-outline', title: 'Priority help', body: 'Replies within 4 working hours' },
  { icon: 'wallet-outline', title: '+500 credits', body: 'Banked on purchase and renewal' },
  { icon: 'sparkles-outline', title: 'Unlimited AI plans', body: 'No credit charge per plan' },
];

const PERKS: { icon: Icon; title: string; body: string }[] = [
  {
    icon: 'infinite',
    title: 'Unlimited AI Quick Itineraries',
    body: 'Plan as many trips as you want — no 5-credit charge per plan.',
  },
  {
    icon: 'pricetag-outline',
    title: '12% off every booking',
    body: 'Automatic discount on activities, eSIMs, transport, packages, hotels.',
  },
  {
    icon: 'wallet-outline',
    title: '+500 Planner Credits up-front',
    body: 'Banked instantly on purchase and every renewal.',
  },
  {
    icon: 'trending-up',
    title: '5 Travel Credits per ₹100 spent',
    body: 'Highest-tier earn rate — every booking sends value back to your wallet.',
  },
  {
    icon: 'people-outline',
    title: 'Skip the collab join fee',
    body: 'Join unlimited trips from friends and family at zero credit cost.',
  },
  {
    icon: 'flash-outline',
    title: 'Priority AI generation',
    body: 'Skip the queue — premium model, faster, richer day-by-day plans.',
  },
  {
    icon: 'ribbon-outline',
    title: 'VIP badge across the app',
    body: 'Profile, community answers, share links — your name carries a Crown.',
  },
  {
    icon: 'headset-outline',
    title: 'Priority customer support',
    body: 'Direct line to the team. Replies within 4 working hours.',
  },
  {
    icon: 'lock-closed-outline',
    title: 'Anti-downgrade lock',
    body: 'Your VIP perks stay active the full 365 days you paid for.',
  },
  {
    icon: 'star-outline',
    title: 'Founder pricing locked forever',
    body: "Renew at today's ₹999 no matter what the public price becomes.",
  },
];

type Sheet = { title: string; body: string; good: boolean } | null;

const inr = (n: number) => n.toLocaleString('en-IN');

export default function VipScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const signedIn = !!user && (user as any).uid !== 'guest-user';

  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [credits, setCredits] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res: any = await membershipAPI.getStatus();
      const s = res?.data || res;
      setStatus(s);
      // Default to applying as many credits as can go towards the price
      setCredits(Math.min(s?.creditsBalance ?? 0, VIP_PRICE));
    } catch {
      // keep the page usable; upgrade will error clearly if needed
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const isVip = !!status?.isVip;
  const balance = status?.creditsBalance ?? 0;
  const maxCredits = Math.min(balance, VIP_PRICE);
  const useCredits = credits > 0;
  const cashDue = Math.max(0, VIP_PRICE - credits);

  const handleUpgrade = useCallback(async () => {
    if (!signedIn) {
      router.push('/(auth)/login');
      return;
    }
    setSubmitting(true);
    try {
      // 1) Create the upgrade order (credits applied server-side).
      const initRes: any = await membershipAPI.createUpgradeOrder(credits);
      if (!initRes?.success) {
        setSheet({
          title: 'Upgrade unavailable',
          body: initRes?.message || 'Please try again.',
          good: false,
        });
        return;
      }
      const data = initRes.data || {};

      // 2) Credits covered the full price → already upgraded, no payment.
      if (data.upgraded) {
        await loadStatus();
        setSheet({ title: 'You’re VIP!', body: 'Your VIP benefits are now active.', good: true });
        return;
      }

      // 3) Pay the remaining cash via Razorpay.
      const result = await openCheckout({
        keyId: data.keyId || ENV.razorpayKeyId,
        orderId: data.orderId,
        amountInPaise: data.cashDuePaisa ?? data.amountPaisa ?? cashDue * 100,
        currency: data.currency || 'INR',
        name: 'PrayanaAI VIP',
        description: 'VIP membership · 1 year',
        themeColor: '#111111',
        prefill: { email: user?.email || undefined, name: user?.displayName || undefined },
        notes: { membership: 'vip-1year', creditsToApply: String(credits) },
      });
      if (result.status === 'cancelled') return;
      if (result.status === 'failed') {
        setSheet({
          title: 'Payment failed',
          body: result.reason || 'Please try again.',
          good: false,
        });
        return;
      }

      // 4) Verify → finalise VIP.
      const verifyRes: any = await membershipAPI.verifyUpgrade({
        orderId: result.orderId,
        paymentId: result.paymentId,
        signature: result.signature,
      });
      if (verifyRes?.success) {
        setStatus(verifyRes.data || verifyRes);
        setSheet({ title: 'You’re VIP!', body: 'Your VIP benefits are now active.', good: true });
      } else {
        setSheet({
          title: 'Almost there',
          body: verifyRes?.message || 'Payment captured — VIP will activate shortly.',
          good: true,
        });
      }
    } catch (e: any) {
      setSheet({
        title: 'Something went wrong',
        body: e?.message || 'Please try again.',
        good: false,
      });
    } finally {
      setSubmitting(false);
    }
  }, [signedIn, user, credits, cashDue, loadStatus]);

  const cta = !signedIn
    ? 'Sign in to go VIP'
    : isVip
      ? `Renew for ₹${inr(cashDue)}`
      : useCredits
        ? `Go VIP · Pay ₹${inr(cashDue)}`
        : `Go VIP · ₹${VIP_PRICE}`;

  return (
    <SafeAreaView style={styles.safe} edges={[]}>
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 150 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* Photo hero fading into the page */}
        <View style={styles.heroPhoto} pointerEvents="none">
          <Image
            source={require('../../../assets/vip/hero.jpg')}
            style={styles.heroImg}
            resizeMode="cover"
          />
          <LinearGradient
            colors={['rgba(11,15,16,0.35)', 'rgba(11,15,16,0)', 'rgba(11,15,16,0.55)', BG]}
            locations={[0, 0.3, 0.65, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>

        <View style={[styles.content, { paddingTop: insets.top + 12 }]}>
          <View style={styles.topRow}>
            <View style={styles.badge}>
              <Ionicons name="diamond" size={13} color={GOLD} />
              <Text style={styles.badgeText}>PRAYANA VIP</Text>
            </View>
            <Pressable
              onPress={() => goBack()}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={styles.close}
              hitSlop={6}
            >
              <Ionicons name="close" size={20} color="#fff" />
            </Pressable>
          </View>

          <View style={styles.headline}>
            <Text style={styles.h1} accessibilityRole="header">
              Travel like an <Text style={styles.h1Serif}>insider</Text>
            </Text>
            <Text style={styles.lede}>
              Better prices, a human on call and fewer surprises on every trip.
            </Text>
          </View>

          {loading ? (
            <View style={styles.loading} accessibilityLabel="Loading">
              <ActivityIndicator size="large" color={GOLD} />
            </View>
          ) : (
            <>
              {/* Price */}
              <View style={[styles.card, styles.priceCard]}>
                <View style={styles.row}>
                  <View style={[styles.iconDot, { width: 46, height: 46 }]}>
                    <Ionicons name="star" size={22} color={GOLD} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{isVip ? 'You’re a VIP member' : 'Go VIP'}</Text>
                    <Text style={styles.cardSub}>
                      {isVip
                        ? 'Enjoy all VIP benefits'
                        : 'Unlimited AI trips, 12% off everything, and more — for a full year.'}
                    </Text>
                  </View>
                </View>
                {isVip && status?.daysRemaining != null && (
                  <View style={styles.daysPill}>
                    <Ionicons name="time-outline" size={13} color={GOLD} />
                    <Text style={styles.daysText}>{status.daysRemaining} days remaining</Text>
                  </View>
                )}
                <View style={styles.priceRow}>
                  <Text style={styles.price}>₹{VIP_PRICE}</Text>
                  <Text style={styles.priceUnit}>/ year</Text>
                </View>
                <Text style={styles.priceNote}>≈ ₹4,500 in annual value · founder pricing</Text>
              </View>

              {/* At a glance */}
              <View style={styles.grid}>
                {HIGHLIGHTS.map((h) => (
                  <View key={h.title} style={styles.tile}>
                    <View style={styles.iconDot}>
                      <Ionicons name={h.icon} size={19} color={GOLD} />
                    </View>
                    <Text style={styles.tileTitle}>{h.title}</Text>
                    <Text style={styles.tileBody}>{h.body}</Text>
                  </View>
                ))}
              </View>

              {/* Every benefit */}
              <Text style={styles.h2} accessibilityRole="header">
                VIP benefits
              </Text>
              <View style={styles.card}>
                {PERKS.map((p, i) => (
                  <View key={p.title} style={[styles.perk, i > 0 && styles.perkLine]}>
                    <View style={styles.iconDot}>
                      <Ionicons name={p.icon} size={19} color={GOLD} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.perkTitle}>{p.title}</Text>
                      <Text style={styles.perkBody}>{p.body}</Text>
                    </View>
                  </View>
                ))}
              </View>

              {/* Planner Credits towards the price */}
              {signedIn && maxCredits > 0 && (
                <View style={[styles.card, styles.creditsCard]}>
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.perkTitle}>Use Planner Credits</Text>
                      <Text style={styles.perkBody}>
                        Apply {inr(maxCredits)} credits · Balance {inr(balance)}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setCredits(useCredits ? 0 : maxCredits)}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: useCredits }}
                      accessibilityLabel="Use Planner Credits"
                      style={styles.switchHit}
                    >
                      <View
                        style={[styles.switchTrack, useCredits && { backgroundColor: GOLD_DEEP }]}
                      >
                        <View
                          style={[
                            styles.switchThumb,
                            useCredits && { transform: [{ translateX: 20 }] },
                          ]}
                        />
                      </View>
                    </Pressable>
                  </View>
                  {useCredits && (
                    <View style={styles.creditsDue}>
                      <Text style={styles.creditsApplied}>−{inr(credits)} credits</Text>
                      <Text style={styles.creditsPay}>Pay ₹{inr(cashDue)}</Text>
                    </View>
                  )}
                </View>
              )}

              {/* Tiers and how credits work */}
              <Pressable
                onPress={() => router.push('/profile/membership' as any)}
                accessibilityRole="link"
                style={({ pressed }) => [
                  styles.card,
                  styles.linkCard,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <View style={styles.iconDot}>
                  <Ionicons name="ribbon-outline" size={19} color={GOLD} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.perkTitle}>Membership tiers and credits</Text>
                  <Text style={styles.perkBody}>See your tier, balance and how credits work</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={SOFT} />
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>

      {/* Keep the clock and battery readable over scrolled text */}
      <LinearGradient
        colors={[BG, 'rgba(11,15,16,0)']}
        locations={[0.55, 1]}
        style={[styles.statusFade, { height: insets.top + 16 }]}
        pointerEvents="none"
      />

      {/* Sticky gold button */}
      {!loading && (
        <LinearGradient
          colors={['rgba(11,15,16,0)', BG]}
          locations={[0, 0.34]}
          style={[styles.footer, { paddingBottom: 18 + insets.bottom }]}
        >
          <Pressable
            onPress={handleUpgrade}
            disabled={submitting}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
          >
            <LinearGradient colors={[GOLD, GOLD_DEEP]} style={styles.ctaFill}>
              {submitting ? (
                <ActivityIndicator color="#222" />
              ) : (
                <Text style={styles.ctaText}>{cta}</Text>
              )}
            </LinearGradient>
          </Pressable>
          <Text style={styles.footNote}>One payment · VIP for 365 days</Text>
        </LinearGradient>
      )}

      {/* Result of an upgrade */}
      <Modal
        visible={!!sheet}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <Pressable style={styles.scrim} onPress={() => setSheet(null)} accessibilityLabel="Close" />
        {sheet && (
          <View
            style={[styles.sheet, { paddingBottom: 24 + insets.bottom }]}
            accessibilityRole="alert"
          >
            <View style={styles.grab} />
            <View style={[styles.row, { alignItems: 'flex-start' }]}>
              <View
                style={[styles.sheetIcon, { backgroundColor: sheet.good ? '#dcfce7' : '#fee2e2' }]}
              >
                <Ionicons
                  name={sheet.good ? 'checkmark' : 'alert-circle-outline'}
                  size={22}
                  color={sheet.good ? '#15803d' : '#b91c1c'}
                />
              </View>
              <View style={{ flex: 1, paddingTop: 2 }}>
                <Text style={styles.sheetTitle}>{sheet.title}</Text>
                <Text style={styles.sheetBody}>{sheet.body}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => setSheet(null)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.sheetBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.sheetBtnText}>OK</Text>
            </Pressable>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  heroPhoto: { position: 'absolute', left: 0, right: 0, top: 0, height: 360 },
  heroImg: { width: '100%', height: '100%', opacity: 0.7 },
  content: { paddingHorizontal: 20, gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(17,24,39,0.55)',
  },
  badgeText: { color: GOLD, fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(17,24,39,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  headline: { marginTop: 92, gap: 10 },
  h1: { color: TEXT, fontSize: 36, lineHeight: 42, fontWeight: '900', letterSpacing: -0.7 },
  h1Serif: { fontFamily: 'serif', fontWeight: '800', fontStyle: 'italic', color: GOLD },
  lede: { color: '#b6bcc4', fontSize: 14, lineHeight: 20 },
  loading: { height: 320, alignItems: 'center', justifyContent: 'center' },

  card: { borderRadius: 24, backgroundColor: GLASS, borderWidth: 1, borderColor: GLASS_LINE },
  priceCard: { padding: 18, gap: 6 },
  iconDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: GOLD_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: TEXT, fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.3 },
  cardSub: { color: SOFT, fontSize: 13, lineHeight: 18, marginTop: 2 },
  daysPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    height: 28,
    marginTop: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,225,53,0.14)',
  },
  daysText: { color: GOLD, fontSize: 12, fontWeight: '800' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 10 },
  price: { color: GOLD, fontSize: 32, lineHeight: 38, fontWeight: '900', letterSpacing: -0.6 },
  priceUnit: { color: SOFT, fontSize: 14, fontWeight: '600' },
  priceNote: { color: SOFT, fontSize: 12, lineHeight: 17, fontWeight: '600' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48.5%',
    flexGrow: 1,
    flexBasis: '45%',
    padding: 14,
    gap: 8,
    borderRadius: 24,
    backgroundColor: GLASS,
    borderWidth: 1,
    borderColor: GLASS_LINE,
  },
  tileTitle: { color: TEXT, fontSize: 14, fontWeight: '700' },
  tileBody: { color: MUTED, fontSize: 12, lineHeight: 16, marginTop: -4 },

  h2: {
    color: TEXT,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    marginTop: 4,
    marginBottom: -8,
  },
  perk: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  perkLine: { borderTopWidth: 1, borderTopColor: GLASS_LINE },
  perkTitle: { color: TEXT, fontSize: 14, lineHeight: 19, fontWeight: '700' },
  perkBody: { color: '#b6bcc4', fontSize: 12, lineHeight: 17, marginTop: 2 },

  creditsCard: { paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  switchHit: { width: 60, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  switchTrack: {
    width: 52,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.22)',
    padding: 3,
  },
  switchThumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff' },
  creditsDue: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  creditsApplied: { color: GOLD, fontSize: 13, fontWeight: '800' },
  creditsPay: { color: TEXT, fontSize: 16, fontWeight: '800' },

  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },

  statusFade: { position: 'absolute', left: 0, right: 0, top: 0 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 28,
    paddingHorizontal: 20,
    gap: 10,
  },
  cta: {
    borderRadius: 999,
    overflow: 'hidden',
    shadowColor: GOLD_DEEP,
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  ctaFill: { height: 58, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#222222', fontSize: 16, fontWeight: '800' },
  footNote: { color: MUTED, fontSize: 12, textAlign: 'center' },

  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 20,
    gap: 14,
  },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#d1d5db' },
  sheetIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: { color: '#0f2422', fontSize: 19, lineHeight: 24, fontWeight: '800' },
  sheetBody: { color: '#3d4152', fontSize: 14, lineHeight: 20, marginTop: 4 },
  sheetBtn: {
    height: 52,
    borderRadius: 999,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

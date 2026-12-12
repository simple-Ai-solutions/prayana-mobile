import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme, colors, fontSize, fontWeight, spacing, borderRadius, shadow } from '@prayana/shared-ui';
import { fetchUserProfile, referralAPI } from '@prayana/shared-services';
import { tierOf, tierProgress } from '../../lib/tiers';
import { goBack } from '../../lib/goBack';

// The real VIP perks — the same list the /vip page sells (app/vip/index.tsx).
const BENEFITS = [
  { icon: 'pricetag-outline', text: '12% off every booking', color: '#f59e0b' },
  { icon: 'infinite-outline', text: 'Unlimited AI Quick Itineraries with Isha', color: '#f97316' },
  { icon: 'wallet-outline', text: '+500 Planner Credits up-front', color: '#8b5cf6' },
  { icon: 'trending-up-outline', text: '5 Travel Credits per ₹100 spent', color: '#059669' },
  { icon: 'headset-outline', text: 'Priority customer support', color: '#2EC4B6' },
  { icon: 'flash-outline', text: 'Priority AI generation', color: '#0ea5e9' },
];


export default function MembershipScreen() {
  const router = useRouter();
  const { isDarkMode, themeColors } = useTheme();

  // Real membership data from the backend profile — same fields the web
  // profile reads: membership.tier, loyaltyPoints ("Trip Coins") and the
  // Travel Credits wallet (membership.credits.balance, 1 credit = ₹1).
  // Web dropped the old loyaltyPoints × 0.5 "value" — it showed ₹0 to every
  // new user — so this screen shows the credits wallet instead.
  // (This screen previously hardcoded 1250 pts / "Premium" for everyone.)
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [creditsBalance, setCreditsBalance] = useState(0);
  const [tier, setTier] = useState('Bronze');
  const [done, setDone] = useState(0);
  const [spend, setSpend] = useState(0);
  const [referReward, setReferReward] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const res: any = await fetchUserProfile();
        const p = res?.data?.profile || res?.data || {};
        setLoyaltyPoints(p.membership?.loyaltyPoints ?? 0);
        setCreditsBalance(p.membership?.credits?.balance ?? 0);
        setTier(p.membership?.tier || 'Bronze');
        setDone(p.membership?.bookingStats?.completedCount ?? 0);
        setSpend(p.membership?.bookingStats?.lifetimeSpend ?? 0);
      } catch {
        // Not signed in / offline — keep the zero-state defaults.
      }
      try {
        const r: any = await referralAPI.getMe();
        setReferReward(Number(r?.data?.rewards?.bookingReferrer?.travel) || 0);
      } catch {
        // no referral info — the row just leaves the amount out
      }
    })();
  }, []);

  // Levels follow the server's rules (lib/tiers.ts): bookings OR spend.
  const cur = tierOf(tier);
  const prog = tierProgress(tier, done, spend);
  const EARN = [
    { icon: 'bag-check-outline', label: 'Every booking', value: `${cur.earnPer100} credit${cur.earnPer100 === 1 ? '' : 's'} per ₹100`, color: '#059669' },
    { icon: 'people-outline', label: 'A friend books with your code', value: referReward > 0 ? `₹${referReward.toLocaleString('en-IN')} in credits` : 'Credits for you both', color: '#8b5cf6', route: '/profile/refer' },
    { icon: 'sparkles-outline', label: 'Isha credits per booking', value: `+${cur.plannerPerBooking}`, color: '#f97316' },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: themeColors.card, borderBottomColor: themeColors.border }]}>
        <TouchableOpacity onPress={() => goBack('/(tabs)/profile')} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="arrow-back" size={24} color={themeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: themeColors.text }]}>Membership & Rewards</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Tier Card */}
        <LinearGradient
          colors={['#f97316', '#fbbf24', '#f59e0b']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.tierCard}
        >
          {/* Decorative circles */}
          <View style={styles.decorCircle1} />
          <View style={styles.decorCircle2} />

          <View style={styles.tierTop}>
            <View>
              <Text style={styles.tierLabel}>Current Tier</Text>
              <Text style={styles.tierName}>{tier} Member</Text>
            </View>
            <View style={styles.tierBadge}>
              <Ionicons name="star" size={32} color="#ffffff" />
            </View>
          </View>

          <View style={styles.tierPoints}>
            <View>
              <Text style={styles.pointsNum}>₹{creditsBalance.toLocaleString('en-IN')}</Text>
              <Text style={styles.pointsLabel}>Travel Credits · 1 credit = ₹1</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.redeemBtn}
            activeOpacity={0.85}
            // Web has no standalone redeem action. Travel Credits are spent at
            // checkout — CreditsRedeemToggle on activity bookings (capped at
            // loyaltyService.CREDITS_REDEMPTION_CAP_PCT, 10% of the order) and
            // "Redeem & upgrade" on VIP checkout. Mobile's VIP screen already
            // supports the latter, so point there; mobile activity checkout
            // doesn't send creditsToApply yet, hence the web mention.
            onPress={() =>
              Alert.alert(
                'Redeem Travel Credits',
                `You have ${creditsBalance.toLocaleString('en-IN')} Travel Credits (1 credit = ₹1). ` +
                  'Redeem them towards VIP membership here. On the Prayana website they can also be applied at activity checkout (up to 10% of the order).',
                [
                  { text: 'Not now', style: 'cancel' },
                  { text: 'Use on VIP', onPress: () => router.push('/vip' as any) },
                ]
              )
            }
          >
            <Text style={styles.redeemBtnText}>Use credits</Text>
            <Ionicons name="arrow-forward" size={16} color="#92400E" />
          </TouchableOpacity>
        </LinearGradient>

        {/* Go VIP — upgrade to the ₹999/yr VIP membership */}
        <TouchableOpacity
          style={styles.vipCta}
          activeOpacity={0.9}
          onPress={() => router.push('/vip' as any)}
        >
          <LinearGradient
            colors={['#8B5CF6', '#6D28D9']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.vipCtaGrad}
          >
            <Ionicons name="star" size={18} color="#FDE68A" />
            <View style={{ flex: 1 }}>
              <Text style={styles.vipCtaTitle}>Go VIP — unlock more</Text>
              <Text style={styles.vipCtaSub}>Unlimited AI trips, 12% off everything · ₹999/yr</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </LinearGradient>
        </TouchableOpacity>

        {/* Benefits */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>VIP benefits</Text>
          <View style={[styles.benefitsList, { backgroundColor: themeColors.card }, shadow.sm]}>
            {BENEFITS.map((benefit, idx) => (
              <View
                key={idx}
                style={[
                  styles.benefitRow,
                  idx < BENEFITS.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: themeColors.border },
                ]}
              >
                <View style={[styles.benefitIcon, { backgroundColor: benefit.color + '20' }]}>
                  <Ionicons name={benefit.icon as any} size={20} color={benefit.color} />
                </View>
                <Text style={[styles.benefitText, { color: themeColors.text }]}>{benefit.text}</Text>
                <Ionicons name="checkmark-circle" size={18} color="#22c55e" />
              </View>
            ))}
          </View>
        </View>

        {/* How Travel Credits are earned — the server's real rules */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>How you earn credits</Text>
          <View style={[styles.benefitsList, { backgroundColor: themeColors.card }, shadow.sm]}>
            {EARN.map((e, idx) => (
              <TouchableOpacity
                key={e.label}
                disabled={!e.route}
                onPress={() => e.route && router.push(e.route as any)}
                activeOpacity={0.7}
                style={[
                  styles.benefitRow,
                  idx < EARN.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: themeColors.border },
                ]}
              >
                <View style={[styles.benefitIcon, { backgroundColor: e.color + '20' }]}>
                  <Ionicons name={e.icon as any} size={18} color={e.color} />
                </View>
                <Text style={[styles.benefitText, { color: themeColors.text, flex: 1 }]}>{e.label}</Text>
                <Text style={{ color: e.color, fontWeight: '700', fontSize: 13 }}>{e.value}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Next level */}
        <View style={[styles.nextTierCard, { backgroundColor: isDarkMode ? '#1a1a2e' : '#f0f9ff', borderColor: '#bae6fd' }]}>
          <Ionicons name="information-circle-outline" size={20} color="#0ea5e9" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.nextTierTitle, { color: themeColors.text }]}>
              {prog ? `${prog.bookingsLeft} more booking${prog.bookingsLeft === 1 ? '' : 's'} to ${prog.next.name}` : `You're at the top — ${tier}`}
            </Text>
            <Text style={[styles.nextTierBody, { color: themeColors.textSecondary }]}>
              {prog
                ? `Or spend ₹${prog.spendLeft.toLocaleString('en-IN')} more. ${prog.next.name} gives ${prog.next.discountPct}% off every booking and ${prog.next.earnPer100} credits per ₹100.`
                : 'You have the best discount and the highest credit rate.'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  headerTitle: {
    flex: 1,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    textAlign: 'center',
    marginHorizontal: spacing.md,
  },

  content: { paddingBottom: 40 },

  tierCard: {
    margin: spacing.xl,
    borderRadius: borderRadius['2xl'],
    padding: spacing.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  decorCircle1: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  decorCircle2: {
    position: 'absolute',
    bottom: -20,
    left: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },

  tierTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.xl,
  },
  tierLabel: { fontSize: fontSize.sm, color: 'rgba(255,255,255,0.8)', marginBottom: 4 },
  tierName: { fontSize: fontSize['2xl'], fontWeight: '800', color: '#ffffff' },
  tierBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  tierPoints: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    marginBottom: spacing.xl,
  },
  pointsNum: { fontSize: fontSize['2xl'], fontWeight: '800', color: '#ffffff' },
  pointsLabel: { fontSize: fontSize.sm, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  pointsDivider: { width: 1, height: 40, backgroundColor: 'rgba(255,255,255,0.3)' },

  redeemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.xl,
    paddingVertical: 10,
  },
  redeemBtnText: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, color: '#92400E' },
  vipCta: { marginHorizontal: spacing.xl, marginTop: spacing.lg, borderRadius: 16, overflow: 'hidden' },
  vipCtaGrad: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  vipCtaTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold, color: '#fff' },
  vipCtaSub: { fontSize: fontSize.xs, color: 'rgba(255,255,255,0.85)', marginTop: 2 },

  section: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    marginBottom: spacing.md,
  },

  benefitsList: { borderRadius: borderRadius.xl, overflow: 'hidden' },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: { flex: 1, fontSize: fontSize.sm, lineHeight: 20 },

  earnGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  earnCard: {
    width: '47%',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  earnIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  earnLabel: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textAlign: 'center' },
  earnPoints: { fontSize: fontSize.sm, fontWeight: fontWeight.bold },

  nextTierCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginHorizontal: spacing.xl,
    marginTop: spacing.xl,
    padding: spacing.lg,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
  },
  nextTierTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold, marginBottom: 4 },
  nextTierBody: { fontSize: fontSize.sm, lineHeight: 20 },
});

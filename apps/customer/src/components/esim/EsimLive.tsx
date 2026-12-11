// Live pieces shared by the eSIM home card, My eSIMs and the order page:
//   - useLiveUsage: asks the provider for data left (GET /esim/orders/:id/usage)
//     on open and every minute while the eSIM is active;
//   - EsimUsageRing: data left as a ring;
//   - EsimStatusTracker: Paid → QR ready → Installed → Active;
//   - daysLeftOf / daysLabel: from the server's expiresAt (eSIM Go gives it;
//     for Matrix the server counts from the first check that saw it in use);
//   - EsimAskAi: opens the AI chat with the question already asked.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@prayana/shared-ui';
import { esimAPI } from '@prayana/shared-services';
import { EsimOrder, EsimFulfillment, usageOf } from '../../lib/esimOrder';
import { formatData } from '../../lib/esim';

export type LiveUsage = {
  bundleState?: EsimFulfillment['bundleState'];
  remainingDataMB?: number | null;
  totalDataMB?: number;
  expiresAt?: string | null;
  validityEstimated?: boolean;
} | null;

/** Fresh usage from the provider for an active order; null until it answers. */
export function useLiveUsage(orderId: string | undefined, enabled: boolean, everyMs = 60_000): LiveUsage {
  const [live, setLive] = useState<LiveUsage>(null);
  useEffect(() => {
    if (!orderId || !enabled || orderId.startsWith('sample')) return;
    let alive = true;
    const check = async () => {
      try {
        const res: any = await esimAPI.checkUsage(orderId);
        if (alive && res?.success && res.data) setLive(res.data);
      } catch {
        // Keep what the order already says.
      }
    };
    check();
    const t = setInterval(check, everyMs);
    return () => { alive = false; clearInterval(t); };
  }, [orderId, enabled, everyMs]);
  return live;
}

/** The order's usage, with a live reading laid over it when there is one. */
export function usageWithLive(order: EsimOrder, live: LiveUsage) {
  const b = order.bundle ?? {};
  const base = order.fulfillment ?? order.esimGo;
  const merged: EsimFulfillment | undefined = live
    ? { ...base, bundleState: live.bundleState ?? base?.bundleState, remainingDataMB: live.remainingDataMB ?? base?.remainingDataMB }
    : base;
  return usageOf(merged, live?.totalDataMB || b.dataAmountMB);
}

/** Days left — only from a real end date the provider gave. Otherwise null. */
type WithValidity = EsimOrder & {
  fulfillment?: EsimFulfillment & { expiresAt?: string | null; validityEstimated?: boolean };
  matrixOrderData?: { validTill?: string | null; travelEndDate?: string | null };
};

function endOf(order: WithValidity, live?: LiveUsage): { end: string; estimated: boolean } | null {
  if (live?.expiresAt) return { end: live.expiresAt, estimated: !!live.validityEstimated };
  const f = order.fulfillment;
  if (f?.expiresAt) return { end: f.expiresAt, estimated: !!f.validityEstimated };
  const m = order.matrixOrderData?.validTill || order.matrixOrderData?.travelEndDate;
  return m ? { end: m, estimated: false } : null;
}

/** Whole days until the plan runs out, or null when nobody knows yet. */
export function daysLeftOf(order: WithValidity, live?: LiveUsage): number | null {
  const e = endOf(order, live);
  if (!e) return null;
  const t = new Date(e.end).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.ceil((t - Date.now()) / 86_400_000));
}

/** "6 days left", "About 6 days left" (counted from our first check), or null. */
export function daysLabel(order: WithValidity, live?: LiveUsage): string | null {
  const d = daysLeftOf(order, live);
  if (d == null) return null;
  if (d === 0) return 'Ends today';
  const text = `${d} day${d === 1 ? '' : 's'} left`;
  return endOf(order, live)?.estimated ? `About ${text}` : text;
}

export function EsimUsageRing({ leftPct, size = 64, stroke = 7, low, center, sub }: {
  leftPct: number;
  size?: number;
  stroke?: number;
  low?: boolean;
  center?: string;
  sub?: string;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, leftPct));
  const color = low ? '#F97316' : '#10B981';
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${Math.round(pct)} percent data left`}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={isDarkMode ? 'rgba(255,255,255,0.12)' : '#E9EDF2'} strokeWidth={stroke} fill="none" />
        {pct > 0 ? <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(c * pct) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        /> : null}
      </Svg>
      {center ? <Text style={[st.ringCenter, { color: themeColors.text, fontSize: size >= 80 ? 17 : 13 }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{center}</Text> : null}
      {sub ? <Text style={[st.ringSub, { color: themeColors.textSecondary }]} numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
}

type Step = { key: string; label: string; done: boolean };

/** Where the order is, from fields the server really sends. */
export function orderSteps(order: EsimOrder, opts: { qrReady: boolean; installed?: boolean; bundleState?: string | null }): Step[] {
  const paid = order.payment?.status === 'paid' || !!order.payment?.paidAt || !['pending_payment', 'failed'].includes(order.status);
  const used = ['in_use', 'depleted', 'expired'].includes(String(opts.bundleState ?? ''));
  const installed = !!opts.installed || used || order.status === 'completed';
  const active = used || order.status === 'completed';
  return [
    { key: 'paid', label: 'Paid', done: paid },
    { key: 'qr', label: 'QR ready', done: paid && (opts.qrReady || installed) },
    { key: 'installed', label: 'Installed', done: installed },
    { key: 'active', label: 'Connected', done: active },
  ];
}

export function EsimStatusTracker({ steps }: { steps: Step[] }) {
  const { themeColors, isDarkMode } = useTheme();
  const current = steps.findIndex((x) => !x.done);
  const idle = isDarkMode ? 'rgba(255,255,255,0.14)' : '#E5E7EB';
  return (
    <View style={st.track} accessibilityRole="progressbar" accessibilityLabel={`Order progress: ${steps.filter((x) => x.done).map((x) => x.label).join(', ') || 'not paid yet'}`}>
      {steps.map((x, i) => {
        const isNow = i === current;
        return (
          <React.Fragment key={x.key}>
            {i > 0 ? <View style={[st.bar, { backgroundColor: x.done ? '#10B981' : idle }]} /> : null}
            <View style={st.step}>
              <View style={[
                st.dot,
                x.done ? { backgroundColor: '#10B981', borderColor: '#10B981' }
                  : isNow ? { backgroundColor: themeColors.surface, borderColor: isDarkMode ? '#fff' : '#111827' }
                  : { backgroundColor: themeColors.surface, borderColor: idle },
              ]}>
                {x.done ? <Ionicons name="checkmark" size={13} color="#fff" /> : isNow ? <View style={[st.nowDot, { backgroundColor: isDarkMode ? '#fff' : '#111827' }]} /> : null}
              </View>
              <Text style={[st.stepLabel, { color: x.done || isNow ? themeColors.text : themeColors.textTertiary }, isNow && { fontWeight: '900' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{x.label}</Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

/** One tap into the AI chat with the question already asked. */
export function EsimAskAi({ title, sub, message, compact }: { title: string; sub?: string; message: string; compact?: boolean }) {
  const router = useRouter();
  const { themeColors, isDarkMode } = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/chat', params: { initialMessage: message } })}
      style={({ pressed }) => [st.ai, compact && st.aiCompact, { backgroundColor: isDarkMode ? 'rgba(139,92,246,0.14)' : '#F5F3FF', borderColor: isDarkMode ? 'rgba(167,139,250,0.3)' : '#E9E3FF' }, pressed && { opacity: 0.88 }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. Opens the AI assistant`}
    >
      <View style={[st.aiIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#fff' }]}>
        <Ionicons name="sparkles" size={17} color="#7C3AED" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.aiTitle, { color: themeColors.text }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[st.aiSub, { color: themeColors.textSecondary }]} numberOfLines={2}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={17} color={themeColors.textTertiary} />
    </Pressable>
  );
}

/** "3.1 GB left of 5 GB" for a usage reading. */
export function usageLine(u: { remainingMB: number; totalMB: number }) {
  return `${formatData(u.remainingMB)} left of ${formatData(u.totalMB)}`;
}

const st = StyleSheet.create({
  ringCenter: { fontWeight: '900', letterSpacing: -0.3 },
  ringSub: { fontSize: 9.5, fontWeight: '700', marginTop: -1 },

  track: { flexDirection: 'row', alignItems: 'flex-start' },
  step: { alignItems: 'center', gap: 6, width: 62 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  nowDot: { width: 8, height: 8, borderRadius: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, marginTop: 10.5, marginHorizontal: -16 },
  stepLabel: { fontSize: 11.5, fontWeight: '700' },

  ai: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  aiCompact: { paddingVertical: 11 },
  aiIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  aiTitle: { fontSize: 14.5, fontWeight: '800' },
  aiSub: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
});

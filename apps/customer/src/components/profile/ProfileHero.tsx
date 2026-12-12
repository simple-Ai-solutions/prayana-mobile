// The top of Profile: who you are, your membership level with how far the next
// one is, VIP, and three counts. Every number is the user's own from the
// server; the level ladder mirrors server/services/loyaltyService.js (a tier is
// earned by bookings OR spend, whichever gets there first).
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';

const TEAL_INK = '#163A35';
const TEAL = '#6FD3C1';

const LADDER = [
  { name: 'Bronze', minBookings: 0, minSpend: 0 },
  { name: 'Silver', minBookings: 3, minSpend: 15000 },
  { name: 'Gold', minBookings: 8, minSpend: 50000 },
  { name: 'Platinum', minBookings: 20, minSpend: 150000 },
  { name: 'VIP', minBookings: 50, minSpend: 500000 },
];

export type ProfileHeroData = {
  name: string;
  email: string | null;
  phone: string | null;
  photo?: string;
  tier: string;
  completedBookings: number;
  lifetimeSpend: number;
  trips: number;
  cities: number;
  daysPlanned: number;
  coins: number;
  saved: number | null;
  isVip: boolean;
  vipDaysLeft: number;
};

const n = (v: number) => Number(v || 0).toLocaleString('en-IN');

/** "+919876543421" -> "+91 98••• ••421" */
function maskPhone(p: string) {
  const digits = p.replace(/\D/g, '');
  if (digits.length < 10) return p;
  // The last 10 digits are the number; anything before them is the country code.
  const cc = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : '';
  const num = digits.slice(-10);
  return `${cc}${num.slice(0, 2)}••• ••${num.slice(-3)}`;
}

function progressOf(tier: string, done: number, spend: number) {
  const i = Math.max(0, LADDER.findIndex((t) => t.name.toLowerCase() === (tier || 'Bronze').toLowerCase()));
  const next = LADDER[i + 1];
  if (!next) return null;
  const cur = LADDER[i];
  const byBookings = (done - cur.minBookings) / Math.max(1, next.minBookings - cur.minBookings);
  const bySpend = (spend - cur.minSpend) / Math.max(1, next.minSpend - cur.minSpend);
  const left = Math.max(0, next.minBookings - done);
  return {
    next: next.name,
    pct: Math.min(1, Math.max(0.04, byBookings, bySpend)),
    line: `${left} more booking${left === 1 ? '' : 's'} to ${next.name}`,
  };
}

export function ProfileHero({
  data,
  loading,
  onEdit,
  onLevel,
  onVip,
  onBookings,
  onSaved,
  onCoins,
}: {
  data: ProfileHeroData;
  loading: boolean;
  onEdit: () => void;
  onLevel: () => void;
  onVip: () => void;
  onBookings: () => void;
  onSaved: () => void;
  onCoins: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const prog = progressOf(data.tier, data.completedBookings, data.lifetimeSpend);
  const initial = (data.name || 'P').trim().charAt(0).toUpperCase();
  const sub = [data.phone ? maskPhone(data.phone) : null, data.email].filter(Boolean).join(' · ');
  const card = isDarkMode ? '#15191C' : '#FFFFFF';

  return (
    <View style={s.wrap}>
      {/* Who you are */}
      <View style={s.who}>
        <View style={s.ring}>
          {data.photo ? (
            <Image source={{ uri: data.photo }} style={s.avatar} contentFit="cover" />
          ) : (
            <View style={[s.avatar, { backgroundColor: TEAL_INK, alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={s.initial}>{initial}</Text>
            </View>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.name, { color: themeColors.text }]} numberOfLines={1}>{data.name}</Text>
          {sub ? (
            <Text style={[s.sub, { color: themeColors.textSecondary }]} numberOfLines={1}>{sub}</Text>
          ) : (
            <Text style={[s.sub, { color: isDarkMode ? '#7FD1C1' : '#1F7A6C' }]} onPress={onEdit}>+ Add your email</Text>
          )}
        </View>
        <Pressable
          onPress={onEdit}
          style={({ pressed }) => [s.edit, { backgroundColor: card, borderColor: themeColors.border }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
        >
          <Text style={[s.editText, { color: themeColors.text }]}>Edit</Text>
        </Pressable>
      </View>

      {/* Level */}
      <Pressable onPress={onLevel} accessibilityRole="button" accessibilityLabel={`${data.tier} member. ${prog ? prog.line : 'Top level'}`}>
        <LinearGradient colors={['#24564E', TEAL_INK, '#0F2A26']} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={s.level}>
          <View style={s.glow} />
          <View style={s.levelTop}>
            <View style={s.levelIcon}>
              <Ionicons name="trail-sign-outline" size={22} color={TEAL} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.levelKicker}>Your level</Text>
              <Text style={s.levelName}>{data.tier} Member</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.6)" />
          </View>
          {prog ? (
            <>
              <View style={s.progRow}>
                <Text style={s.progText}>{prog.line}</Text>
                <Text style={s.progNext}>{prog.next}</Text>
              </View>
              <View style={s.track}>
                <View style={[s.fill, { width: `${Math.round(prog.pct * 100)}%` }]} />
              </View>
            </>
          ) : (
            <Text style={[s.progText, { marginTop: 14 }]}>You're at the top level</Text>
          )}
          <View style={s.divider} />
          {loading ? (
            <ActivityIndicator color="#FFFFFF" style={{ marginVertical: 6 }} />
          ) : (
            <View style={s.statsRow}>
              {[
                [n(data.trips), data.trips === 1 ? 'trip' : 'trips'],
                [n(data.cities), data.cities === 1 ? 'city' : 'cities'],
                [n(data.daysPlanned), 'days planned'],
              ].map(([v, l]) => (
                <View key={l} style={{ flex: 1 }}>
                  <Text style={s.statV}>{v}</Text>
                  <Text style={s.statL}>{l}</Text>
                </View>
              ))}
            </View>
          )}
        </LinearGradient>
      </Pressable>

      {/* VIP */}
      <Pressable onPress={onVip} accessibilityRole="button" accessibilityLabel={data.isVip ? `Prayana VIP, ${data.vipDaysLeft} days left` : 'Join Prayana VIP'}>
        <LinearGradient colors={['#17130B', '#1E1A10', '#4A3A12']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.vip}>
          <Ionicons name="ribbon" size={22} color="#F5C84B" />
          <View style={{ flex: 1 }}>
            <Text style={s.vipTitle}>PRAYANA VIP</Text>
            <Text style={s.vipSub} numberOfLines={1}>
              {data.isVip ? `Active · ${data.vipDaysLeft} day${data.vipDaysLeft === 1 ? '' : 's'} left` : '12% off every booking · priority help'}
            </Text>
          </View>
          <View style={s.vipBtn}>
            <Text style={s.vipBtnText}>{data.isVip ? 'View' : 'Join'}</Text>
          </View>
        </LinearGradient>
      </Pressable>

      {/* Counts */}
      <View style={[s.counts, { backgroundColor: card, borderColor: themeColors.border }]}>
        {[
          { v: loading ? '–' : n(data.completedBookings), l: 'Bookings', on: onBookings, c: themeColors.text },
          { v: loading || data.saved == null ? '–' : n(data.saved), l: 'Saved', on: onSaved, c: themeColors.text },
          { v: loading ? '–' : n(data.coins), l: 'Trip Coins', on: onCoins, c: '#EA7A30' },
        ].map((x, i) => (
          <React.Fragment key={x.l}>
            {i > 0 && <View style={[s.vline, { backgroundColor: themeColors.border }]} />}
            <Pressable onPress={x.on} style={({ pressed }) => [s.count, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`${x.v} ${x.l}`}>
              <Text style={[s.countV, { color: x.c }]}>{x.v}</Text>
              <Text style={[s.countL, { color: themeColors.textSecondary }]}>{x.l}</Text>
            </Pressable>
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

const SHADOW = { shadowColor: '#0F172A', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5 };

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, gap: 14, paddingTop: 4 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 2 },
  ring: { width: 70, height: 70, borderRadius: 35, borderWidth: 2.5, borderColor: '#4FBFAE', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 30 },
  initial: { color: '#FFFFFF', fontSize: 24, fontFamily: fonts.extrabold },
  name: { fontSize: 24, lineHeight: 30, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  sub: { fontSize: 13, fontFamily: fonts.medium, marginTop: 2 },
  edit: { paddingHorizontal: 16, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  editText: { fontSize: 14, fontFamily: fonts.bold },

  level: { borderRadius: 24, padding: 18, overflow: 'hidden', ...SHADOW },
  glow: { position: 'absolute', right: -50, top: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(111,211,193,0.10)' },
  levelTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  levelIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  levelKicker: { color: 'rgba(255,255,255,0.65)', fontSize: 12, fontFamily: fonts.medium },
  levelName: { color: '#FFFFFF', fontSize: 21, lineHeight: 26, fontFamily: fonts.extrabold },
  progRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  progText: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontFamily: fonts.semibold },
  progNext: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontFamily: fonts.semibold },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', marginTop: 8, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: TEAL },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.10)', marginVertical: 14 },
  statsRow: { flexDirection: 'row' },
  statV: { color: '#FFFFFF', fontSize: 20, fontFamily: fonts.extrabold },
  statL: { color: 'rgba(255,255,255,0.6)', fontSize: 12, fontFamily: fonts.medium, marginTop: 1 },

  vip: { borderRadius: 22, paddingVertical: 14, paddingLeft: 18, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW, shadowOpacity: 0.08 },
  vipTitle: { color: '#F5C84B', fontSize: 16, fontFamily: fonts.extrabold, letterSpacing: 0.6 },
  vipSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, fontFamily: fonts.medium, marginTop: 1 },
  vipBtn: { backgroundColor: '#F5C84B', borderRadius: 18, paddingHorizontal: 18, height: 38, alignItems: 'center', justifyContent: 'center' },
  vipBtnText: { color: '#2A210A', fontSize: 14, fontFamily: fonts.extrabold },

  counts: { flexDirection: 'row', alignItems: 'center', borderRadius: 22, borderWidth: 1, paddingVertical: 14 },
  count: { flex: 1, alignItems: 'center' },
  countV: { fontSize: 21, fontFamily: fonts.extrabold },
  countL: { fontSize: 12.5, fontFamily: fonts.medium, marginTop: 2 },
  vline: { width: 1, height: 34 },
});

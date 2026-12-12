// The parts of Profile under the top card: your next trip, wallet, what's left
// to fill in, invite friends, one short menu, and light/dark. All values are
// the user's own; a part with nothing to show is left out.
import React from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';
import { sizedImageUrl } from '../../lib/imageUrl';

const TEAL_INK = '#163A35';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const inr = (v: number) => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;

function usePalette() {
  const { themeColors, isDarkMode } = useTheme();
  return {
    t: themeColors,
    dark: isDarkMode,
    card: isDarkMode ? '#15191C' : '#FFFFFF',
    line: isDarkMode ? 'rgba(255,255,255,0.08)' : '#EDF1EF',
    accent: isDarkMode ? '#7FD1C1' : '#1F7A6C',
    soft: isDarkMode ? 'rgba(127,209,193,0.12)' : '#E8F4F1',
    ink: isDarkMode ? '#E5F3EF' : TEAL_INK,
  };
}

export function SectionTitle({ children }: { children: string }) {
  const p = usePalette();
  return <Text style={[s.sectionTitle, { color: p.t.textSecondary }]}>{children}</Text>;
}

// ── Your next trip ─────────────────────────────────────────────────────────
export type NextTrip = { title: string; date: string; image?: string; route: string };

/** Soonest paid trip from today on, from activity and package bookings. */
export function pickNextTrip(activityBookings: any[], packageBookings: any[]): NextTrip | null {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const list: NextTrip[] = [];
  for (const b of activityBookings || []) {
    if (!['confirmed', 'pending_capture'].includes(b?.status)) continue;
    if (!b?.bookingDate || new Date(b.bookingDate) < today) continue;
    list.push({ title: b.activity?.title || 'Your booking', date: b.bookingDate, image: b.activity?.images?.[0], route: `/bookings/${b._id}` });
  }
  for (const b of packageBookings || []) {
    if (!['confirmed', 'paid', 'partially_paid', 'deposit_paid'].includes(b?.status)) continue;
    const d = b?.travelStartDate || b?.travelDate;
    if (!d || new Date(d) < today) continue;
    list.push({
      title: b.packageSnapshot?.title || b.package?.title || 'Your trip',
      date: d,
      image: b.packageSnapshot?.coverImage || b.package?.images?.[0],
      route: `/bookings/package/${b._id}`,
    });
  }
  list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  return list[0] || null;
}

function whenText(iso: string) {
  const d = new Date(iso);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const n = Math.round((day.getTime() - t.getTime()) / 86400000);
  const label = `${DAY[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`;
  return { label, rel: n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days` };
}

export function NextTripCard({ trip, onPress }: { trip: NextTrip; onPress: () => void }) {
  const p = usePalette();
  const w = whenText(trip.date);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, s.trip, { backgroundColor: p.card, borderColor: p.line }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Your next trip, ${trip.title}, ${w.label}`}>
      {trip.image ? (
        <Image source={{ uri: sizedImageUrl(trip.image, 300) }} style={s.tripImg} contentFit="cover" />
      ) : (
        <View style={[s.tripImg, { backgroundColor: p.soft, alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="airplane-outline" size={26} color={p.accent} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.kicker, { color: p.accent }]}>YOUR NEXT TRIP · {w.rel.toUpperCase()}</Text>
        <Text style={[s.tripTitle, { color: p.t.text }]} numberOfLines={2}>{trip.title}</Text>
        <Text style={[s.small, { color: p.t.textSecondary }]}>{w.label}</Text>
      </View>
      <View style={[s.goBtn, { backgroundColor: p.dark ? '#E5F3EF' : TEAL_INK }]}>
        <Text style={[s.goText, { color: p.dark ? TEAL_INK : '#FFFFFF' }]}>View</Text>
      </View>
    </Pressable>
  );
}

// ── Wallet ─────────────────────────────────────────────────────────────────
export function WalletRow({ travelCredits, ishaCredits, onTravel, onIsha }: {
  travelCredits: number; ishaCredits: number; onTravel: () => void; onIsha: () => void;
}) {
  const p = usePalette();
  const items = [
    { icon: 'wallet-outline' as const, v: inr(travelCredits), l: 'Travel Credits', sub: 'Use at checkout', on: onTravel },
    { icon: 'sparkles-outline' as const, v: Math.round(ishaCredits || 0).toLocaleString('en-IN'), l: 'Isha credits', sub: 'For AI trip plans', on: onIsha },
  ];
  return (
    <View style={s.walletRow}>
      {items.map((x) => (
        <Pressable key={x.l} onPress={x.on} style={({ pressed }) => [s.card, s.wallet, { backgroundColor: p.card, borderColor: p.line }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${x.l} ${x.v}`}>
          <View style={[s.wIcon, { backgroundColor: p.soft }]}><Ionicons name={x.icon} size={18} color={p.accent} /></View>
          <Text style={[s.wValue, { color: p.t.text }]}>{x.v}</Text>
          <Text style={[s.wLabel, { color: p.t.text }]}>{x.l}</Text>
          <Text style={[s.small, { color: p.t.textSecondary }]}>{x.sub}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ── Complete your profile ──────────────────────────────────────────────────
export type ProfileTodo = { key: string; label: string; done: boolean; onPress: () => void };

export function CompleteProfileCard({ todos }: { todos: ProfileTodo[] }) {
  const p = usePalette();
  const done = todos.filter((x) => x.done).length;
  if (done === todos.length) return null;
  return (
    <View style={[s.card, { backgroundColor: p.card, borderColor: p.line, padding: 16 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={[s.cardTitle, { color: p.t.text }]}>Complete your profile</Text>
        <Text style={[s.small, { color: p.accent, fontFamily: fonts.bold }]}>{done} of {todos.length}</Text>
      </View>
      <Text style={[s.small, { color: p.t.textSecondary, marginTop: 2 }]}>Faster booking and better trip ideas</Text>
      <View style={[s.track, { backgroundColor: p.soft }]}>
        <View style={[s.fill, { width: `${Math.max(6, (done / todos.length) * 100)}%`, backgroundColor: p.accent }]} />
      </View>
      {todos.map((x) => (
        <Pressable key={x.key} onPress={x.onPress} disabled={x.done} style={({ pressed }) => [s.todo, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={x.label}>
          <Ionicons name={x.done ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={x.done ? p.accent : p.t.textSecondary} />
          <Text style={[s.todoText, { color: x.done ? p.t.textSecondary : p.t.text }, x.done && { textDecorationLine: 'line-through' }]}>{x.label}</Text>
          {!x.done && <Ionicons name="chevron-forward" size={16} color={p.t.textSecondary} />}
        </Pressable>
      ))}
    </View>
  );
}

// ── Invite friends ─────────────────────────────────────────────────────────
export function ReferCard({ code, reward, message, onMore }: { code: string; reward: number; message: string; onMore: () => void }) {
  const p = usePalette();
  const share = () => Share.share({ message }).catch(() => {});
  return (
    <Pressable onPress={onMore} style={({ pressed }) => [s.card, { backgroundColor: p.card, borderColor: p.line, padding: 16 }, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Invite friends">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[s.wIcon, { backgroundColor: p.soft, width: 42, height: 42, borderRadius: 21 }]}><Ionicons name="gift-outline" size={20} color={p.accent} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[s.cardTitle, { color: p.t.text }]}>Invite friends</Text>
          <Text style={[s.small, { color: p.t.textSecondary }]}>
            {reward > 0 ? `You get ${inr(reward)} in credits when a friend books` : 'You both earn credits'}
          </Text>
        </View>
      </View>
      <View style={s.referBottom}>
        <View style={[s.codeBox, { borderColor: p.accent }]}>
          <Text style={[s.codeLabel, { color: p.t.textSecondary }]}>YOUR CODE</Text>
          <Text style={[s.code, { color: p.t.text }]}>{code}</Text>
        </View>
        <Pressable onPress={share} style={({ pressed }) => [s.shareBtn, { backgroundColor: p.dark ? '#E5F3EF' : TEAL_INK }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="Share your code">
          <Ionicons name="share-social-outline" size={17} color={p.dark ? TEAL_INK : '#FFFFFF'} />
          <Text style={[s.goText, { color: p.dark ? TEAL_INK : '#FFFFFF' }]}>Share</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

// ── Menu ───────────────────────────────────────────────────────────────────
export type Row = { label: string; icon: keyof typeof Ionicons.glyphMap; sub?: string; onPress: () => void; danger?: boolean };

export function MenuGroup({ title, rows }: { title?: string; rows: Row[] }) {
  const p = usePalette();
  return (
    <View>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      <View style={[s.card, { backgroundColor: p.card, borderColor: p.line, paddingVertical: 4 }]}>
        {rows.map((r, i) => (
          <Pressable
            key={r.label}
            onPress={r.onPress}
            style={({ pressed }) => [s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line }, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={r.label}
          >
            <View style={[s.rowIcon, { backgroundColor: r.danger ? (p.dark ? 'rgba(239,68,68,0.14)' : '#FEF2F2') : p.soft }]}>
              <Ionicons name={r.icon} size={18} color={r.danger ? '#EF4444' : p.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.rowLabel, { color: r.danger ? '#EF4444' : p.t.text }]}>{r.label}</Text>
              {r.sub ? <Text style={[s.small, { color: p.t.textSecondary }]} numberOfLines={1}>{r.sub}</Text> : null}
            </View>
            {!r.danger && <Ionicons name="chevron-forward" size={17} color={p.t.textSecondary} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// ── Light / Dark ───────────────────────────────────────────────────────────
export function AppearanceRow() {
  const p = usePalette();
  const { isDarkMode, toggleTheme } = useTheme();
  const opts = [
    { label: 'Light', icon: 'sunny-outline' as const, on: !isDarkMode },
    { label: 'Dark', icon: 'moon-outline' as const, on: isDarkMode },
  ];
  return (
    <View>
      <SectionTitle>Appearance</SectionTitle>
      <View style={[s.card, s.seg, { backgroundColor: p.card, borderColor: p.line }]}>
        {opts.map((o) => (
          <Pressable
            key={o.label}
            onPress={() => { if (!o.on) toggleTheme(); }}
            style={[s.segBtn, o.on && { backgroundColor: p.dark ? '#E5F3EF' : TEAL_INK }]}
            accessibilityRole="radio"
            accessibilityState={{ selected: o.on }}
            accessibilityLabel={`${o.label} mode`}
          >
            <Ionicons name={o.icon} size={17} color={o.on ? (p.dark ? TEAL_INK : '#FFFFFF') : p.t.textSecondary} />
            <Text style={[s.segText, { color: o.on ? (p.dark ? TEAL_INK : '#FFFFFF') : p.t.textSecondary }]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sectionTitle: { fontSize: 12, fontFamily: fonts.bold, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8, marginLeft: 4 },
  card: { borderRadius: 20, borderWidth: 1 },
  cardTitle: { fontSize: 15.5, fontFamily: fonts.extrabold },
  small: { fontSize: 12, fontFamily: fonts.medium, lineHeight: 16 },
  kicker: { fontSize: 10.5, fontFamily: fonts.extrabold, letterSpacing: 0.5 },

  trip: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  tripImg: { width: 64, height: 64, borderRadius: 16 },
  tripTitle: { fontSize: 15, lineHeight: 19, fontFamily: fonts.extrabold, marginTop: 2 },
  goBtn: { borderRadius: 14, paddingHorizontal: 14, height: 36, alignItems: 'center', justifyContent: 'center' },
  goText: { fontSize: 13, fontFamily: fonts.extrabold },

  walletRow: { flexDirection: 'row', gap: 12 },
  wallet: { flex: 1, padding: 14 },
  wIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  wValue: { fontSize: 20, fontFamily: fonts.extrabold },
  wLabel: { fontSize: 13, fontFamily: fonts.bold, marginTop: 1 },

  track: { height: 7, borderRadius: 4, marginTop: 12, marginBottom: 6, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 4 },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  todoText: { flex: 1, fontSize: 14, fontFamily: fonts.semibold },

  referBottom: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  codeBox: { flex: 1, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 },
  codeLabel: { fontSize: 9.5, fontFamily: fonts.bold, letterSpacing: 0.8 },
  code: { fontSize: 16, fontFamily: fonts.extrabold, letterSpacing: 1.2 },
  shareBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 14, paddingHorizontal: 16, height: 46 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontFamily: fonts.semibold },

  seg: { flexDirection: 'row', padding: 5, gap: 5 },
  segBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: 14 },
  segText: { fontSize: 14, fontFamily: fonts.bold },
});

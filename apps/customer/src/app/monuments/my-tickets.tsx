// /monuments/my-tickets — the customer's monument entry passes.
// Same data as the web's app/monuments/my-tickets (GET /ondc/my-tickets), laid
// out like the monuments mockup: upcoming visits as pass cards (photo, status,
// QR beside the visit facts), past and cancelled ones as short rows, picked
// with chips so the default view stays short. Tapping a QR shows it full
// screen for the gate; tapping a card opens the full ticket.
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, RefreshControl, Modal, Pressable } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, fonts } from '@prayana/shared-ui';
import { ondcAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { goBack } from '../../lib/goBack';
import { saveTickets, loadTickets, savedLabel } from '../../lib/ticketCache';
import { bookColors } from '../../lib/bookButton';
import { useMonumentImages } from '../../lib/monumentImages';
import { POPULAR_MONUMENTS, placeLabel, fromPrice, type Monument } from '../../lib/popularMonuments';
import {
  ticketMonument, ticketMonumentName, visitDateOf, shortVisitDate, slotName, passesOf, visitorCount, type MonumentTicket,
} from '../../lib/monumentTicket';
import { TicketQR } from '../../components/monuments/TicketQR';
import {
  MonumentTicketCard, MonumentTicketRow, isUpcoming, visitCountdown,
} from '../../components/monuments/MonumentTicketCard';

type Tab = 'upcoming' | 'past' | 'cancelled';

// Booked most: offered under the passes (minus ones already booked)
const SUGGEST = ['Taj Mahal', 'Red Fort', 'Qutub Minar', 'Agra Fort', "Humayun's Tomb"]
  .map((n) => POPULAR_MONUMENTS.find((m) => m.name === n))
  .filter(Boolean) as Monument[];

// Development builds only: /monuments/my-tickets?sample=1 fills the page with
// made-up tickets so the layout can be seen on an account with none. Nothing
// is fetched; the upcoming one opens the sample ticket page.
const SAMPLE_TICKETS: MonumentTicket[] = [
  {
    transactionId: 'sample', ondcOrderId: 'sample', ticketStatus: 'issued', monumentName: 'Taj Mahal',
    selection: { visitDate: new Date(Date.now() + 86400000).toISOString(), fulfillmentId: 'FORENOON_X', items: [{ id: 'A', quantity: { selected: { count: 2 } } }] },
    order: { items: [{ id: 'A', descriptor: { name: 'Adult (Indian)' } }] },
    searchIntent: { nationality: 'INDIAN' },
    ticketData: { passes: [{ token: 'SAMPLE-NOT-VALID-PASS-1' }, { token: 'SAMPLE-NOT-VALID-PASS-2' }] },
  },
  {
    transactionId: 'sample-2', ondcOrderId: 'sample-hampi-2', ticketStatus: 'used', monumentName: 'Group of Monuments, Hampi',
    selection: { visitDate: '2026-11-14T04:30:00.000Z', items: [{ id: 'A', quantity: { selected: { count: 3 } } }] },
    order: { items: [{ id: 'A', descriptor: { name: 'Adult (Indian)' } }] },
    searchIntent: { nationality: 'INDIAN' },
  },
  {
    transactionId: 'sample-3', ondcOrderId: 'sample-redfort-3', ticketStatus: 'cancelled', monumentName: 'Red Fort',
    selection: { visitDate: '2026-10-02T04:30:00.000Z', items: [{ id: 'A', quantity: { selected: { count: 1 } } }] },
    order: { items: [{ id: 'A', descriptor: { name: 'Adult (Indian)' } }] },
    searchIntent: { nationality: 'INDIAN' },
  },
];

const visitTime = (t: MonumentTicket) => visitDateOf(t)?.getTime() ?? 0;

export default function MyTicketsScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const meUid = (user as any)?.uid;
  const signedIn = !!meUid && meUid !== 'guest-user';
  const { sample: sampleParam } = useLocalSearchParams<{ sample?: string }>();
  const sample = __DEV__ && sampleParam === '1';

  const bk = bookColors(isDarkMode);
  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const cardBg = isDarkMode ? themeColors.surface : '#FFFFFF';

  const [tickets, setTickets] = useState<MonumentTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Shown from the copy on the phone (no signal): when it was saved
  const [offlineFrom, setOfflineFrom] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [qr, setQrTicket] = useState<MonumentTicket | null>(null);
  const [passIdx, setPassIdx] = useState(0);
  const setQr = (t: MonumentTicket | null) => { setPassIdx(0); setQrTicket(t); };

  const load = useCallback(async () => {
    if (sample) { setTickets(SAMPLE_TICKETS); setLoading(false); setRefreshing(false); return; }
    if (!signedIn) { setLoading(false); return; }
    // The copy on the phone first, so the QR is there at once (and with no signal)
    const saved = await loadTickets<MonumentTicket>(meUid);
    if (saved) {
      setTickets((cur) => (cur.length ? cur : saved.tickets));
      setLoading(false);
    }
    try {
      const res: any = await ondcAPI.getMyTickets();
      if (!Array.isArray(res?.tickets)) throw new Error('no tickets in reply');
      setTickets(res.tickets);
      setOfflineFrom(null);
      saveTickets(meUid, res.tickets);
    } catch {
      // No signal or the server is down: stay on the saved copy and say so
      if (saved) setOfflineFrom(saved.savedAt);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sample, signedIn, meUid]);

  // Fresh each time the page comes back into view (after booking or cancelling)
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const onRefresh = useCallback(() => { setRefreshing(true); load(); }, [load]);

  const groups = useMemo(() => {
    const upcoming = tickets.filter(isUpcoming).sort((a, b) => visitTime(a) - visitTime(b));
    const cancelled = tickets.filter((t) => t.ticketStatus === 'cancelled').sort((a, b) => visitTime(b) - visitTime(a));
    const past = tickets
      .filter((t) => !isUpcoming(t) && t.ticketStatus !== 'cancelled')
      .sort((a, b) => visitTime(b) - visitTime(a));
    return { upcoming, past, cancelled };
  }, [tickets]);

  // Opens on what matters: upcoming visits, else the latest past ones
  const shownTab: Tab = tab || (groups.upcoming.length || !groups.past.length ? 'upcoming' : 'past');
  const list = groups[shownTab];

  const monuments = useMemo(() => {
    const seen = new Map<string, Monument>();
    tickets.forEach((t) => { const m = ticketMonument(t); if (m) seen.set(m.name, m); });
    SUGGEST.forEach((m) => seen.set(m.name, m));
    return [...seen.values()];
  }, [tickets]);
  const imageFor = useMonumentImages(monuments);
  const photoOf = (t: MonumentTicket) => { const m = ticketMonument(t); return m ? imageFor[m.name] : undefined; };

  const booked = new Set(groups.upcoming.map((t) => ticketMonument(t)?.name).filter(Boolean));
  const suggestions = SUGGEST.filter((m) => !booked.has(m.name)).slice(0, 3);

  const bookMonument = (m: Monument) =>
    router.push({ pathname: '/monuments/search', params: { name: m.query, city: m.searchCity || m.city, nationality: 'INDIAN' } } as any);

  const TABS: Array<{ id: Tab; label: string; n: number }> = [
    { id: 'upcoming', label: 'Upcoming', n: groups.upcoming.length },
    { id: 'past', label: 'Past', n: groups.past.length },
    { id: 'cancelled', label: 'Cancelled', n: groups.cancelled.length },
  ];

  const header = (
    <>
      <View style={s.topRow}>
        <Pressable
          onPress={() => goBack('/monuments')}
          style={[s.round, { backgroundColor: cardBg, borderColor: themeColors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={22} color={themeColors.text} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/monuments' as any)}
          style={[s.pillBtn, { backgroundColor: cardBg, borderColor: themeColors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Book monument tickets"
        >
          <Ionicons name="add" size={18} color={themeColors.text} />
          <Text style={[s.pillBtnText, { color: themeColors.text }]}>Book tickets</Text>
        </Pressable>
      </View>
      <Text style={[s.title, { color: themeColors.text }]}>My tickets</Text>
      <Text style={[s.subtitle, { color: themeColors.textSecondary }]}>Your entry passes · show the QR at the gate</Text>
      {offlineFrom ? (
        <View style={[s.offline, { backgroundColor: isDarkMode ? 'rgba(234,179,8,0.12)' : '#FEF9C3' }]}>
          <Ionicons name="cloud-offline-outline" size={16} color={isDarkMode ? '#FDE047' : '#854D0E'} />
          <Text style={[s.offlineText, { color: isDarkMode ? '#FDE047' : '#854D0E' }]}>
            No internet · showing your saved tickets from {savedLabel(offlineFrom)}. QR codes still work at the gate.
          </Text>
        </View>
      ) : null}
    </>
  );

  return (
    <View style={[s.safe, { backgroundColor: pageBg, paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {loading ? (
        <View style={s.body}>
          {header}
          <ActivityIndicator style={{ marginTop: 60 }} size="large" color={themeColors.textSecondary} />
        </View>
      ) : !signedIn && !sample ? (
        <View style={s.body}>
          {header}
          <View style={[s.empty, { backgroundColor: cardBg }]}>
            <View style={[s.emptyIcon, { backgroundColor: bk.tint }]}>
              <Ionicons name="ticket-outline" size={30} color={bk.ink} />
            </View>
            <Text style={[s.emptyTitle, { color: themeColors.text }]}>Sign in to see your tickets</Text>
            <Text style={[s.emptySub, { color: themeColors.textSecondary }]}>Your entry passes are saved to your account.</Text>
            <Pressable onPress={() => router.push('/(auth)/login')} style={[s.cta, { backgroundColor: bk.bg }]}>
              <Text style={[s.ctaText, { color: bk.fg }]}>Sign in</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeColors.textSecondary} />}
        >
          {header}

          {tickets.length > 0 ? (
            <View style={s.chips}>
              {TABS.map((c) => {
                const on = shownTab === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setTab(c.id)}
                    style={[s.chip, { backgroundColor: on ? bk.bg : cardBg, borderColor: on ? bk.bg : themeColors.border }]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[s.chipText, { color: on ? bk.fg : themeColors.text }]}>{c.label}</Text>
                    {c.n ? (
                      <View style={[s.chipCount, { backgroundColor: on ? (isDarkMode ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.18)') : bk.tint }]}>
                        <Text style={[s.chipCountText, { color: on ? bk.fg : themeColors.textSecondary }]}>{c.n}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {list.length > 0 ? (
            <View style={{ gap: shownTab === 'upcoming' ? 16 : 10 }}>
              {list.map((t, i) =>
                shownTab === 'upcoming' ? (
                  <MonumentTicketCard
                    key={t.transactionId}
                    t={t}
                    photo={photoOf(t)}
                    cardBg={cardBg}
                    eyebrow={[i === 0 ? 'Next visit' : null, visitCountdown(t)].filter(Boolean).join(' · ') || null}
                    onQrPress={() => setQr(t)}
                  />
                ) : (
                  <MonumentTicketRow key={t.transactionId} t={t} photo={photoOf(t)} cardBg={cardBg} />
                ),
              )}
            </View>
          ) : (
            <View style={[s.empty, { backgroundColor: cardBg }]}>
              <View style={[s.emptyIcon, { backgroundColor: bk.tint }]}>
                <Ionicons name={shownTab === 'cancelled' ? 'checkmark-done-outline' : 'ticket-outline'} size={30} color={bk.ink} />
              </View>
              <Text style={[s.emptyTitle, { color: themeColors.text }]}>
                {shownTab === 'upcoming' ? (tickets.length ? 'No upcoming visits' : 'No tickets yet') : shownTab === 'past' ? 'No past visits yet' : 'Nothing cancelled'}
              </Text>
              <Text style={[s.emptySub, { color: themeColors.textSecondary }]}>
                {shownTab === 'upcoming'
                  ? 'Book official ASI tickets in a minute. Your QR pass shows up here.'
                  : shownTab === 'past'
                    ? 'Monuments you have visited will show here.'
                    : 'Tickets you cancel show here with their refund.'}
              </Text>
            </View>
          )}

          {/* The next visit is a tap away */}
          {shownTab === 'upcoming' ? (
            <>
              <Text style={[s.section, { color: themeColors.text }]}>{groups.upcoming.length ? 'Plan another visit' : 'Popular right now'}</Text>
              <View style={{ gap: 10 }}>
                {suggestions.map((m) => {
                  const price = fromPrice(m, 'INDIAN');
                  const photo = imageFor[m.name];
                  return (
                    <Pressable
                      key={m.name}
                      onPress={() => bookMonument(m)}
                      style={({ pressed }) => [s.suggest, { backgroundColor: cardBg, opacity: pressed ? 0.92 : 1 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${m.name}, ${placeLabel(m)}${price != null ? `, from ₹${price}` : ''}. Book`}
                    >
                      <View style={[s.suggestPhoto, { backgroundColor: isDarkMode ? '#1F2937' : '#E5E7EB' }]}>
                        {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.suggestName, { color: themeColors.text }]} numberOfLines={1}>{m.name}</Text>
                        <Text style={[s.suggestMeta, { color: themeColors.textSecondary }]} numberOfLines={1}>{placeLabel(m)}</Text>
                        {price != null ? (
                          <Text style={[s.suggestPrice, { color: themeColors.text }]}>
                            from ₹{price.toLocaleString('en-IN')}
                          </Text>
                        ) : null}
                      </View>
                      <View style={[s.book, { backgroundColor: bk.bg }]}>
                        <Text style={[s.bookText, { color: bk.fg }]}>Book</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}

      {/* The QR, big and on white, for the gate scanner */}
      <Modal visible={!!qr} transparent animationType="fade" onRequestClose={() => setQr(null)}>
        <Pressable style={s.backdrop} onPress={() => setQr(null)}>
          <Pressable style={[s.qrCard, { backgroundColor: cardBg }]} onPress={() => {}}>
            {qr ? (
              <>
                <Text style={[s.qrName, { color: themeColors.text }]} numberOfLines={2}>{ticketMonumentName(qr)}</Text>
                <Text style={[s.qrMeta, { color: themeColors.textSecondary }]}>
                  {(() => {
                    const d = visitDateOf(qr);
                    return [d ? shortVisitDate(d) : null, slotName(qr)].filter(Boolean).join(' · ');
                  })()}
                </Text>
                {(() => {
                  const ps = passesOf(qr);
                  const i = Math.min(passIdx, Math.max(ps.length - 1, 0));
                  const p = ps[i];
                  const people = visitorCount(qr);
                  const many = ps.length > 1;
                  return (
                    <>
                      {many ? (
                        <View style={s.passTop}>
                          <Text style={[s.passLabel, { color: themeColors.text }]}>Pass {i + 1} of {ps.length}</Text>
                          {p?.used ? (
                            <View style={s.usedPill}><Text style={s.usedText}>Used</Text></View>
                          ) : null}
                        </View>
                      ) : null}
                      <View style={s.passRow}>
                        {many ? (
                          <Pressable
                            onPress={() => setPassIdx((i - 1 + ps.length) % ps.length)}
                            hitSlop={10}
                            style={[s.arrow, { backgroundColor: bk.tint }]}
                            accessibilityLabel="Previous pass"
                          >
                            <Ionicons name="chevron-back" size={20} color={themeColors.text} />
                          </Pressable>
                        ) : null}
                        <View style={[s.qrBig, p?.used && { opacity: 0.35 }]}>
                          <TicketQR token={p?.token ?? null} kind={p?.kind ?? null} size={many ? 208 : 248} />
                        </View>
                        {many ? (
                          <Pressable
                            onPress={() => setPassIdx((i + 1) % ps.length)}
                            hitSlop={10}
                            style={[s.arrow, { backgroundColor: bk.tint }]}
                            accessibilityLabel="Next pass"
                          >
                            <Ionicons name="chevron-forward" size={20} color={themeColors.text} />
                          </Pressable>
                        ) : null}
                      </View>
                      {many ? (
                        <View style={s.dots}>
                          {ps.map((_, k) => (
                            <Pressable key={k} onPress={() => setPassIdx(k)} hitSlop={6}>
                              <View style={[s.dotLg, { backgroundColor: k === i ? themeColors.text : themeColors.border }]} />
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                      <Text style={[s.qrHint, { color: themeColors.textSecondary }]}>
                        {many
                          ? 'One QR per visitor — scan each one at the gate. Turn your screen brightness up if it doesn\'t scan.'
                          : people > 1
                            ? `This one QR lets all ${people} visitors in. Turn your screen brightness up if it doesn't scan.`
                            : "Show this at the entry gate. Turn your screen brightness up if it doesn't scan."}
                      </Text>
                    </>
                  );
                })()}
                <View style={s.qrActions}>
                  <Pressable
                    onPress={() => { const t = qr; setQr(null); router.push(`/monuments/ticket/${encodeURIComponent(t.ondcOrderId || t.transactionId)}` as any); }}
                    style={[s.qrBtn, { backgroundColor: bk.tint }]}
                  >
                    <Text style={[s.qrBtnText, { color: themeColors.text }]}>Full ticket</Text>
                  </Pressable>
                  <Pressable onPress={() => setQr(null)} style={[s.qrBtn, { backgroundColor: bk.bg }]}>
                    <Text style={[s.qrBtnText, { color: bk.fg }]}>Done</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  round: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pillBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 46, paddingHorizontal: 18, borderRadius: 23, borderWidth: 1 },
  pillBtnText: { fontSize: 15, fontFamily: fonts.bold },
  title: { fontSize: 32, fontFamily: fonts.extrabold, marginTop: 18, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, marginTop: 4 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  offlineText: { flex: 1, fontSize: 12.5, lineHeight: 17, fontFamily: fonts.semibold },

  chips: { flexDirection: 'row', gap: 8, marginTop: 18, marginBottom: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1 },
  chipText: { fontSize: 14, fontFamily: fonts.bold },
  chipCount: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  chipCountText: { fontSize: 11.5, fontFamily: fonts.extrabold },

  empty: { marginTop: 18, borderRadius: 24, padding: 24, alignItems: 'center' },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontFamily: fonts.extrabold, marginTop: 14, textAlign: 'center' },
  emptySub: { fontSize: 14, marginTop: 6, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  cta: { marginTop: 16, height: 48, paddingHorizontal: 28, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontSize: 15, fontFamily: fonts.bold },

  section: { fontSize: 19, fontFamily: fonts.extrabold, marginTop: 28, marginBottom: 12 },
  suggest: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 12, borderRadius: 22,
    shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  suggestPhoto: { width: 72, height: 72, borderRadius: 18, overflow: 'hidden' },
  suggestName: { fontSize: 16.5, fontFamily: fonts.bold },
  suggestMeta: { fontSize: 13.5, marginTop: 2 },
  suggestPrice: { fontSize: 13.5, fontFamily: fonts.bold, marginTop: 2 },
  book: { height: 42, paddingHorizontal: 20, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  bookText: { fontSize: 15, fontFamily: fonts.bold },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  qrCard: { width: '100%', maxWidth: 360, borderRadius: 28, padding: 24, alignItems: 'center' },
  qrName: { fontSize: 20, fontFamily: fonts.extrabold, textAlign: 'center' },
  qrMeta: { fontSize: 14, marginTop: 4 },
  qrBig: { marginTop: 18, padding: 16, borderRadius: 22, backgroundColor: '#FFFFFF' },
  passTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  passLabel: { fontSize: 15, fontFamily: fonts.bold },
  usedPill: { backgroundColor: '#6B72801A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  usedText: { color: '#6B7280', fontSize: 12, fontFamily: fonts.bold },
  passRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  dots: { flexDirection: 'row', gap: 8, marginTop: 12 },
  dotLg: { width: 8, height: 8, borderRadius: 4 },
  qrHint: { fontSize: 13, textAlign: 'center', marginTop: 14, lineHeight: 18 },
  qrActions: { flexDirection: 'row', gap: 10, marginTop: 18, alignSelf: 'stretch' },
  qrBtn: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  qrBtnText: { fontSize: 15, fontFamily: fonts.bold },
});

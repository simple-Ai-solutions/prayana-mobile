// /monuments/ticket/[orderId] — one ONDC monument ticket (entry pass).
// Mobile port of web app/monuments/ticket/[orderId]/page.js + QRTicketDisplay,
// CancelTicketPanel and ComplaintPanel. Same data path as the web:
// GET /ondc/my-tickets matched on ondcOrderId OR transactionId; complaints from
// GET /ondc/my-issues for this transaction; "Refresh status" fires
// POST /ondc/status.
//
// Entry passes: a QR picture, a code drawn as a QR, or (ASI) the whole
// e-ticket as a base64 PDF, which opens in the phone's PDF viewer / share
// sheet. The web also reads the gate QR out of that PDF with pdf.js; the app
// doesn't yet, so the PDF itself is the pass.
//
// Not ported: the web's tilting holo card above the pass (decorative).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, RefreshControl, Image as RNImage, Linking, Share, Platform, Pressable } from 'react-native';
import { ScrollView, TouchableOpacity } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import { useTheme, fonts, spacing, fontSize, fontWeight, borderRadius } from '@prayana/shared-ui';
import { ondcAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { goBack } from '../../../lib/goBack';
import { saveTickets, loadTickets, savedLabel } from '../../../lib/ticketCache';
import { TicketQR } from '../../../components/monuments/TicketQR';
import { Confetti } from '../../../components/monuments/Confetti';
import { ShareStory } from '../../../components/monuments/ShareStory';
import { visitCountdown } from '../../../components/monuments/MonumentTicketCard';
import { bookColors } from '../../../lib/bookButton';
import { useMonumentImages } from '../../../lib/monumentImages';
import {
  ticketMonument, ticketPlace, slotName, visitorsLine, visitorCount, type MonumentTicket,
} from '../../../lib/monumentTicket';
import { CancelTicketSheet, type CancelApi } from '../../../components/monuments/CancelTicketSheet';
import { ComplaintSheet, type ComplaintApi } from '../../../components/monuments/ComplaintSheet';
import {
  SELLER_CANCEL_REASONS, notCancellable, slotOf, formatSlot, formatValidTo, istDay, istDayKey, istTime,
} from '../../../lib/monumentTicketRules';

const SAFFRON = '#E38B29';

const STATUS_CONFIG: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string; label: string }> = {
  pending: { icon: 'time-outline', color: '#EAB308', label: 'Pending' },
  issued: { icon: 'checkmark-circle', color: '#22C55E', label: 'Active' },
  used: { icon: 'checkmark-circle', color: '#6B7280', label: 'Used' },
  expired: { icon: 'close-circle', color: '#EF4444', label: 'Expired' },
  cancelled: { icon: 'close-circle', color: '#EF4444', label: 'Cancelled' },
  // Some tickets cancelled, the rest still valid
  partially_cancelled: { icon: 'checkmark-circle', color: '#D97706', label: 'Partly cancelled' },
};

const ISSUE_ROW: Record<string, string> = {
  OPEN: 'Sent to the seller',
  PROCESSING: 'Seller working on it',
  RESOLVED: 'Resolved — waiting for you',
  CLOSED: 'Closed',
};

type Pass = { token?: string; type?: string; fulfillmentId?: string; status?: string; validTo?: string };
type Ticket = {
  transactionId: string;
  ondcOrderId?: string;
  status?: string;
  ticketStatus?: string;
  qrCode?: string;
  workbenchFlow?: string;
  ticketData?: { passes?: Pass[]; documentUrl?: string; pdfQrs?: Array<{ page?: number; token?: string; validTo?: string | null }> };
  payment?: { amount?: number; currency?: string; mode?: string };
  order?: any;
  selection?: { visitDate?: string; fulfillmentId?: string; items?: any[] };
  searchIntent?: { monumentName?: string; city?: string };
  monumentName?: string;
  visitors?: Array<{ name?: string; category?: string }>;
  cancellation?: {
    phase?: string; unsolicited?: boolean; reasonCode?: string; refundAmount?: number; chargesAmount?: number;
    refundStatus?: string; quote?: any; cancelledItems?: Array<{ id: string; count: number; name?: string }>; line?: { itemId: string; newCount: number };
  };
};
type Issue = { issueId: string; transactionId?: string; status?: string; description?: string; infoRequest?: any };

const isImageToken = (t?: string) => typeof t === 'string' && (t.startsWith('data:image') || t.startsWith('iVBOR'));
const isPdfToken = (t?: string, type?: string) =>
  typeof t === 'string' && (String(type).toUpperCase() === 'PDF' || t.startsWith('JVBER') || t.startsWith('data:application/pdf'));
const inr = (n: number) => Number(n || 0).toLocaleString('en-IN');

/** Save a base64 file to the cache and hand it to the phone (PDF viewer, Drive, WhatsApp…). */
async function openFile(b64: string, name: string, mimeType: string) {
  const data = b64.startsWith('data:') ? b64.slice(b64.indexOf(',') + 1) : b64;
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, data, { encoding: FileSystem.EncodingType.Base64 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType, dialogTitle: 'Your e-ticket', UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : 'public.png' });
  } else {
    Toast.show({ type: 'error', text1: "This phone can't open the file" });
  }
}

// ---------------------------------------------------------------------------
// Development builds only: /monuments/ticket/sample shows this made-up ticket,
// and its Cancel and Complaint buttons run against an offline stand-in for the
// seller. Nothing is fetched or sent. In a release build __DEV__ is false and
// "sample" is just an unknown order. Prices match the seller's (₹45 adult,
// child free).
const SAMPLE_TICKET: Ticket = {
  transactionId: 'SAMPLE-TXN',
  ondcOrderId: 'SAMPLE-0000-TEST',
  status: 'completed',
  ticketStatus: 'issued',
  monumentName: 'Taj Mahal',
  selection: {
    visitDate: '2026-12-10T04:30:00.000Z',
    fulfillmentId: 'FORENOON_2026-12-10',
    items: [
      { id: 'ADULT', quantity: { selected: { count: 2 } } },
      { id: 'CHILD', quantity: { selected: { count: 1 } } },
    ],
  },
  order: {
    items: [
      { id: 'ADULT', descriptor: { name: 'Adult (Indian)' } },
      { id: 'CHILD', descriptor: { name: 'Child below 15' } },
    ],
    fulfillments: [{ stops: [{ time: { range: { start: '2026-12-10T00:30:00.000Z', end: '2026-12-10T06:30:00.000Z' } } }] }],
  },
  payment: { amount: 90, currency: 'INR' },
  ticketData: {
    passes: [
      { token: 'SAMPLE-NOT-VALID-PASS-1', fulfillmentId: 'adult' },
      { token: 'SAMPLE-NOT-VALID-PASS-2', fulfillmentId: 'child' },
    ],
  },
  visitors: [
    { name: 'Sample Visitor', category: 'Adult' },
    { name: 'Sample Visitor 2', category: 'Adult' },
    { name: 'Sample Child', category: 'Child · free' },
  ],
};
// /monuments/ticket/sample-asi: the same, with an ASI-style PDF e-ticket whose
// entry QRs the server has read out (ticketData.pdfQrs). Made-up QRs that say
// SAMPLE-NOT-VALID; the "PDF" is an empty one.
const SAMPLE_ASI_TICKET: Ticket = {
  ...SAMPLE_TICKET,
  monumentName: 'Archaeological Museum, Halebidu',
  ticketData: {
    passes: [{ type: 'PDF', token: 'JVBERi0xLjQKJSVFT0YK', fulfillmentId: 'F1' }],
    pdfQrs: [
      { page: 1, token: 'iVBORw0KGgoAAAANSUhEUgAAALoAAAC6CAMAAAAu0KfDAAAABlBMVEX///8AAABVwtN+AAAACXBIWXMAAAsSAAALEgHS3X78AAABiUlEQVR42u3cSw6DMAwFwHD/S/cEIDs2NIF5q6qKyqSLKB+HMUREREREROQyRzhn7a9/s/IsdHT0d9DjbeLdOOt23YOOjr4j/XpAjLQ/68Dcs9DR0b9Gj3wT7wY6Ojr6NSu+SENHR/8yfa7NHP0Pa1N0dPQ/0bOb1JXPf95fR0dHf5BeP+mOL/CWO6RHR0e/mV4/Ds8OqdnjNHR09H3p2QOt7LQs3r3mkkF0dPSF6ZFpVnzgyx6YoaOjv48eKSmOFAL2lg+io6PvS5+7nBDvcPbKxOT+Ojo6+lb0ES7iuX5kfPupbXBER0ffip6dNsVLf+ISdHT0fen1sr+5SVVpsYeOjr4VPXuINTe8tm0koaOjL0+/o6vZpeNDJYbo6OiP03svPMy1HytcqUJHR7+N3rUInJuWNWwhoaOjL0+vD3Bz1ydu2f1CR0d/BX2uZGfUywfR0dFfR690ZvReJkdHR9+KPppenpX9U47KhXB0dPTl6UfTaybij297ZwY6OvrCdBERERERkQ/nByrRL4ndZoM4AAAAAElFTkSuQmCC' },
      { page: 2, token: 'iVBORw0KGgoAAAANSUhEUgAAALoAAAC6CAMAAAAu0KfDAAAABlBMVEX///8AAABVwtN+AAAACXBIWXMAAAsSAAALEgHS3X78AAABiElEQVR42u3cy5KCMBAFUPj/n57tbKD6EbSJ564sRTm46Eo6kOMQERERERGR25zhXB3///2r36+dCx0dfQ96/Jgryv2fUjsXOjr6TvRI4YtD45edvTx0dPRd6bWyiI6Ojp4tjpFLGlrX0dHRP06vHXM/5Rs0N0VHR/8SPduk7rz+cn8dHR39g/TnVsBfvHiPjo7+2Gk6xSvSPIpP9tDR0feg99vT8W8tG2yho6OPp9cKVq1EZm8GQkdHfzu9Rox/K97CRkdH34/eWQ6vPQ7RKbvo6OjvokcmY9kLzk4gW8MvdHT08fTaLYCRKVy2kV1sUqOjow+mZz+ND7yyD40vW89HR0cfSa+Vwuzwa0EjCR0dfTx97cJ8bTFs8WoeOjr6GPrZ2Dwr0ng6k9vioKOj70evLZIdD2ythY6Oviu9X+A6j08suDsAHR19C3qktNUmgY8XR3R09MH07FZZq4Zr6Ojob6d3ltv7JXXxPQLo6Ohj6J0mde30D248gY6OPoYuIiIiIiLyw/kDw2ItkaqusboAAAAASUVORK5CYII=' },
    ],
  },
};
const SAMPLE_PRICE: Record<string, number> = { ADULT: 45, CHILD: 0 };

/** An offline seller for the sample: answers cancel and complaint steps after a short pause. */
function makeSampleSeller() {
  let cancel: any = null;
  let issue: any = null;
  const later = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 600));
  const cancelApi: CancelApi = {
    cancelOrder: async (p) => {
      if (p.step === 'quote') {
        const gross = p.itemId
          ? (SAMPLE_PRICE[p.itemId] || 0) * (p.cancelCount || 1)
          : 2 * SAMPLE_PRICE.ADULT + SAMPLE_PRICE.CHILD;
        cancel = { req: p, phase: 'quoted', quote: { refundGross: gross, charges: 0, refund: gross } };
      } else if (cancel) {
        cancel = { ...cancel, phase: cancel.req.itemId ? 'partially_cancelled' : 'cancelled' };
      }
      return later({ success: true });
    },
    getTransaction: async () => later({ transaction: { cancellation: cancel } }),
  };
  const complaintApi: ComplaintApi = {
    raiseIssue: async ({ transactionId, type, description }) => {
      issue = { issueId: 'SAMPLE-ISSUE', transactionId, status: 'OPEN', type, description: description || type.replace(/_/g, ' ').toLowerCase() };
      return later({ issueId: issue.issueId });
    },
    getIssue: async () => {
      // The pretend seller asks for a photo on its first look at an open complaint
      if (issue?.status === 'OPEN') {
        issue = { ...issue, status: 'PROCESSING', infoRequest: { shortDesc: 'Please share a photo of the QR shown at the gate.' } };
      }
      return later({ issue });
    },
    respondToIssue: async (_id, body) => {
      if (body.reply === 'info') {
        issue = {
          ...issue, infoRequest: null, lastActionCode: 'RESOLUTION_PROPOSED',
          resolutionOptions: [{ id: 'R1', code: 'REFUND', refundAmount: 45 }],
          latest: { actions: [{ descriptor: { code: 'RESOLUTION_PROPOSED' } }] },
        };
      } else if (body.reply === 'accept') {
        issue = { ...issue, status: 'RESOLVED', lastActionCode: 'RESOLVED', resolutionOptions: [] };
      } else if (body.reply === 'reject') {
        issue = { ...issue, lastActionCode: 'REJECTED', resolutionOptions: [] };
      } else if (body.reply === 'escalate') {
        issue = { ...issue, level: 'GRIEVANCE' };
      } else if (body.reply === 'close') {
        issue = { ...issue, status: 'CLOSED' };
      }
      return later({ success: true });
    },
    uploadIssueImages: async (_id, photos) => later({ urls: photos.map((p) => p.uri) }),
  };
  return { cancelApi, complaintApi, issues: (): Issue[] => (issue ? [issue] : []), cancellation: () => cancel };
}
// ---------------------------------------------------------------------------

export default function TicketDetailScreen() {
  const { themeColors, isDarkMode } = useTheme();
  const { user } = useAuth();
  const meUid = (user as any)?.uid;
  const signedIn = !!meUid && meUid !== 'guest-user';
  const { orderId, booked } = useLocalSearchParams<{ orderId: string; booked?: string }>();
  // Straight from checkout: a little party and the story card
  const justBooked = booked === '1';
  const [party, setParty] = useState(justBooked);
  const [showStory, setShowStory] = useState(false);
  const sample = __DEV__ && (orderId === 'sample' || orderId === 'sample-asi');
  const sampleBase = orderId === 'sample-asi' ? SAMPLE_ASI_TICKET : SAMPLE_TICKET;
  const sampleSeller = useRef(sample ? makeSampleSeller() : null).current;

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [complaints, setComplaints] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  // null = closed; "new" = raise one; otherwise the issueId being followed
  const [complaintOpen, setComplaintOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const [passIdx, setPassIdx] = useState(0);
  const [offlineFrom, setOfflineFrom] = useState<number | null>(null);
  const insets = useSafeAreaInsets();
  const catalogue = ticket ? ticketMonument(ticket as unknown as MonumentTicket) : null;
  const imageFor = useMonumentImages(catalogue ? [catalogue] : []);
  const photo = catalogue ? catalogue.image || imageFor[catalogue.name] : undefined;

  const loadComplaints = useCallback(async (transactionId: string) => {
    if (sampleSeller) { setComplaints(sampleSeller.issues()); return; }
    try {
      const res: any = await ondcAPI.getMyIssues();
      setComplaints((res?.issues || []).filter((i: Issue) => i.transactionId === transactionId));
    } catch {
      // complaints are secondary; leave the list as it was
    }
  }, [sampleSeller]);

  const load = useCallback(async () => {
    if (sampleSeller) {
      // The sample shows what the pretend seller did to it (cancelled, partly…)
      const cx = sampleSeller.cancellation();
      const done = cx && ['cancelled', 'partially_cancelled'].includes(cx.phase);
      setTicket(done ? sampleAfterCancel(cx) : sampleBase);
      setComplaints(sampleSeller.issues());
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (!signedIn) { setLoading(false); return; }
    const mine = (t: Ticket) => t.ondcOrderId === orderId || t.transactionId === orderId;
    // The copy on the phone first: the QR opens at once, and with no signal
    const saved = await loadTickets<Ticket>(meUid);
    const savedOne = saved?.tickets.find(mine) || null;
    if (savedOne) {
      setTicket((cur) => cur || savedOne);
      setLoading(false);
    }
    try {
      const res: any = await ondcAPI.getMyTickets();
      if (!res?.success || !Array.isArray(res?.tickets)) throw new Error('no tickets in reply');
      const found: Ticket | undefined = res.tickets.find(mine);
      setTicket(found || null);
      setOfflineFrom(null);
      saveTickets(meUid, res.tickets);
      if (found) loadComplaints(found.transactionId);
    } catch {
      if (savedOne && saved) setOfflineFrom(saved.savedAt);
      else Toast.show({ type: 'error', text1: 'Failed to load ticket' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sampleSeller, signedIn, meUid, orderId, loadComplaints]);

  useEffect(() => { load(); }, [load]);
  const onRefresh = useCallback(() => { setRefreshing(true); load(); }, [load]);

  // One status request at a time: a seller that refuses repeated taps fills the logs
  const refreshStatus = async () => {
    if (!ticket || checking) return;
    if (sample) { Toast.show({ type: 'info', text1: 'Sample ticket · nothing to check' }); return; }
    setChecking(true);
    try {
      const res: any = await ondcAPI.checkStatus({ transactionId: ticket.transactionId });
      if (res?.upToDate) {
        Toast.show({ type: 'success', text1: 'Status is up to date' });
        load();
      } else {
        Toast.show({ type: 'success', text1: 'Status check sent' });
        setTimeout(load, 3000);
      }
    } catch (e: any) {
      Toast.show({ type: 'error', text1: e?.message || 'Status check failed' });
    } finally {
      setTimeout(() => setChecking(false), 3000);
    }
  };

  const pageBg = isDarkMode ? themeColors.background : '#F5F5F0';
  const cardBg = isDarkMode ? themeColors.surface : '#FFFFFF';
  const bk = bookColors(isDarkMode);

  const roundBtn = (icon: keyof typeof Ionicons.glyphMap, onPress: () => void, label: string, onPhoto = false) => (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.round,
        onPhoto
          ? { backgroundColor: 'rgba(255,255,255,0.92)', borderColor: 'transparent' }
          : { backgroundColor: cardBg, borderColor: themeColors.border },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Ionicons name={icon} size={22} color={onPhoto ? '#111827' : themeColors.text} />
    </Pressable>
  );

  if (loading || (!signedIn && !sample) || !ticket) {
    return (
      <View style={[styles.safe, { backgroundColor: pageBg, paddingTop: insets.top + 8 }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.plainBar}>{roundBtn('chevron-back', () => goBack('/monuments/my-tickets'), 'Back')}</View>
        <View style={styles.center}>
          {loading ? (
            <ActivityIndicator size="large" color={themeColors.text} />
          ) : !signedIn && !sample ? (
            <>
              <Ionicons name="ticket-outline" size={44} color={themeColors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: themeColors.text }]}>Sign in to see your ticket</Text>
              <Pressable style={[styles.cta, { backgroundColor: bk.bg }]} onPress={() => router.push('/(auth)/login')}>
                <Text style={[styles.ctaText, { color: bk.fg }]}>Sign in</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Ionicons name="ticket-outline" size={48} color={themeColors.textTertiary} />
              <Text style={[styles.emptyTitle, { color: themeColors.text }]}>Ticket not found</Text>
              <Text style={[styles.emptySub, { color: themeColors.textSecondary }]}>
                This ticket doesn't exist or you don't have access.
              </Text>
              <Pressable style={[styles.cta, { backgroundColor: bk.bg }]} onPress={() => router.replace('/monuments/my-tickets' as any)}>
                <Text style={[styles.ctaText, { color: bk.fg }]}>My tickets</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    );
  }

  const c = themeColors;
  const monumentName =
    ticket.monumentName || ticket.searchIntent?.monumentName || ticket.order?.items?.[0]?.descriptor?.name || 'Monument';
  const visitAt = ticket.selection?.visitDate || ticket.order?.fulfillments?.[0]?.stops?.[0]?.time?.timestamp;
  const status = STATUS_CONFIG[ticket.ticketStatus || ''] || STATUS_CONFIG.pending;
  const sellerPasses: Pass[] = ticket.ticketData?.passes?.length
    ? ticket.ticketData.passes
    : ticket.qrCode ? [{ token: ticket.qrCode }] : [];
  // ASI sends the e-ticket as a PDF; the server reads its entry QRs out (one per
  // visitor), so those are the passes shown, and the PDF stays a tap away
  const pdfPass = sellerPasses.find((p) => isPdfToken(p.token, p.type));
  const pdfQrs: Pass[] = (ticket.ticketData?.pdfQrs || [])
    .filter((q) => q?.token)
    .map((q) => ({ token: q.token, type: 'QR', validTo: q.validTo || undefined }));
  const passes: Pass[] = pdfQrs.length ? pdfQrs : sellerPasses;
  const visitors = ticket.visitors || [];
  const amount = ticket.payment?.amount;
  const orderRef = ticket.ondcOrderId || '';
  const shortRef = orderRef.slice(-8).replace(/^[^A-Za-z0-9]+/, '').toUpperCase();

  // A fully cancelled or expired ticket must not pass for a valid one: its QR
  // is faded and stamped, with nothing to download or share
  const dead = ticket.ticketStatus === 'cancelled' || ticket.ticketStatus === 'expired';
  const stamp = ticket.ticketStatus === 'expired' ? 'EXPIRED' : 'CANCELLED';
  const slot = slotOf(ticket.order);
  const validTos = [...new Set(passes.map((p) => p.validTo).filter(Boolean))] as string[];
  const sharedValidTo = validTos.length === 1 && passes.every((p) => p.validTo) ? validTos[0] : null;
  // The seller's passes all stop working before the visit day: it confirmed a
  // different date than the one chosen. Say so rather than show two dates.
  const lastValidTo = slot?.end || (validTos.length ? validTos.reduce((a, b) => (new Date(a) > new Date(b) ? a : b)) : null);
  const wrongDay = !dead && !!visitAt && !!lastValidTo && istDayKey(lastValidTo) < istDayKey(visitAt);

  // Cancellation
  const cx = ticket.cancellation || {};
  const cancelledOutcome = ['cancelled', 'partially_cancelled'].includes(cx.phase || '');
  const awaitingSeller = ['quote_requested', 'confirm_requested'].includes(cx.phase || '');
  const itemName = (id: string) => ticket.order?.items?.find((i: any) => i.id === id)?.descriptor?.name || 'Ticket';
  const cancelledItems: Array<{ id: string; count: number; name?: string }> = cx.cancelledItems?.length
    ? cx.cancelledItems
    : cx.phase === 'partially_cancelled' && cx.line
      ? (() => {
          const was = ticket.order?.items?.find((i: any) => i.id === cx.line!.itemId)?.quantity?.selected?.count;
          return was > cx.line!.newCount ? [{ id: cx.line!.itemId, count: was - cx.line!.newCount }] : [];
        })()
      : [];
  const stillValid = (ticket.selection?.items || []).filter((l: any) => l.quantity?.selected?.count > 0);
  const refundGiven = cx.quote?.given !== false;
  const live = ticket.status === 'completed' && !['cancelled', 'used', 'expired'].includes(ticket.ticketStatus || '');
  const visitPassed = !!visitAt && istDayKey(visitAt) < istDayKey(openedAt);
  const sellerBlocks = notCancellable(ticket.order);
  // A Workbench test flow without a cancel step refuses one
  const workbenchNoCancel = !!ticket.workbenchFlow && !/cancel/i.test(ticket.workbenchFlow);
  const canCancel = live && !visitPassed && !sellerBlocks && !workbenchNoCancel;
  const openComplaint = complaints.some((i) => i.status !== 'CLOSED');

  // Hero: the monument's photo, with "Tomorrow · Forenoon" over the name
  const mt = ticket as unknown as MonumentTicket;
  const place = ticketPlace(mt);
  const countdown = visitCountdown(mt);
  const slotWord = slotName(mt);
  const eyebrow = dead
    ? null
    : ticket.ticketStatus === 'used'
      ? visitAt ? `Visited · ${istDay(visitAt)}` : 'Visited'
      : [countdown, slotWord].filter(Boolean).join(' · ') || null;
  const who = visitorsLine(mt) || (visitors.length ? `${visitors.length} ${visitors.length === 1 ? 'person' : 'people'}` : null);
  const people = visitorCount(mt) || visitors.length;

  // One pass on screen at a time; arrows and dots move between them
  const many = passes.length > 1;
  const pi = Math.min(passIdx, Math.max(passes.length - 1, 0));
  const shown = passes[pi];
  const passWord = (p?: Pass) => {
    const f = String(p?.fulfillmentId || '');
    return /^[a-z][a-z ]{1,14}$/i.test(f) ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : null;
  };
  const shownIsPdf = !!shown?.token && isPdfToken(shown.token, shown.type);
  const qrNote = !passes.length || dead || shownIsPdf
    ? null
    : many
      ? 'One QR per visitor · scan each one at the gate'
      : people > 1
        ? `This one QR lets all ${people} visitors in`
        : 'Show this QR at the entry gate';

  const copyRef = async () => {
    await Clipboard.setStringAsync(orderRef);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = async () => {
    try {
      await Share.share({
        title: `Monument Ticket - ${monumentName}`,
        message: `Entry pass for ${monumentName}${visitAt ? ` on ${istDay(visitAt)}` : ''}. Booking ref: ${shortRef || ticket.transactionId}`,
      });
    } catch {
      // user dismissed
    }
  };

  // Download: the PDF e-ticket or the seller's QR picture, to keep offline
  // The official document when there is one (ASI's PDF), else the QR picture
  const first = pdfPass || passes[0];
  const downloadable = !!first?.token && (isPdfToken(first.token, first.type) || isImageToken(first.token));
  const download = async () => {
    if (!first?.token) return;
    try {
      if (isPdfToken(first.token, first.type)) await openFile(first.token, `prayana-ticket-${orderRef || 'pass'}.pdf`, 'application/pdf');
      else await openFile(first.token, `prayana-ticket-${orderRef || 'pass'}.png`, 'image/png');
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't save the ticket" });
    }
  };

  const muted = { color: c.textSecondary };
  const boxStyle = [styles.box, { backgroundColor: cardBg }];

  const facts: Array<{ k: string; v: string; red?: boolean; ref?: boolean }> = [];
  if (visitAt) facts.push({ k: 'Date', v: istDay(visitAt) });
  if (slot && !dead) {
    facts.push({
      k: slotWord ? `${slotWord} entry` : 'Entry time',
      v: istDay(slot.start) === istDay(slot.end) ? `${istTime(slot.start)} – ${istTime(slot.end)}` : formatSlot(slot),
      red: wrongDay,
    });
  } else if (sharedValidTo && !dead) {
    facts.push({ k: 'Valid until', v: formatValidTo(sharedValidTo), red: wrongDay });
  }
  if (who) facts.push({ k: 'Visitors', v: who });
  if (orderRef) facts.push({ k: 'Booking ref', v: shortRef, ref: true });
  if (amount != null && amount > 0) facts.push({ k: 'Paid', v: `₹${inr(amount)}` });

  // A grouped list row (Manage / Help)
  const Row = ({ icon, label, sub, onPress, tone, busy, last }: {
    icon: keyof typeof Ionicons.glyphMap; label: string; sub?: string | null; onPress?: () => void;
    tone?: 'red'; busy?: boolean; last?: boolean;
  }) => {
    const col = tone === 'red' ? '#EF4444' : c.text;
    return (
      <Pressable
        onPress={onPress}
        disabled={!onPress || busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }, pressed && { opacity: 0.7 }]}
      >
        <View style={[styles.rowIcon, { backgroundColor: tone === 'red' ? (isDarkMode ? 'rgba(239,68,68,0.15)' : '#FEF2F2') : bk.tint }]}>
          {busy ? <ActivityIndicator size="small" color={col} /> : <Ionicons name={icon} size={18} color={col} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowLabel, { color: col }]}>{label}</Text>
          {sub ? <Text style={[styles.rowSub, muted]} numberOfLines={2}>{sub}</Text> : null}
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={18} color={c.textTertiary} /> : null}
      </Pressable>
    );
  };

  return (
    <View style={[styles.safe, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" progressViewOffset={insets.top} />}
      >
        {/* Hero: the monument's photo */}
        <View style={[styles.hero, { height: 290 + insets.top }]}>
          {photo ? (
            <Image source={{ uri: photo }} style={[StyleSheet.absoluteFill, dead && { opacity: 0.6 }]} contentFit="cover" transition={200} />
          ) : (
            <LinearGradient colors={['#334155', '#0F172A']} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']}
            locations={[0, 0.35, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.heroBar, { top: insets.top + 8 }]}>
            {roundBtn('chevron-back', () => goBack('/monuments/my-tickets'), 'Back', true)}
            {!dead ? roundBtn('share-outline', share, 'Share ticket', true) : null}
          </View>
          <View style={styles.heroText}>
            <View style={styles.heroBadge}>
              <View style={[styles.heroDot, { backgroundColor: status.color }]} />
              <Text style={styles.heroBadgeText}>{status.label}</Text>
            </View>
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
            <Text style={styles.heroName} numberOfLines={2}>{monumentName}</Text>
            {place ? (
              <View style={styles.heroPlace}>
                <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.85)" />
                <Text style={styles.heroPlaceText} numberOfLines={1}>{place}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={[styles.sheet, { backgroundColor: pageBg }]}>
          {offlineFrom ? (
            <View style={[styles.sampleBanner, { backgroundColor: isDarkMode ? 'rgba(234,179,8,0.12)' : '#FEF9C3' }]}>
              <Ionicons name="cloud-offline-outline" size={16} color={isDarkMode ? '#FDE047' : '#854D0E'} />
              <Text style={[styles.sampleText, { color: isDarkMode ? '#FDE047' : '#854D0E' }]}>
                No internet · saved copy from {savedLabel(offlineFrom)}. The QR still works at the gate; status and cancelling need a connection.
              </Text>
            </View>
          ) : null}
          {sample ? (
            <View style={styles.sampleBanner}>
              <Ionicons name="flask-outline" size={16} color="#92400E" />
              <Text style={styles.sampleText}>
                SAMPLE · not a real ticket. Cancel and complaint here use a pretend seller; nothing is booked or sent.
              </Text>
            </View>
          ) : null}

          {justBooked && !dead ? (
            <View style={[styles.cheer, { backgroundColor: cardBg }]}>
              <Text style={styles.cheerEmoji}>🎉</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cheerTitle, { color: c.text }]}>You're all set!</Text>
                <Text style={[styles.cheerText, muted]}>
                  Your tickets are booked{visitAt ? ` for ${istDay(visitAt)}` : ''}. Show the QR below at the gate — it works offline too.
                </Text>
                <Pressable onPress={() => setShowStory(true)} style={[styles.cheerBtn, { backgroundColor: bk.bg }]} accessibilityRole="button">
                  <Ionicons name="sparkles" size={15} color={bk.fg} />
                  <Text style={[styles.cheerBtnText, { color: bk.fg }]}>Share your story</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* The entry pass */}
          <View style={[styles.ticket, { backgroundColor: cardBg }]}>
            <View style={styles.ticketTop}>
              <View style={styles.kicker}>
                <Ionicons name="ticket-outline" size={15} color={c.textSecondary} />
                <Text style={[styles.kickerText, muted]}>ENTRY PASS</Text>
              </View>
              {many ? (
                <Text style={[styles.passCount, { color: c.text }]}>
                  Pass {pi + 1} of {passes.length}{passWord(shown) ? ` · ${passWord(shown)}` : ''}
                </Text>
              ) : null}
            </View>

            {passes.length ? (
              <View style={styles.qrRow}>
                {many ? (
                  <Pressable onPress={() => setPassIdx((pi - 1 + passes.length) % passes.length)} hitSlop={10} style={[styles.arrow, { backgroundColor: bk.tint }]} accessibilityLabel="Previous pass">
                    <Ionicons name="chevron-back" size={20} color={c.text} />
                  </Pressable>
                ) : null}
                <View style={styles.qrFrame}>
                  <View style={dead || shown?.status === 'CLAIMED' ? styles.faded : null} pointerEvents={dead ? 'none' : 'auto'}>
                    <PassCode token={shown?.token} type={shown?.type} orderRef={orderRef} size={many ? 196 : 220} />
                  </View>
                  {dead || shown?.status === 'CLAIMED' ? (
                    <View style={styles.stampWrap} pointerEvents="none">
                      <Text style={[styles.stamp, !dead && { borderColor: '#6B7280', color: '#6B7280' }]}>{dead ? stamp : 'USED'}</Text>
                    </View>
                  ) : null}
                </View>
                {many ? (
                  <Pressable onPress={() => setPassIdx((pi + 1) % passes.length)} hitSlop={10} style={[styles.arrow, { backgroundColor: bk.tint }]} accessibilityLabel="Next pass">
                    <Ionicons name="chevron-forward" size={20} color={c.text} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={[styles.qrPending, { backgroundColor: bk.tint }]}>
                <ActivityIndicator color={c.textSecondary} />
                <Text style={[styles.pendingText, muted]}>Your QR is on its way from the seller</Text>
              </View>
            )}

            {many ? (
              <View style={styles.dots}>
                {passes.map((_, k) => (
                  <Pressable key={k} onPress={() => setPassIdx(k)} hitSlop={6} accessibilityLabel={`Pass ${k + 1}`}>
                    <View style={[styles.dot, { backgroundColor: k === pi ? c.text : c.border }, k === pi && { width: 18 }]} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            {qrNote ? <Text style={[styles.qrNote, muted]}>{qrNote}</Text> : null}
            {pdfQrs.length && pdfPass?.token && !dead ? (
              <Pressable
                onPress={() =>
                  openFile(pdfPass.token!, `prayana-ticket-${orderRef || 'pass'}.pdf`, 'application/pdf').catch(() =>
                    Toast.show({ type: 'error', text1: "The e-ticket couldn't be opened." }),
                  )}
                style={styles.pdfLink}
                accessibilityRole="button"
              >
                <Ionicons name="document-text-outline" size={15} color={bk.ink} />
                <Text style={[styles.pdfLinkText, { color: bk.ink }]}>Open ASI e-ticket (PDF)</Text>
              </Pressable>
            ) : null}
            {shown?.validTo && !sharedValidTo && !slot && !dead ? (
              <Text style={[styles.qrNote, muted]}>Valid until {formatValidTo(shown.validTo)}</Text>
            ) : null}

            {/* Tear line */}
            <View style={styles.tear}>
              <View style={[styles.notch, styles.notchL, { backgroundColor: pageBg }]} />
              <View style={[styles.dash, { borderColor: c.border }]} />
              <View style={[styles.notch, styles.notchR, { backgroundColor: pageBg }]} />
            </View>

            <View style={styles.grid}>
              {facts.map((f) => (
                <View key={f.k} style={styles.fact}>
                  <Text style={[styles.factKey, { color: c.textTertiary }]}>{f.k}</Text>
                  {f.ref ? (
                    <Pressable onPress={copyRef} style={styles.refRow} accessibilityLabel={`Copy booking reference ${orderRef}`}>
                      <Text style={[styles.factVal, styles.mono, { color: c.text }]}>{f.v}</Text>
                      <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={14} color={copied ? '#22C55E' : c.textTertiary} />
                    </Pressable>
                  ) : (
                    <Text style={[styles.factVal, { color: f.red ? '#EF4444' : c.text }]}>{f.v}</Text>
                  )}
                </View>
              ))}
            </View>

            {wrongDay && lastValidTo && visitAt ? (
              <View style={[styles.alert, { backgroundColor: isDarkMode ? 'rgba(239,68,68,0.1)' : '#FEF2F2' }]}>
                <Text style={[styles.alertTitle, { color: isDarkMode ? '#FCA5A5' : '#B91C1C' }]}>This pass isn't for your visit date</Text>
                <Text style={[styles.alertText, { color: isDarkMode ? '#FCA5A5' : '#B91C1C' }]}>
                  The seller issued it for {istDay(lastValidTo)}, and it stops working at {formatValidTo(lastValidTo)}, before your visit on{' '}
                  {istDay(visitAt)}. Raise a complaint below ("The ticket is for a different date or slot") so the seller can correct it.
                </Text>
              </View>
            ) : null}

            {visitors.length > 0 ? (
              <View style={[styles.people, { backgroundColor: bk.tint }]}>
                {visitors.map((v, i) => {
                  const initials = String(v.name || '?').split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
                  return (
                    <View key={i} style={[styles.person, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                      <View style={[styles.avatar, { backgroundColor: cardBg }]}>
                        <Text style={[styles.avatarText, { color: c.text }]}>{initials}</Text>
                      </View>
                      <Text style={[styles.personName, { color: c.text }]} numberOfLines={2}>{v.name}</Text>
                      {v.category ? <Text style={[styles.personCat, muted]}>{v.category}</Text> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {ticket.ticketData?.documentUrl ? (
              <Pressable onPress={() => Linking.openURL(ticket.ticketData!.documentUrl!)} style={styles.docLink}>
                <Ionicons name="document-text-outline" size={15} color={bk.ink} />
                <Text style={[styles.docLinkText, { color: bk.ink }]}>View full ticket document</Text>
              </Pressable>
            ) : null}

            {/* Nothing to download or share once cancelled */}
            {!dead ? (
              <View style={styles.passActions}>
                {downloadable ? (
                  <Pressable onPress={download} style={[styles.actionBtn, { backgroundColor: bk.bg }]}>
                    <Ionicons name="download-outline" size={17} color={bk.fg} />
                    <Text style={[styles.actionText, { color: bk.fg }]}>Download</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={share} style={[styles.actionBtn, { backgroundColor: downloadable ? bk.tint : bk.bg }]}>
                  <Ionicons name="share-social-outline" size={17} color={downloadable ? c.text : bk.fg} />
                  <Text style={[styles.actionText, { color: downloadable ? c.text : bk.fg }]}>Share ticket</Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ height: 18 }} />
            )}
          </View>

          {/* Cancellation outcome */}
          {cancelledOutcome ? (
            <View style={boxStyle}>
              <View style={styles.boxHead}>
                <Ionicons name="receipt-outline" size={18} color={c.text} />
                <Text style={[styles.boxTitle, { color: c.text }]}>
                  {cx.phase === 'partially_cancelled' ? 'Some tickets were cancelled' : cx.unsolicited ? 'Cancelled by the seller' : 'Cancelled'}
                </Text>
              </View>
              {cx.unsolicited && cx.reasonCode && SELLER_CANCEL_REASONS[cx.reasonCode] ? (
                <Text style={[styles.boxText, muted]}>Reason: {SELLER_CANCEL_REASONS[cx.reasonCode]}</Text>
              ) : null}
              {cx.phase === 'partially_cancelled' && (cancelledItems.length > 0 || stillValid.length > 0) ? (
                <View style={{ gap: 4, marginTop: 4 }}>
                  {cancelledItems.map((i) => (
                    <View key={`x-${i.id}`} style={styles.lineRow}>
                      <Ionicons name="close-circle" size={16} color="#EF4444" />
                      <Text style={[styles.boxText, muted]}>Cancelled: {i.count} × {i.name || itemName(i.id)}</Text>
                    </View>
                  ))}
                  {stillValid.map((l: any) => (
                    <View key={`v-${l.id}`} style={styles.lineRow}>
                      <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
                      <Text style={[styles.boxText, muted]}>Still valid: {l.quantity.selected.count} × {itemName(l.id)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <Text style={[styles.boxText, muted, { marginTop: 4 }]}>
                {refundGiven
                  ? `Refund ₹${inr(cx.refundAmount || 0)}` +
                    ((cx.chargesAmount || 0) > 0 ? ` (after ₹${inr(cx.chargesAmount!)} cancellation charges)` : '') +
                    // Only for real payments: a test booking took no money
                    (ticket.payment?.mode === 'razorpay' && Number(cx.refundAmount) > 0
                      ? ['INITIATED', 'PROCESSED'].includes(cx.refundStatus || '')
                        ? '\nRefund started to your original payment method. It usually reaches you in 5–7 working days.'
                        : '\nYour refund is being processed to your original payment method.'
                      : '')
                  : "Refund: the seller hasn't sent the refund amount yet. It will show here when they do."}
              </Text>
            </View>
          ) : null}

          {/* A cancellation the seller hasn't answered yet */}
          {awaitingSeller ? (
            <View style={[styles.box, { backgroundColor: isDarkMode ? cardBg : '#FFFBEB' }]}>
              <Text style={[styles.boxTitle, { color: isDarkMode ? c.text : '#78350F' }]}>Cancellation requested – waiting for the seller</Text>
              <Text style={[styles.boxText, { color: isDarkMode ? c.textSecondary : '#92400E' }]}>
                This page updates when they reply. Tap Refresh status, or Cancel ticket to try again.
              </Text>
            </View>
          ) : null}

          {/* Manage */}
          <Text style={[styles.section, { color: c.text }]}>Manage booking</Text>
          <View style={[styles.group, { backgroundColor: cardBg }]}>
            {!dead && !visitPassed ? (
              <Row icon="sparkles-outline" label="Share your story" sub="A picture for Instagram or WhatsApp — no QR on it" onPress={() => setShowStory(true)} />
            ) : null}
            <Row icon="refresh" label={checking ? 'Checking…' : 'Refresh status'} sub="Ask the seller for the latest on this ticket" onPress={refreshStatus} busy={checking} last={!canCancel && !(live && (visitPassed || sellerBlocks))} />
            {canCancel ? (
              <Row icon="close-circle-outline" label="Cancel ticket" sub="See your refund before you confirm" onPress={() => setShowCancel(true)} tone="red" last />
            ) : live && visitPassed ? (
              <Row icon="lock-closed-outline" label="Can't cancel" sub="This visit date has passed." last />
            ) : live && sellerBlocks ? (
              <Row icon="lock-closed-outline" label="Can't cancel" sub="The seller doesn't allow cancelling this ticket." last />
            ) : null}
          </View>

          {/* Complaints (ONDC IGM) */}
          {orderRef ? (
            <>
              <Text style={[styles.section, { color: c.text }]}>Need help?</Text>
              <View style={[styles.group, { backgroundColor: cardBg }]}>
                {complaints.map((i, k) => (
                  <Row
                    key={i.issueId}
                    icon="chatbubbles-outline"
                    label={`${ISSUE_ROW[i.status || ''] || i.status}${i.infoRequest ? ' · the seller has a question' : ''}`}
                    sub={i.description || null}
                    onPress={() => setComplaintOpen(i.issueId)}
                    last={openComplaint && k === complaints.length - 1}
                  />
                ))}
                {/* One open complaint per booking (the server refuses a second) */}
                {!openComplaint ? (
                  <Row icon="chatbubble-ellipses-outline" label="Raise a complaint" sub="Wrong date, entry refused, refund issue…" onPress={() => setComplaintOpen('new')} last />
                ) : null}
              </View>
              {openComplaint ? (
                <Text style={[styles.note, muted]}>You have an open complaint on this booking. Tap it above to follow it up.</Text>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      {showCancel && ticket.ticketStatus !== 'cancelled' ? (
        <CancelTicketSheet
          ticket={ticket}
          api={sampleSeller?.cancelApi}
          onClose={() => { setShowCancel(false); load(); }}
          onDone={() => {
            setShowCancel(false);
            Toast.show({ type: 'success', text1: 'Cancelled. The refund details are on your ticket.' });
            load();
          }}
        />
      ) : null}

      <ShareStory
        visible={showStory}
        onClose={() => setShowStory(false)}
        monumentName={monumentName}
        visitDate={visitAt}
        people={people}
        photo={photo}
      />
      {party ? <Confetti onDone={() => setParty(false)} /> : null}

      {complaintOpen ? (
        <ComplaintSheet
          transactionId={ticket.transactionId}
          issueId={complaintOpen === 'new' ? null : complaintOpen}
          api={sampleSeller?.complaintApi}
          onChange={() => loadComplaints(ticket.transactionId)}
          onClose={() => { setComplaintOpen(null); loadComplaints(ticket.transactionId); }}
        />
      ) : null}
    </View>
  );
}

/** The sample ticket after the pretend seller cancelled all or some of it. */
function sampleAfterCancel(cx: any): Ticket {
  const q = cx.quote;
  if (cx.phase === 'cancelled') {
    return { ...SAMPLE_TICKET, ticketStatus: 'cancelled', cancellation: { phase: 'cancelled', refundAmount: q.refund, chargesAmount: q.charges, quote: q } };
  }
  const { itemId, cancelCount = 1 } = cx.req;
  const items = (SAMPLE_TICKET.selection!.items || []).map((l: any) =>
    l.id === itemId ? { ...l, quantity: { selected: { count: Math.max(0, l.quantity.selected.count - cancelCount) } } } : l,
  );
  return {
    ...SAMPLE_TICKET,
    ticketStatus: 'partially_cancelled',
    selection: { ...SAMPLE_TICKET.selection, items },
    cancellation: {
      phase: 'partially_cancelled', refundAmount: q.refund, chargesAmount: q.charges, quote: q,
      cancelledItems: [{ id: itemId, count: cancelCount }],
    },
  };
}

/** A pass: the seller's QR image, a QR drawn from the code, or the PDF e-ticket to open. */
function PassCode({ token, type, orderRef, size = 192 }: { token?: string; type?: string; orderRef: string; size?: number }) {
  if (!token) return null;
  if (isPdfToken(token, type)) {
    const open = () =>
      openFile(token, `prayana-ticket-${orderRef || 'pass'}.pdf`, 'application/pdf').catch(() =>
        Toast.show({ type: 'error', text1: "This ticket file couldn't be opened. Contact support with your booking ID." }),
      );
    return (
      <View style={styles.pdfPass}>
        <View style={styles.pdfIcon}>
          <Ionicons name="document-text-outline" size={40} color="#DC2626" />
        </View>
        <Text style={styles.pdfTitle}>Your e-ticket</Text>
        <Text style={styles.pdfSub}>E-ticket from the seller (PDF). Show its QR at the entry.</Text>
        <TouchableOpacity onPress={open} style={styles.pdfBtn} accessibilityLabel="Open e-ticket">
          <Ionicons name="eye-outline" size={15} color="#fff" />
          <Text style={styles.pdfBtnText}>Open e-ticket</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (isImageToken(token)) {
    const uri = token.startsWith('data:') ? token : `data:image/png;base64,${token}`;
    return <RNImage source={{ uri }} style={{ width: size, height: size }} resizeMode="contain" />;
  }
  if (/^https?:\/\//.test(token)) {
    return <RNImage source={{ uri: token }} style={{ width: size, height: size }} resizeMode="contain" />;
  }
  const copy = async () => {
    await Clipboard.setStringAsync(String(token));
    Toast.show({ type: 'success', text1: 'Entry code copied' });
  };
  if (token.length <= 2000) {
    return (
      <View style={{ alignItems: 'center', gap: 10 }}>
        <TicketQR token={token} kind="code" size={size} />
        <TouchableOpacity onPress={copy} style={styles.copyRow} accessibilityLabel="Entry code, tap to copy">
          <Ionicons name="copy-outline" size={13} color="#6B7280" />
          <Text style={styles.copyText}>Show at the gate · tap to copy code</Text>
        </TouchableOpacity>
      </View>
    );
  }
  // Too long for a QR: never drawn, shown cut short
  return (
    <View style={styles.codeBox}>
      <Text style={styles.codeLabel}>ENTRY CODE</Text>
      <Text style={styles.codeText} numberOfLines={4}>{String(token).slice(0, 120)}…</Text>
    </View>
  );
}

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const styles = StyleSheet.create({
  safe: { flex: 1 },
  plainBar: { paddingHorizontal: 20 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  emptyTitle: { fontSize: 20, fontFamily: fonts.extrabold, textAlign: 'center' },
  emptySub: { fontSize: fontSize.sm, textAlign: 'center', maxWidth: 280 },
  cta: { borderRadius: 999, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 28, marginTop: spacing.sm },
  ctaText: { fontFamily: fonts.bold, fontSize: 15 },

  hero: { justifyContent: 'flex-end' },
  heroBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  heroText: { paddingHorizontal: 22, paddingBottom: 46 },
  heroBadge: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10,
    backgroundColor: 'rgba(255,255,255,0.94)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
  },
  heroDot: { width: 8, height: 8, borderRadius: 4 },
  heroBadgeText: { fontSize: 13, fontFamily: fonts.bold, color: '#111827' },
  eyebrow: { color: '#FDE047', fontSize: 14, fontFamily: fonts.bold },
  heroName: { color: '#fff', fontSize: 32, lineHeight: 38, fontFamily: fonts.extrabold, marginTop: 2 },
  heroPlace: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  heroPlaceText: { color: 'rgba(255,255,255,0.88)', fontSize: 14, fontFamily: fonts.medium },

  sheet: { marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 16, gap: 14 },
  sampleBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16,
    paddingHorizontal: spacing.md, paddingVertical: 10, backgroundColor: '#FEF3C7',
  },
  sampleText: { flex: 1, color: '#92400E', fontSize: fontSize.xs, fontWeight: fontWeight.semibold },

  ticket: {
    borderRadius: 26,
    shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  ticketTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kickerText: { fontSize: 12, fontFamily: fonts.bold, letterSpacing: 1.4 },
  passCount: { fontSize: 13, fontFamily: fonts.bold },
  qrRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 14 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  qrFrame: {
    padding: 14, borderRadius: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(17,24,39,0.08)',
  },
  faded: { opacity: 0.15 },
  stampWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  stamp: {
    transform: [{ rotate: '-12deg' }], paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, borderWidth: 2,
    borderColor: '#EF4444', color: '#EF4444', fontSize: 20, fontWeight: '800', letterSpacing: 3, backgroundColor: 'rgba(255,255,255,0.85)', overflow: 'hidden',
  },
  qrPending: { marginHorizontal: 20, marginTop: 14, height: 180, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 10 },
  pendingText: { fontSize: 13 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pdfLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, alignSelf: 'center', paddingVertical: 4 },
  pdfLinkText: { fontSize: 13.5, fontFamily: fonts.semibold, textDecorationLine: 'underline' },
  qrNote: { fontSize: 13, textAlign: 'center', marginTop: 10, paddingHorizontal: 20 },
  pdfPass: { width: 220, alignItems: 'center', paddingVertical: spacing.sm },
  pdfIcon: { width: 80, height: 96, borderRadius: 14, backgroundColor: '#FEF2F2', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FEE2E2' },
  pdfTitle: { marginTop: 12, fontSize: fontSize.sm, fontWeight: fontWeight.bold, color: '#111827' },
  pdfSub: { marginTop: 2, fontSize: fontSize.xs, color: '#6B7280', textAlign: 'center' },
  pdfBtn: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#111827', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  pdfBtnText: { color: '#fff', fontSize: fontSize.xs, fontWeight: fontWeight.bold },
  codeBox: { width: 220, alignItems: 'center', paddingVertical: spacing.md, gap: 6 },
  codeLabel: { fontSize: 11, fontWeight: fontWeight.bold, letterSpacing: 1.2, color: '#9CA3AF' },
  codeText: { fontFamily: MONO, fontSize: 12, color: '#111827', textAlign: 'center' },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  copyText: { fontSize: fontSize.xs, color: '#6B7280' },

  tear: { flexDirection: 'row', alignItems: 'center', marginTop: 18, height: 24 },
  notch: { width: 24, height: 24, borderRadius: 12 },
  notchL: { marginLeft: -12 },
  notchR: { marginRight: -12 },
  dash: { flex: 1, borderTopWidth: 1.5, borderStyle: 'dashed', marginHorizontal: 6 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, paddingTop: 8, rowGap: 16 },
  fact: { width: '50%', paddingRight: 8 },
  factKey: { fontSize: 12 },
  factVal: { fontSize: 15, fontFamily: fonts.bold, marginTop: 2 },
  refRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  mono: { fontFamily: MONO, fontWeight: '700' },
  alert: { marginHorizontal: 20, marginTop: 16, borderRadius: 16, padding: spacing.md, gap: 4 },
  alertTitle: { fontSize: fontSize.sm, fontWeight: fontWeight.bold },
  alertText: { fontSize: fontSize.sm, lineHeight: 19 },
  people: { marginHorizontal: 20, marginTop: 18, borderRadius: 18, paddingHorizontal: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 13, fontFamily: fonts.bold },
  personName: { flex: 1, fontSize: 14, fontFamily: fonts.semibold },
  personCat: { fontSize: 12.5 },
  docLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 16 },
  docLinkText: { fontSize: 14, fontFamily: fonts.semibold, textDecorationLine: 'underline' },

  passActions: { flexDirection: 'row', gap: 10, padding: 20, paddingTop: 20 },
  actionBtn: { flex: 1, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 25 },
  actionText: { fontSize: 15, fontFamily: fonts.bold },
  note: { fontSize: 12, marginTop: -6, paddingHorizontal: 4 },

  box: { borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16, gap: 4 },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  boxTitle: { fontSize: 15, fontFamily: fonts.bold },
  boxText: { fontSize: fontSize.sm, lineHeight: 19 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  cheer: {
    flexDirection: 'row', gap: 12, borderRadius: 22, padding: 16,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  cheerEmoji: { fontSize: 30 },
  cheerTitle: { fontSize: 18, fontFamily: fonts.extrabold },
  cheerText: { fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  cheerBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, borderRadius: 20, paddingHorizontal: 16, marginTop: 12 },
  cheerBtnText: { fontSize: 14, fontFamily: fonts.bold },
  section: { fontSize: 18, fontFamily: fonts.extrabold, marginTop: 8, marginLeft: 4 },
  group: { borderRadius: 22, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontFamily: fonts.bold },
  rowSub: { fontSize: 12.5, marginTop: 1 },
});

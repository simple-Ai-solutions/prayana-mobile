// Reading an ONDC monument ticket (GET /ondc/my-tickets) the way the web does
// (travel-ai-nextjs app/monuments/my-tickets and ticket/[orderId]).
import { findMonument, placeLabel, type Monument } from './popularMonuments';

export type MonumentTicket = {
  transactionId: string;
  ondcOrderId?: string;
  status?: string;
  ticketStatus?: string;
  qrCode?: string;
  ticketData?: {
    passes?: Array<{ token?: string; type?: string; fulfillmentId?: string; validTo?: string; status?: string }>;
    /** Entry QRs the server read out of a PDF e-ticket (ASI), one per visitor page. */
    pdfQrs?: Array<{ page?: number; token?: string; validTo?: string | null }>;
  };
  payment?: { amount?: number; currency?: string };
  order?: any;
  selection?: { visitDate?: string; fulfillmentId?: string; items?: Array<{ id?: string; quantity?: { selected?: { count?: number } } }> };
  searchIntent?: { monumentName?: string; city?: string; nationality?: string };
  monumentName?: string;
  visitors?: any[];
  createdAt?: string;
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const IST_MS = 330 * 60 * 1000;

export const ticketMonumentName = (t: MonumentTicket) =>
  t.monumentName || t.searchIntent?.monumentName || t.order?.items?.[0]?.descriptor?.name || 'Monument';

/** Our catalogue entry for the ticket's monument (photo, city), if it is one. */
export const ticketMonument = (t: MonumentTicket): Monument | null => findMonument(ticketMonumentName(t));

export const ticketPlace = (t: MonumentTicket): string | null => {
  const m = ticketMonument(t);
  return m ? placeLabel(m) : t.searchIntent?.city || null;
};

export function visitDateOf(t: MonumentTicket): Date | null {
  const v = t.selection?.visitDate || t.order?.fulfillments?.[0]?.stops?.[0]?.time?.timestamp;
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

/** "Sat, 12 Dec" in India time (by hand: Intl time zones are unreliable on Hermes). */
export function shortVisitDate(d: Date): string {
  const ist = new Date(d.getTime() + IST_MS);
  return `${DAYS[ist.getUTCDay()]}, ${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}`;
}

/** "FORENOON_2026-12-10" -> "Forenoon"; null when the ticket has no named slot. */
export function slotName(t: MonumentTicket): string | null {
  const id = t.selection?.fulfillmentId || '';
  const word = id.split('_')[0];
  if (!word || /^\d/.test(word) || word.length > 14) return null;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** "2 adults · Indian" from the selected ticket lines and their names. */
export function visitorsLine(t: MonumentTicket): string | null {
  const names: Record<string, string> = {};
  (t.order?.items || []).forEach((it: any) => { if (it?.id) names[it.id] = String(it.descriptor?.name || ''); });
  const parts: string[] = [];
  let total = 0;
  (t.selection?.items || []).forEach((s) => {
    const n = Number(s.quantity?.selected?.count || 0);
    if (!n) return;
    total += n;
    const label = (names[s.id || ''] || '').toLowerCase();
    const kind = /child/.test(label) ? 'child' : /adult/.test(label) ? 'adult' : null;
    if (kind) parts.push(`${n} ${kind === 'child' ? (n === 1 ? 'child' : 'children') : n === 1 ? 'adult' : 'adults'}`);
  });
  if (!parts.length && total) parts.push(`${total} ${total === 1 ? 'visitor' : 'visitors'}`);
  const nat = String(t.searchIntent?.nationality || '').toUpperCase();
  const natLabel = nat === 'INDIAN' ? 'Indian' : nat === 'FOREIGN' ? 'Foreign' : null;
  const line = [parts.join(', '), natLabel].filter(Boolean).join(' · ');
  return line || null;
}

/** Short booking reference, as the web shows it. */
export const bookingRef = (t: MonumentTicket) => (t.ondcOrderId || t.transactionId || '').slice(-8).replace(/^[^A-Za-z0-9]+/, '').toUpperCase();

export type PassKind = 'image' | 'url' | 'code' | 'pdf' | null;

function classify(token: string, type?: string): PassKind {
  if (type === 'PDF' || token.startsWith('JVBER') || token.startsWith('data:application/pdf')) return 'pdf';
  if (token.startsWith('data:image') || token.startsWith('iVBOR')) return 'image';
  if (/^https?:\/\//.test(token)) return 'url';
  // Very long strings are not QR codes (the web never draws them either).
  return token.length <= 2000 ? 'code' : null;
}

export type TicketPass = { token: string; kind: Exclude<PassKind, null>; used: boolean };

/**
 * Every entry pass on the booking. Some sellers send one QR per visitor,
 * others one QR for the whole group — so 2 adults may have 2 passes or 1.
 */
export function passesOf(t: MonumentTicket): TicketPass[] {
  // ASI's PDF e-ticket: show the QRs the server read out of it, not the PDF
  const fromPdf = (t.ticketData?.pdfQrs || []).filter((q) => q?.token);
  if (fromPdf.length) return fromPdf.map((q) => ({ token: String(q.token), kind: 'image' as const, used: false }));
  const raw = t.ticketData?.passes?.filter((p) => p?.token) || [];
  const list = raw.length ? raw : t.qrCode ? [{ token: t.qrCode, type: undefined, status: undefined }] : [];
  return list
    .map((p) => {
      const token = String(p.token);
      const kind = classify(token, p.type);
      return kind ? { token, kind, used: p.status === 'CLAIMED' } : null;
    })
    .filter(Boolean) as TicketPass[];
}

/** The first entry pass and what it holds: a QR picture, a code to draw as a QR, or a PDF e-ticket. */
export function passOf(t: MonumentTicket): { token: string | null; kind: PassKind } {
  const p = passesOf(t)[0];
  return p ? { token: p.token, kind: p.kind } : { token: null, kind: null };
}

/** Total visitors on the booking (adults + children). */
export function visitorCount(t: MonumentTicket): number {
  return (t.selection?.items || []).reduce((n, s) => n + Number(s.quantity?.selected?.count || 0), 0);
}

/**
 * The visit to show at the top of the monuments page: the soonest issued
 * ticket whose visit day (India time) is today or later.
 */
export function nextVisit(tickets: MonumentTicket[]): MonumentTicket | null {
  const todayIst = Math.floor((Date.now() + IST_MS) / 86400000);
  const upcoming = tickets
    .filter((t) => ['issued', 'partially_cancelled'].includes(String(t.ticketStatus || '')))
    .map((t) => ({ t, d: visitDateOf(t) }))
    .filter((x): x is { t: MonumentTicket; d: Date } => !!x.d && Math.floor((x.d.getTime() + IST_MS) / 86400000) >= todayIst)
    .sort((a, b) => a.d.getTime() - b.d.getTime());
  return upcoming[0]?.t || null;
}

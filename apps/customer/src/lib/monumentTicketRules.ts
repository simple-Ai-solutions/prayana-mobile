// Monument ticket rules shared by the ticket page and its cancel/complaint
// sheets. Ports of the web's components/monuments/cancelReasons.js,
// ticketSlot.js and the complaint types in ComplaintPanel.jsx; the server
// keeps the same lists (ondc/schemas/trv14.js, ondc/igm/issue.js).
//
// Dates are formatted by hand in IST: Intl time zones are unreliable on Hermes.

// ONDC TRV14 cancellation reasons. 001–007: the customer's, asked on the
// cancel screen. 008–011: the seller's, shown when it cancels.
export const CUSTOMER_CANCEL_REASONS = [
  { code: '001', label: 'Change in travel plans / change of mind' },
  { code: '002', label: 'Personal emergency' },
  { code: '003', label: 'Wrong date or time booked' },
  { code: '004', label: 'Duplicate booking (bought more tickets by mistake)' },
  { code: '005', label: 'Booked the wrong experience' },
  { code: '006', label: "Didn't receive the booking confirmation" },
  { code: '007', label: "Can't download or open the ticket" },
];

export const SELLER_CANCEL_REASONS: Record<string, string> = {
  '008': 'The venue is closed (maintenance, government orders, strikes or natural disasters)',
  '009': 'Overbooking or a duplicate slot allocation',
  '010': 'Invalid ID or documents provided',
  '011': "The ticket type doesn't match the visitor's eligibility (e.g. student, senior)",
};

// Keys match COMPLAINT_TYPES on the server (ondc/igm/issue.js)
export const COMPLAINT_TYPES = [
  { key: 'QR_PROBLEM', label: "The QR code didn't work at the gate" },
  { key: 'ENTRY_PROBLEM', label: 'I was refused entry with a valid ticket' },
  { key: 'TICKET_PROBLEM', label: 'Wrong details on the ticket (name, date, slot)' },
  { key: 'TICKET_NOT_RECEIVED', label: "I didn't receive my ticket" },
  { key: 'DATE_MISMATCH', label: 'The ticket is for a different date or slot' },
  { key: 'OVERCHARGED', label: 'I was charged more than shown' },
  { key: 'PAYMENT_PROBLEM', label: 'My refund is wrong or missing' },
  { key: 'CANCELLATION_NOT_HONOURED', label: "The cancellation policy wasn't followed" },
];

export const ISSUE_STATUS: Record<string, string> = {
  OPEN: 'Sent to the seller',
  PROCESSING: 'The seller is working on it',
  RESOLVED: "The seller says it's resolved",
  CLOSED: 'Closed',
};

const durationWords = (d?: string) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(String(d || ''));
  if (!m) return null;
  const [, days, h, min] = m.map((v) => Number(v) || 0);
  const parts = [days && `${days} day${days > 1 ? 's' : ''}`, h && `${h} h`, min && `${min} min`].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
};

/** "Cancellation fee 10% · cancel at least 1 h 30 min before your visit", or null. */
export function cancellationTermsText(order: any): string | null {
  const term = (order?.cancellation_terms || []).find(
    (t: any) => t?.cancellation_eligible !== false && (t.cancellation_fee || t.cancel_by),
  );
  if (!term) return null;
  const fee = term.cancellation_fee?.percentage
    ? `Cancellation fee ${Number(term.cancellation_fee.percentage)}%`
    : term.cancellation_fee?.amount?.value
      ? `Cancellation fee ₹${Number(term.cancellation_fee.amount.value).toLocaleString('en-IN')}`
      : null;
  const by = durationWords(term.cancel_by?.duration);
  return [fee, by && `cancel at least ${by} before your visit`].filter(Boolean).join(' · ') || null;
}

/** The seller lists terms and none allows cancelling (same rule as the server). */
export const notCancellable = (order: any) =>
  Array.isArray(order?.cancellation_terms) &&
  order.cancellation_terms.length > 0 &&
  !order.cancellation_terms.some((t: any) => t?.cancellation_eligible !== false);

/** "PT2H" / "P1D" → milliseconds (0 when unreadable). */
export const isoDurationMs = (d?: string) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(d || ''));
  if (!m) return 0;
  const [, days = 0, h = 0, min = 0, sec = 0] = m.map((v) => Number(v) || 0);
  return (((days * 24 + h) * 60 + min) * 60 + sec) * 1000;
};

// --- IST dates ---
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ist = (v: string | number) => {
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : new Date(d.getTime() + 330 * 60 * 1000);
};
/** "2026-12-10": the IST calendar day, for comparing days. */
export const istDayKey = (v: string | number) => {
  const d = ist(v);
  return d ? d.toISOString().slice(0, 10) : '';
};
/** "10 Dec 2026" */
export const istDay = (v: string | number) => {
  const d = ist(v);
  return d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '';
};
/** "6:00 am" */
export const istTime = (v: string | number) => {
  const d = ist(v);
  if (!d) return '';
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

/** The seller's time slot { start, end } from the order, or null. */
export function slotOf(order: any): { start: string; end: string } | null {
  for (const f of order?.fulfillments || []) {
    for (const s of f.stops || []) {
      const r = s?.time?.range;
      if (r?.start && r?.end && !Number.isNaN(Date.parse(r.start)) && !Number.isNaN(Date.parse(r.end))) {
        return { start: r.start, end: r.end };
      }
    }
  }
  return null;
}

/** "10 Dec 2026, 6:00 am – 12:00 pm" (the end's date too when the slot spans days). */
export function formatSlot({ start, end }: { start: string; end: string }) {
  return istDay(start) === istDay(end)
    ? `${istDay(start)}, ${istTime(start)} – ${istTime(end)}`
    : `${istDay(start)}, ${istTime(start)} – ${istDay(end)}, ${istTime(end)}`;
}

/** "10 Dec 2026, 12:00 pm": when a pass stops working. */
export const formatValidTo = (v: string) => `${istDay(v)}, ${istTime(v)}`;

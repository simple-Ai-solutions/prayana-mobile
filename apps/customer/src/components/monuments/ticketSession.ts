// The monument ticket picked on /monuments/search, handed to the checkout
// (/monuments/book). The ONDC group (provider, passes, slots) is too big for
// route params, so it lives here for the app session; the checkout gets only
// the transaction id in its params and checks it matches.
import type { MonumentGroup, Nationality } from '../../lib/ondcCatalog';

export type TicketChoice = {
  items: Array<{ id: string; quantity: number; addOns?: Array<{ id: string; quantity: number }> }>;
  /** "YYYY-MM-DD" */
  visitDate: string;
  fulfillmentId?: string;
};

export type TicketSession = {
  transactionId: string;
  group: MonumentGroup;
  /** The monument's name as shown (saved on the booking for My Tickets). */
  monumentName: string;
  /** Place line for the header ("Delhi"). */
  place?: string | null;
  /** Hero photo URL, when we have one. */
  photo?: string | null;
  nationality: Nationality;
  choice: TicketChoice;
  /** The catalogue estimate shown on the picker (seller's prices × counts). */
  estimate: number;
};

let current: TicketSession | null = null;

export function setTicketSession(s: TicketSession) {
  current = s;
}

export function getTicketSession(transactionId?: string): TicketSession | null {
  if (!current) return null;
  if (transactionId && current.transactionId !== transactionId) return null;
  return current;
}

export function clearTicketSession() {
  current = null;
}

// A seller prices a search's tickets only once: asking again on the same
// transaction is refused ("Not Valid api request call"). The checkout marks a
// transaction when it asks; the ticket screen searches afresh before reusing it.
const used = new Set<string>();
export const markTransactionUsed = (id: string) => { used.add(id); };
export const isTransactionUsed = (id?: string | null) => !!id && used.has(id);

// What a stop can be booked as, for the trip planner (Day Planner cards and
// Review's "Book this trip"). The same matching as the 1-min plan: a monument
// we sell entry for (booked in the app, on that day), else a partner ticket
// (Headout, Viator; paid on their site). Prices are the ones those already
// show: our "from" price, or the partner's listed price. Nothing is changed.
import { useEffect, useMemo, useState } from 'react';
import { monumentForStop, monumentBooking, monumentFrom } from './monumentMatch';
import { fetchDayTickets, type Ticket } from './api';
import { fromPrice, type Monument } from '../popularMonuments';

export type StopBooking =
  | { kind: 'monument'; name: string; monument: Monument; label: string; price: string | null; amount: number | null }
  | { kind: 'ticket'; name: string; ticket: Ticket; label: string; price: string | null; amount: number | null };

export interface BookableStop {
  name: string;
  coordinates?: { lat: number; lng: number } | null;
}

const SYMBOL: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$', THB: '฿' };

export function ticketLabel(t: Ticket): string | null {
  const n = Math.round(Number(t.price) || 0);
  if (n <= 0) return null;
  const sym = SYMBOL[t.currency] ?? `${t.currency} `;
  return `${sym}${n.toLocaleString(t.currency === 'INR' ? 'en-IN' : 'en-US')}`;
}

/** Monuments we sell, by stop name: known at once, no network. */
export function monumentsFor(stops: BookableStop[], place: string): Record<string, StopBooking> {
  const out: Record<string, StopBooking> = {};
  for (const s of stops) {
    if (!s?.name || out[s.name]) continue;
    const at = s.coordinates && typeof s.coordinates.lat === 'number' ? s.coordinates : null;
    const m = monumentForStop(s.name, at, place);
    if (m) {
      const p = fromPrice(m, 'INDIAN');
      const price = monumentFrom(m);
      out[s.name] = { kind: 'monument', name: s.name, monument: m, label: price ? `Book entry · ${price}` : 'Book entry', price, amount: p || null };
    }
  }
  return out;
}

/** Each stop's booking (monument first, else a partner ticket), by stop name. */
export function useStopBookings(stops: BookableStop[], place: string): Record<string, StopBooking> {
  const names = useMemo(() => [...new Set(stops.map((s) => s?.name).filter(Boolean))] as string[], [stops]);
  const nameKey = names.join('|');
  const ours = useMemo(() => monumentsFor(stops, place), [nameKey, place]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tickets, setTickets] = useState<Record<string, Ticket[]>>({});

  useEffect(() => {
    let alive = true;
    const ask = names.filter((n) => !ours[n]);
    if (!place || !ask.length) {
      setTickets({});
      return;
    }
    fetchDayTickets(place, ask).then((t) => alive && setTickets(t || {}));
    return () => {
      alive = false;
    };
  }, [nameKey, place]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const out: Record<string, StopBooking> = { ...ours };
    for (const n of names) {
      if (out[n]) continue;
      const t = tickets[n]?.[0];
      if (t?.url) {
        const label = ticketLabel(t);
        out[n] = { kind: 'ticket', name: n, ticket: t, label: label ? `Tickets · ${label}` : 'Tickets', price: label, amount: t.currency === 'INR' ? Math.round(Number(t.price) || 0) || null : null };
      }
    }
    return out;
  }, [ours, tickets, nameKey]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A trip day's date as the phone's local YYYY-MM-DD. The store keeps days
 *  as UTC timestamps, so a plain slice would give the day before in India. */
export function localDay(date?: string | Date | null): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Where a monument booking goes, on the stop's day when known. */
export function monumentHref(b: Extract<StopBooking, { kind: 'monument' }>, date?: string | Date | null) {
  return monumentBooking(b.monument, localDay(date));
}

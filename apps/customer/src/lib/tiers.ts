// Membership levels, copied from the server's rules
// (server/services/loyaltyService.js TIERS). A level is reached by completed
// bookings OR lifetime spend, whichever gets there first. Keep in step with
// the server if it changes.
export type Tier = {
  name: string;
  minBookings: number;
  minSpend: number;
  discountPct: number;
  /** Travel Credits earned per ₹100 spent. */
  earnPer100: number;
  /** Isha (planner) credits added per booking. */
  plannerPerBooking: number;
};

export const TIERS: Tier[] = [
  { name: 'Bronze', minBookings: 0, minSpend: 0, discountPct: 0, earnPer100: 1, plannerPerBooking: 5 },
  { name: 'Silver', minBookings: 3, minSpend: 15000, discountPct: 2, earnPer100: 1.5, plannerPerBooking: 10 },
  { name: 'Gold', minBookings: 8, minSpend: 50000, discountPct: 5, earnPer100: 2, plannerPerBooking: 15 },
  { name: 'Platinum', minBookings: 20, minSpend: 150000, discountPct: 8, earnPer100: 3, plannerPerBooking: 25 },
  { name: 'VIP', minBookings: 50, minSpend: 500000, discountPct: 12, earnPer100: 5, plannerPerBooking: 40 },
];

export function tierOf(name?: string): Tier {
  return TIERS.find((t) => t.name.toLowerCase() === (name || 'Bronze').toLowerCase()) || TIERS[0];
}

/** How far the next level is, or null at the top. */
export function tierProgress(name: string | undefined, done = 0, spend = 0) {
  const i = TIERS.indexOf(tierOf(name));
  const next = TIERS[i + 1];
  if (!next) return null;
  const cur = TIERS[i];
  const byBookings = (done - cur.minBookings) / Math.max(1, next.minBookings - cur.minBookings);
  const bySpend = (spend - cur.minSpend) / Math.max(1, next.minSpend - cur.minSpend);
  return {
    next,
    bookingsLeft: Math.max(0, next.minBookings - done),
    spendLeft: Math.max(0, next.minSpend - spend),
    pct: Math.min(1, Math.max(0, byBookings, bySpend)),
  };
}

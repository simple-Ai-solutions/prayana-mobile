// What an activity booking cost, and what it was for.
//
// The server keeps the money in pricing.totalAmount (server/models/Booking.js).
// The screens read pricing.total, which it has never sent, so every activity
// booking showed ₹0.

type Priced = {
  pricing?: { total?: number; totalAmount?: number; subtotal?: number } | null;
  totalAmount?: number | null;
} | null | undefined;

/** Rupees the customer pays or paid; 0 when the booking carries no price. */
export function bookingTotal(b: Priced): number {
  for (const v of [b?.pricing?.total, b?.pricing?.totalAmount, b?.totalAmount]) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

/** The activity's name, also after the listing itself has been taken down. */
export function bookingTitle(
  b: { activity?: { title?: string } | null; activitySnapshot?: { title?: string } | null } | null | undefined,
): string {
  return b?.activity?.title || b?.activitySnapshot?.title || 'Activity';
}

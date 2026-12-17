// Paying for a vehicle booking: make the order, open Razorpay, and have the
// server check the payment. One place, used when booking and again from the
// booking's own page.
//
// The vehicle is held for 15 minutes unpaid. Razorpay also tells the server
// about a payment itself, so a check lost to a dropped connection isn't lost
// money: that comes back as 'unsure' and the booking page shows what the server
// settled on, instead of asking for the money again.
import { useCallback, useRef, useState } from 'react';
import { openCheckout, transportAPI } from '@prayana/shared-services';
import { ENV } from '../config/env';

export type RidePayment =
  | { status: 'paid' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string }
  /** The 15 minutes ran out before the payment started. */
  | { status: 'expired'; message: string }
  | { status: 'unsure'; message: string };

type Args = {
  bookingId: string;
  description: string;
  contact: { name?: string | null; phone?: string | null; email?: string | null };
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useRidePayment() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const pay = useCallback(async ({ bookingId, description, contact }: Args): Promise<RidePayment> => {
    if (lock.current) return { status: 'cancelled' };
    lock.current = true;
    setBusy(true);
    try {
      let order: any;
      try {
        order = ((await transportAPI.createPaymentOrder(bookingId)) as any)?.data;
      } catch (e: any) {
        if (e?.code === 'BOOKING_EXPIRED' || e?.code === 'BOOKING_NOT_PAYABLE') {
          return { status: 'expired', message: e.message };
        }
        if (/already paid/i.test(e?.message || '')) return { status: 'paid' };
        return { status: 'failed', message: e?.message || "Couldn't start the payment. Please try again." };
      }
      // Never open the payment sheet with an amount the app worked out itself
      if (!order?.orderId || !(Number(order.amount) > 0)) {
        return { status: 'failed', message: "Couldn't start the payment. Please try again." };
      }

      const r = await openCheckout({
        keyId: order.keyId || ENV.razorpayKeyId,
        orderId: order.orderId,
        amountInPaise: order.amount,
        currency: order.currency || 'INR',
        description,
        prefill: { name: contact.name || undefined, email: contact.email || undefined, contact: contact.phone || undefined },
        notes: { bookingId },
      });
      if (r.status === 'cancelled') return { status: 'cancelled' };
      if (r.status === 'failed') return { status: 'failed', message: r.reason };

      // The money has left: try hard to hear the server confirm it
      for (let i = 0; i < 3; i += 1) {
        try {
          const res: any = await transportAPI.verifyPayment(bookingId, {
            razorpayPaymentId: r.paymentId,
            razorpaySignature: r.signature,
          });
          if (res?.success) return { status: 'paid' };
        } catch (e: any) {
          // The server answered: expired meanwhile, and the money is on its way back
          if (e?.code === 'BOOKING_EXPIRED') return { status: 'unsure', message: e.message };
        }
        await wait(1500);
      }
      return { status: 'unsure', message: 'We are checking your payment. Please don\'t pay again.' };
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  return { pay, busy };
}

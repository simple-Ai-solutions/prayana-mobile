// Paying for a hotel booking, the website's steps (useHotelPayment.js):
//   1. ensureBooking() makes the booking, or hands back the one already made;
//   2. the server makes the order;
//   3. Razorpay opens, and closes itself before the hotel's rate lapses;
//   4. verify, then onPaid(booking).
// In test mode the server answers step 2 with { simulated: true }: no Razorpay,
// a yes/no instead.
//
// Razorpay also tells the server about a payment itself, so a verify lost to a
// dropped connection isn't lost money: onUnsure sends the customer to the
// booking page, which shows what the server settled on.
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import Toast from 'react-native-toast-message';
import { hotelBookingAPI, openCheckout } from '@prayana/shared-services';
import { errorCode, errorText, inr } from './hotels';

type Booking = { id: string; reference?: string };
type Args = {
  ensureBooking: () => Promise<Booking | null>;
  contact: { name?: string; phone?: string; email?: string };
  total?: number;
  onPaid: (booking: any) => void;
  /** Paid, maybe: we couldn't hear back. Or paid already, or no longer waiting for payment. */
  onUnsure: (bookingId: string) => void;
  /** The held price ran out before the order was made. */
  onExpired?: () => void;
};

const askSimulated = (total?: number) =>
  new Promise<boolean>((resolve) => {
    Alert.alert('Test payment', `Hotels are in test mode, so no money moves.${total ? ` Pay ${inr(total)} as a test?` : ''}`, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Pay (test)', onPress: () => resolve(true) },
    ], { cancelable: false });
  });

export function useHotelPayment() {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'open' | 'verifying'>('idle');
  const lock = useRef(false);

  const startPayment = useCallback(async ({ ensureBooking, contact, total, onPaid, onUnsure, onExpired }: Args) => {
    if (lock.current) return;
    lock.current = true;
    setPhase('starting');
    try {
      const booking = await ensureBooking();
      if (!booking?.id) return;

      let order: any;
      try {
        order = ((await hotelBookingAPI.createPaymentOrder(booking.id)) as any)?.data;
      } catch (e) {
        const code = errorCode(e);
        if (code === 'ALREADY_PAID' || code === 'NOT_PENDING') onUnsure(booking.id);
        else if (code === 'FARES_EXPIRED' && onExpired) onExpired();
        else Toast.show({ type: 'error', text1: "Couldn't start the payment", text2: errorText(e, 'Please try again.') });
        return;
      }

      let proof: any = null;
      setPhase('open');
      if (order?.simulated) {
        if (!(await askSimulated(total))) return;
        proof = { simulated: true };
      } else {
        const r = await openCheckout({
          keyId: order?.keyId,
          orderId: order?.orderId,
          amountInPaise: order?.amount,
          currency: order?.currency || 'INR',
          description: `Hotel ${order?.reference || booking.reference || ''}`.trim(),
          prefill: { name: contact.name, email: contact.email, contact: contact.phone },
          timeoutSec: order?.timeoutSec,
        });
        if (r.status === 'cancelled') return;
        if (r.status === 'failed') {
          Toast.show({ type: 'error', text1: "Payment didn't go through", text2: r.reason });
          return;
        }
        proof = { razorpayOrderId: r.orderId, razorpayPaymentId: r.paymentId, razorpaySignature: r.signature };
      }

      setPhase('verifying');
      try {
        const res: any = await hotelBookingAPI.verifyPayment(booking.id, proof);
        onPaid(res?.data || null);
      } catch {
        Toast.show({ type: 'info', text1: 'Checking your payment…', text2: 'Your booking page shows where it stands.' });
        onUnsure(booking.id);
      }
    } finally {
      lock.current = false;
      setPhase('idle');
    }
  }, []);

  return { startPayment, phase, busy: phase !== 'idle' };
}

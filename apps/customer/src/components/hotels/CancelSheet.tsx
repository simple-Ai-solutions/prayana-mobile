// "Cancel this booking?" with the money spelled out first. The server works it
// out from the hotel's own policy: what was paid, what cancelling costs now,
// what comes back. Once the hotel processes it the charge can only turn out
// lower, so the refund shown is the least the guest gets.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Toast from 'react-native-toast-message';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import { errorCode, errorText, fmtWhen, inr } from '../../lib/hotels';
import { Skeleton } from '../ui/Skeleton';
import { Chip, PrimaryButton, Sheet, TextLink, useHotelColors } from './HotelBits';

const REASONS = ['Change of plans', 'Found another hotel', 'Booked by mistake', 'Other'];
// The booking moved on meanwhile: close, and let the page show where it stands.
const MOVED_ON = new Set(['ALREADY_CANCELLING', 'ALREADY_CANCELLED', 'NOT_CANCELLABLE', 'NO_SUPPLIER_ID', 'STAY_STARTED', 'CANCEL_REFUSED', 'CANCEL_REJECTED', 'NOT_FOUND']);

export function CancelSheet({ visible, booking, onClose, onDone }: { visible: boolean; booking: any; onClose: () => void; onDone: (b: any | null) => void }) {
  const c = useHotelColors();
  const [quote, setQuote] = useState<any>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fresh each time it opens: the charge changes with the clock.
  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    setQuote(null); setLoadError(null); setError(null);
    hotelBookingAPI
      .cancelQuote(booking.id)
      .then((r: any) => { if (alive) setQuote(r?.data || null); })
      .catch((e: any) => { if (alive) setLoadError(errorText(e, "Couldn't work out the refund right now.")); });
    return () => { alive = false; };
  }, [visible, booking.id, again]);

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const b = ((await hotelBookingAPI.cancel(booking.id, { reason })) as any)?.data || null;
      Toast.show({ type: 'success', text1: b?.status === 'cancelled' ? 'Booking cancelled' : 'Cancellation requested', text2: b?.status === 'cancelled' ? undefined : "We'll email you when the hotel confirms it." });
      onDone(b);
    } catch (e) {
      if (MOVED_ON.has(errorCode(e))) {
        Toast.show({ type: 'error', text1: "Can't be cancelled here", text2: errorText(e) });
        onDone(null);
      } else {
        setError(errorCode(e) === 'TOO_MANY' ? 'Please wait a moment and try again.' : errorText(e, "Couldn't cancel the booking. Please try again."));
      }
    } finally {
      setSending(false);
    }
  };

  const q = quote || {};
  const refund = Number(q.refund) || 0;
  const Row = ({ label, sub, value, strong, good }: { label: string; sub?: string; value: string; strong?: boolean; good?: boolean }) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14.5, fontFamily: strong ? fonts.bold : fonts.medium, color: strong ? c.text : c.textSecondary }}>{label}</Text>
        {sub ? <Text style={{ fontSize: 12.5, color: good ? c.good : c.muted, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      <Text style={{ fontSize: strong ? 19 : 14.5, fontFamily: strong ? fonts.extrabold : fonts.semibold, color: good ? c.good : c.text }}>{value}</Text>
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      locked={sending}
      title="Cancel this booking?"
      footer={quote?.allowed ? (
        <View style={{ gap: 10 }}>
          {error ? <Text style={{ fontSize: 13.5, color: c.bad }} accessibilityLiveRegion="assertive">{error}</Text> : null}
          <PrimaryButton title="Cancel booking" onPress={send} loading={sending} danger />
        </View>
      ) : undefined}
    >
      <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text, marginBottom: 14 }}>{booking.hotel?.name}</Text>
      {loadError ? (
        <View style={{ gap: 12 }}><Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary }}>{loadError}</Text><TextLink title="Try again" icon="refresh" onPress={() => setAgain((n) => n + 1)} /></View>
      ) : !quote ? (
        <View style={{ gap: 10 }} accessibilityLabel="Working out your refund"><Skeleton /><Skeleton width="80%" /><Skeleton height={40} radius={12} /></View>
      ) : !q.allowed ? (
        <View style={{ gap: 12 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary }}>{q.reason || "This booking can't be cancelled online."}</Text>
          <TextLink title="Contact support" icon="help-buoy-outline" onPress={() => { onClose(); router.push('/support' as any); }} />
        </View>
      ) : (
        <View style={{ gap: 20 }}>
          {q.unpaid ? (
            <Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary }}>You haven&apos;t paid for this booking yet, so cancelling costs nothing and there&apos;s nothing to refund.</Text>
          ) : (
            <View style={[s.sum, { backgroundColor: c.dark ? c.surface : c.soft }]}>
              <Row label="You paid" value={inr(q.paid)} />
              <Row label="Cancellation charge" sub={q.free ? (q.freeCancelUntil ? `Free until ${fmtWhen(q.freeCancelUntil)}` : undefined) : q.refundable === false ? 'Non-refundable rate' : undefined} value={q.free ? 'Free' : `− ${inr(q.charge)}`} good={!!q.free} />
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
              <Row label="You get back" value={inr(refund)} strong good={refund > 0} />
              <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.muted }}>{refund > 0 ? 'To the way you paid. Most cards and UPI accounts get it in 5–7 working days.' : "The hotel's policy gives no refund now."}</Text>
            </View>
          )}
          <View>
            <Text style={{ fontSize: 13.5, fontFamily: fonts.semibold, color: c.textSecondary, marginBottom: 9 }}>Why are you cancelling? (optional)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{REASONS.map((r) => <Chip key={r} label={r} on={reason === r} onPress={() => setReason(reason === r ? '' : r)} />)}</View>
          </View>
        </View>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({ sum: { borderRadius: 16, padding: 15, gap: 11 } });

// Ask for a partner hotel's room. Nothing is paid here: the request goes to our
// desk, who check the room with the hotel and send a payment link. No sign-in
// needed; a signed-in customer's details are filled in.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import { useAuth } from '@prayana/shared-hooks';
import { errorText, fmtDay, guestsLabel, inr, nightsBetween, nightsLabel, roomsParam, type OwnOption, type Party } from '../../lib/hotels';
import { EMAIL } from '../../lib/hotelGuests';
import { isGuest } from '../../lib/guestSession';
import { isPlaceholderName } from '../../lib/userName';
import { cleanPhone } from '../../lib/phoneInput';
import { track } from '../../lib/analytics';
import { Field } from './Field';
import { PrimaryButton, Sheet, useHotelColors } from './HotelBits';

export type Choice = OwnOption & { roomName: string; total: number };
export type RequestResult = { reference: string; total: number; existing?: boolean; phone: string };

export function RequestSheet({ visible, hotel, choice, stay, rooms, onClose, onDone }: {
  visible: boolean;
  hotel: { id: string; name: string };
  choice: Choice | null;
  stay: { checkIn: string; checkOut: string };
  rooms: Party[];
  onClose: () => void;
  onDone: (r: RequestResult) => void;
}) {
  const c = useHotelColors();
  const { user } = useAuth();
  const [form, setForm] = useState({ name: '', phone: '', email: '', message: '' });
  const [errs, setErrs] = useState<{ name?: string; phone?: string; email?: string }>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The account's details, only where nothing has been typed yet.
  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (isGuest(user)) return;
    const u = user as any;
    setForm((f) => ({
      ...f,
      name: f.name || (isPlaceholderName(u?.displayName || u?.name) ? '' : u?.displayName || u?.name || ''),
      phone: f.phone || u?.phoneNumber || u?.phone || '',
      email: f.email || u?.email || '',
    }));
  }, [visible, user]);

  if (!choice) return null;
  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrs((e) => ({ ...e, [k]: undefined }));
  };

  const send = async () => {
    const digits = form.phone.replace(/\D/g, '');
    const e: typeof errs = {};
    if (form.name.trim().length < 2) e.name = 'Enter your name';
    if (digits.length < 10 || digits.length > 15) e.phone = 'Enter a phone number we can reach you on';
    if (form.email.trim() && !EMAIL.test(form.email.trim())) e.email = "That email address doesn't look right";
    setErrs(e);
    if (Object.keys(e).length) return;
    setSending(true);
    setError(null);
    try {
      const r: any = await hotelBookingAPI.requestOwnHotel(hotel.id, {
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        rooms: roomsParam(rooms),
        roomName: choice.roomName,
        mealPlan: choice.mealPlan,
        name: form.name.trim(),
        phone: form.phone,
        email: form.email.trim(),
        message: form.message.trim(),
      });
      const d = r?.data || r;
      track('hotel_request_sent', { hotelId: hotel.id, reference: d?.reference, total: d?.total });
      onDone({ reference: d.reference, total: d.total ?? choice.total, existing: d.existing, phone: form.phone });
    } catch (err) {
      setError(errorText(err, "We couldn't send your request. Please try again."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      locked={sending}
      title="Request to book"
      footer={
        <View>
          {error ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.bad, marginBottom: 10 }} accessibilityLiveRegion="assertive">{error}</Text> : null}
          <PrimaryButton title="Send request" onPress={send} loading={sending} />
          <Text style={{ fontSize: 12.5, color: c.muted, textAlign: 'center', marginTop: 8 }}>Nothing to pay now.</Text>
        </View>
      }
    >
      <View style={{ backgroundColor: c.dark ? c.surface : c.soft, borderRadius: 14, padding: 14, marginBottom: 18 }}>
        <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text }}>{hotel.name}</Text>
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textSecondary, marginTop: 3 }}>
          {choice.roomName} · {choice.label}{'\n'}
          {fmtDay(stay.checkIn)} – {fmtDay(stay.checkOut)} · {nightsLabel(nightsBetween(stay.checkIn, stay.checkOut))}{'\n'}
          {guestsLabel(rooms)}
        </Text>
        <Text style={{ fontSize: 18, fontFamily: fonts.extrabold, color: c.text, marginTop: 8 }}>{inr(choice.total)} <Text style={{ fontSize: 12.5, fontFamily: fonts.medium, color: c.muted }}>incl. taxes</Text></Text>
      </View>
      <View style={{ gap: 14 }}>
        <Field label="Your name" value={form.name} onChangeText={set('name')} error={errs.name} autoComplete="name" textContentType="name" editable={!sending} />
        <Field
          label="Phone (WhatsApp if you have it)"
          value={form.phone}
          onChangeText={(v) => set('phone')(cleanPhone(v, { allowPlus: true }))}
          error={errs.phone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          placeholder="98765 43210"
          editable={!sending}
        />
        <Field label="Email (optional)" value={form.email} onChangeText={set('email')} error={errs.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" editable={!sending} />
        <Field label="Anything we should know? (optional)" value={form.message} onChangeText={set('message')} multiline maxLength={1000} placeholder="Late arrival, a ground-floor room…" editable={!sending} />
      </View>
    </Sheet>
  );
}

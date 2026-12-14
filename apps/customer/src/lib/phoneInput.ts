// Phone fields accept digits only. keyboardType="phone-pad" shows a number pad
// but doesn't stop letters arriving by paste, autofill or a hardware keyboard,
// so every phone input filters its text through this.
//
// `allowPlus` keeps a single leading "+" for fields that take a full
// international number ("+91 98765 43210"); fields with a separate country
// picker pass digits only.

const MAX_DIGITS = 15; // E.164 limit

export function cleanPhone(text: string, { allowPlus = false } = {}): string {
  const plus = allowPlus && text.trimStart().startsWith('+') ? '+' : '';
  return plus + text.replace(/\D/g, '').slice(0, MAX_DIGITS);
}

/** onChangeText handler: `onChangeText={phoneChange(setPhone)}`. */
export const phoneChange =
  (set: (v: string) => void, opts?: { allowPlus?: boolean }) =>
  (text: string) => set(cleanPhone(text, opts));

// Indian numbers without a country code. The field shows a fixed "+91" in
// front, so people type just the 10-digit mobile number. A saved "+91…" or
// "0…" number is trimmed to those 10 digits; a number typed or pasted with
// another "+code" is kept whole, for the odd foreign number.

/** What the +91 field holds: 10 digits, or a full "+<code>…" foreign number. */
export function indianPhoneInput(text: string): string {
  const t = (text || '').trimStart();
  const digits = t.replace(/\D/g, '');
  if (t.startsWith('+') && !digits.startsWith('91')) return cleanPhone(t, { allowPlus: true });
  let d = digits;
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  else if (d.length > 10 && d.startsWith('0')) d = d.replace(/^0+/, '');
  return d.slice(0, 10);
}

/** The number to save: "+91" in front of a 10-digit one. */
export const fullIndianPhone = (v: string): string => (v.startsWith('+') ? v : v ? `+91${v}` : '');

/** True when the field holds a whole number (10 digits, or a foreign one). */
export const indianPhoneOk = (v: string): boolean =>
  v.startsWith('+') ? v.replace(/\D/g, '').length >= 10 : /^[6-9]\d{9}$/.test(v);

// The seller's visitor-details forms (ONDC xinput), drawn from the fields the
// server parsed out of the seller's own form (GET /ondc/forms/:txn), after the
// web's SellerForm / SellerFormList. All forms show one under the other and go
// with one Continue: the parent calls ref.collect() and posts each in turn.
//
// Indian visitors aren't asked optional passport fields; foreign visitors must
// give a passport number when the form has a place for it. Country and its
// code are one box. Fields we can fill correctly from the account or from
// what this customer answered last time (name, email, mobile, age, India) are
// tucked into one line with an Edit link. With several forms (one per ticket)
// each is a row that opens on tap, the first open, as on the web.
import React, { forwardRef, useImperativeHandle, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, StyleSheet, TextInput, Pressable } from 'react-native';
import { useTheme, fonts } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';
import DateField from '../common/DateField';
import type { Nationality } from '../../lib/ondcCatalog';
import { cleanPhone, indianPhoneInput } from '../../lib/phoneInput';

export type SellerField = {
  name: string;
  label?: string;
  type: 'text' | 'email' | 'tel' | 'number' | 'date' | 'select' | 'textarea' | 'hidden';
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
};
export type SellerForm = { key: string; title: string; itemId?: string; scope?: string; fields: SellerField[] };
export type Contact = { name?: string; email?: string; phone?: string };
export type CollectResult =
  | { ok: true; entries: Array<{ form: SellerForm; answers: Record<string, string> }>; contact: Contact }
  | { ok: false; error: string };
export type SellerFormsHandle = { collect: () => CollectResult };

const isPassportField = (f: SellerField) =>
  /passport/i.test(`${f.name} ${f.label}`) ||
  (f.type === 'select' && !!f.options?.length && f.options.every((o) => /passport/i.test(`${o.value} ${o.label}`)));
const isCountryField = (f: SellerField) => f.type !== 'select' && (/^country$/i.test(f.name) || /^country$/i.test(f.label || ''));
const isCountryCodeField = (f: SellerField) => /country[\s_-]?code/i.test(f.name) || /country code/i.test(f.label || '');
const isAgeField = (f: SellerField) => f.type !== 'select' && (/^age$/i.test(f.name) || /^age\b/i.test(f.label || ''));

const CONTACT: Record<keyof Contact, (f: SellerField) => boolean> = {
  name: (f) => /^(full[\s_-]?)?name$/i.test(f.name) || /^(full )?name$/i.test(f.label || ''),
  email: (f) => /e-?mail/i.test(`${f.name} ${f.label}`),
  phone: (f) => /phone|mobile/i.test(`${f.name} ${f.label}`),
};
export const contactKind = (f: SellerField): keyof Contact | null =>
  f.type === 'select' ? null : ((Object.keys(CONTACT) as Array<keyof Contact>).find((k) => CONTACT[k](f)) || null);

const looksRight: Record<keyof Contact, (v: string) => boolean> = {
  name: (v) => v.trim().length >= 2,
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()),
  phone: (v) => v.replace(/\D/g, '').length >= 10,
};

/** "Age (Minimum 15)", "Age (below 15)" → the limits the seller states. */
function ageLimits(label = '') {
  const below = /(?:below|under)\s*(\d+)/i.exec(label)?.[1];
  const min = /min(?:imum)?\.?\s*(\d+)/i.exec(label)?.[1] ?? /(\d+)\s*(?:and|or)\s*above/i.exec(label)?.[1];
  const max = /max(?:imum)?\.?\s*(\d+)/i.exec(label)?.[1] ?? (below ? String(Number(below) - 1) : undefined);
  return { min: Number(min ?? 0), max: Number(max ?? 120) };
}

/** ASI takes 10 digits, no +91, for Indian visitors. */
function phoneFor(raw: string | undefined, nationality: Nationality) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return nationality === 'INDIAN' && digits.length > 10 ? digits.slice(-10) : digits;
}

// ISO alpha-3 for the countries most visitors come from. The server retries a
// refused code in the other common formats (alpha-2, dialling code), so the
// country name is what matters; others can type their code.
const ALPHA3: Record<string, string> = {
  india: 'IND', 'united states': 'USA', usa: 'USA', 'united kingdom': 'GBR', uk: 'GBR', canada: 'CAN', australia: 'AUS',
  germany: 'DEU', france: 'FRA', italy: 'ITA', spain: 'ESP', netherlands: 'NLD', russia: 'RUS', china: 'CHN', japan: 'JPN',
  'south korea': 'KOR', singapore: 'SGP', malaysia: 'MYS', thailand: 'THA', indonesia: 'IDN', 'united arab emirates': 'ARE',
  uae: 'ARE', 'saudi arabia': 'SAU', nepal: 'NPL', bhutan: 'BTN', bangladesh: 'BGD', 'sri lanka': 'LKA', maldives: 'MDV',
  afghanistan: 'AFG', pakistan: 'PAK', myanmar: 'MMR', 'new zealand': 'NZL', ireland: 'IRL', switzerland: 'CHE', israel: 'ISR',
  brazil: 'BRA', 'south africa': 'ZAF', sweden: 'SWE', norway: 'NOR', denmark: 'DNK', belgium: 'BEL', portugal: 'PRT', poland: 'POL',
};
const alpha3Of = (country: string) => ALPHA3[country.trim().toLowerCase()] || null;

/** Answers kept from the last booking, per form title (never ID or passport numbers). */
export type Remembered = Record<string, Record<string, string>>;
/** What may be kept for next time: not hidden fields, not ID or passport numbers. */
export const keepable = (f: SellerField) => f.type !== 'hidden' && !/passport|id[\s_-]?(no|number)|aadha?ar/i.test(`${f.name} ${f.label}`);

type Props = {
  forms: SellerForm[];
  nationality: Nationality;
  /** A box got focus: the page scrolls it above the keyboard. */
  onFieldFocus?: () => void;
  user: any;
  cardBg: string;
  remembered?: Remembered;
  /** Per form key, who it is for: "Lead visitor · covers 2 adults". */
  whoFor?: Record<string, string>;
  /** Tickets the seller asks nothing for: "1 child · free · no details needed". */
  noDetails?: string[];
};

export const SellerForms = forwardRef<SellerFormsHandle, Props>(function SellerForms({ forms, nationality, onFieldFocus, user, cardBg, remembered = {}, whoFor = {}, noDetails = [] }, ref) {
  const { themeColors, isDarkMode } = useTheme();
  const bk = bookColors(isDarkMode);

  const known: Contact = useMemo(() => ({
    name: user?.displayName || '',
    email: user?.email || '',
    phone: phoneFor(user?.phoneNumber, nationality),
  }), [user, nationality]);

  // Per form: the fields shown (passport rules applied, country code folded in)
  const prepared = useMemo(() => forms.map((form) => {
    const skip = (f: SellerField) => nationality === 'INDIAN' && !f.required && isPassportField(f);
    const countryField = form.fields.find(isCountryField) || null;
    const codeField = countryField ? form.fields.find(isCountryCodeField) || null : null;
    const fields = form.fields
      .filter((f) => f.type !== 'hidden' && !skip(f) && f !== codeField)
      .map((f) => (nationality === 'FOREIGN' && isPassportField(f) && !f.required ? { ...f, required: true } : f));
    return { form, fields, countryField, codeField, skipped: form.fields.filter(skip) };
  }), [forms, nationality]);

  const [values, setValues] = useState<Record<string, Record<string, string>>>(() => {
    const out: Record<string, Record<string, string>> = {};
    for (const { form, countryField, codeField } of prepared) {
      const v: Record<string, string> = {};
      const before = remembered[form.title] || {};
      for (const f of form.fields) {
        const was = typeof before[f.name] === 'string' ? before[f.name] : '';
        if (f.type === 'select') {
          // Last time's choice if the seller still offers it, else the first option (as on the web)
          v[f.name] = f.options?.some((o) => o.value === was) ? was : f.options?.[0]?.value ?? '';
        } else {
          // The account first, then what was typed last time (age…)
          const kind = contactKind(f);
          v[f.name] = (kind ? known[kind] || '' : '') || was;
        }
      }
      if (countryField && nationality === 'INDIAN') {
        v[countryField.name] = 'India';
      }
      out[form.key] = v;
    }
    return out;
  });

  // Fields already right are tucked away (decided once, so nothing vanishes mid-typing)
  const [tucked] = useState<Record<string, Set<string>>>(() => {
    const out: Record<string, Set<string>> = {};
    for (const { form, fields, countryField } of prepared) {
      const set = new Set<string>();
      for (const f of fields) {
        const v = values[form.key]?.[f.name] || '';
        const kind = contactKind(f);
        if (f === countryField) { if (v) set.add(f.name); continue; }
        if (kind && looksRight[kind](v)) set.add(f.name);
        else if (isAgeField(f) && v) {
          const { min, max } = ageLimits(f.label);
          if (Number(v) >= min && Number(v) <= max) set.add(f.name);
        } else if (f.type === 'select' && !f.required && f.options?.length) set.add(f.name);
      }
      out[form.key] = set;
    }
    return out;
  });
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  // Several forms: one open at a time, the first to start with
  const [openKey, setOpenKey] = useState<string | null>(() => forms[0]?.key ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setValue = (formKey: string, name: string, v: string) => {
    setValues((all) => ({ ...all, [formKey]: { ...all[formKey], [name]: v } }));
    setErrors((e) => (e[`${formKey}:${name}`] ? { ...e, [`${formKey}:${name}`]: '' } : e));
  };

  useImperativeHandle(ref, () => ({
    collect: () => {
      const entries: Array<{ form: SellerForm; answers: Record<string, string> }> = [];
      const contact: Contact = {};
      const nextErrors: Record<string, string> = {};
      let firstError: string | null = null;
      let firstBadForm: string | null = null;
      for (const { form, fields, countryField, codeField, skipped } of prepared) {
        const v = { ...values[form.key] };
        for (const f of fields) {
          const raw = String(v[f.name] ?? '').trim();
          const label = (f.label || f.name).replace(/\s*\*$/, '');
          let err = '';
          if (f.required && !raw) err = `Fill in ${label}`;
          else if (raw && f.type === 'email' && !looksRight.email(raw)) err = 'Enter a valid email';
          else if (raw && contactKind(f) === 'phone' && !looksRight.phone(raw)) err = 'Enter a 10-digit mobile number';
          else if (raw && isAgeField(f)) {
            const { min, max } = ageLimits(f.label);
            const n = Number(raw);
            if (!Number.isFinite(n) || n < min || n > max) err = `Age must be ${min}–${max}`;
          } else if (raw && f.type === 'number' && !/^\d+(\.\d+)?$/.test(raw)) err = 'Numbers only';
          if (err) {
            nextErrors[`${form.key}:${f.name}`] = err;
            if (!firstBadForm) firstBadForm = form.key;
            if (!firstError) firstError = `${form.title.replace(/^Visitor details:?\s*/i, '') || 'Visitor details'}: ${err}`;
          }
          v[f.name] = raw;
          const kind = contactKind(f);
          if (kind && raw && !contact[kind]) contact[kind] = raw;
        }
        if (countryField && codeField) {
          const code = alpha3Of(v[countryField.name] || '') || String(v[codeField.name] || '').trim();
          if (codeField.required && !code) {
            nextErrors[`${form.key}:${codeField.name}`] = 'Enter your country code, e.g. USA';
            if (!firstError) firstError = 'Enter your country code, e.g. USA';
          }
          v[codeField.name] = code;
        }
        for (const f of skipped) v[f.name] = '';
        entries.push({ form, answers: v });
      }
      setErrors(nextErrors);
      if (firstError) {
        // Open the form with the problem and show all its fields
        setShowAll(Object.fromEntries(prepared.map(({ form }) => [form.key, true])));
        if (firstBadForm) setOpenKey(firstBadForm);
        return { ok: false, error: firstError };
      }
      return { ok: true, entries, contact };
    },
  }), [prepared, values]);

  const many = prepared.length > 1;
  // Boxes must read as boxes on the dark card: a lighter fill and a visible
  // edge, and the one being typed in outlined in the Book colour.
  const [focused, setFocused] = useState<string | null>(null);
  const boxFor = (id: string) => [s.input, {
    color: themeColors.text,
    backgroundColor: isDarkMode ? '#232838' : '#FAFAF7',
    borderColor: focused === id ? bk.bg : isDarkMode ? '#3F4657' : themeColors.border,
    borderWidth: focused === id ? 1.5 : 1,
  }];
  const focusProps = (id: string) => ({ onFocus: () => { setFocused(id); onFieldFocus?.(); }, onBlur: () => setFocused((f) => (f === id ? null : f)) });

  return (
    <View style={[s.card, { backgroundColor: cardBg }]}>
      <Text style={[s.title, { color: themeColors.text }]}>Visitor details</Text>
      <Text style={[s.sub, { color: themeColors.textSecondary }]}>
        The monument needs a detail or two{forms.length > 1 ? ' for each ticket' : ''}. We've filled in what we know.
      </Text>
      {prepared.map(({ form, fields, countryField, codeField }, i) => {
        const v = values[form.key] || {};
        const all = !!showAll[form.key];
        const hidden = (f: SellerField) => !all && tucked[form.key]?.has(f.name);
        const summary = fields.filter(hidden).map((f) => {
          const label = (f === countryField ? 'Country' : (f.label || f.name)).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s*\*$/, '').trim();
          const val = f.type === 'select' ? f.options?.find((o) => o.value === v[f.name])?.label || v[f.name] : v[f.name];
          return val ? `${label}: ${val}` : null;
        }).filter(Boolean).join(' · ');
        const needCode = !!codeField && !alpha3Of(v[countryField?.name || ''] || '');
        const heading = form.title.replace(/^Visitor details:?\s*/i, '') || `Ticket ${i + 1}`;
        const open = openKey === form.key;
        return (
          <View
            key={form.key}
            style={many ? [s.row, { borderColor: open ? bk.border : themeColors.border }] : s.form}
          >
            {many ? (
              <Pressable
                onPress={() => setOpenKey(open ? null : form.key)}
                style={s.rowHead}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
              >
                <View style={[s.num, { backgroundColor: open ? bk.bg : isDarkMode ? '#374151' : '#F3F4F6' }]}>
                  <Text style={[s.numText, { color: open ? bk.fg : themeColors.textSecondary }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.formTitle, { color: themeColors.text, marginBottom: 0 }]} numberOfLines={1}>{heading.replace(/^for this booking$/i, 'This booking')}</Text>
                  <Text style={[s.rowHint, { color: themeColors.textSecondary }]} numberOfLines={1}>{open ? 'Fill in the details below' : summary || 'Tap to fill in'}</Text>
                </View>
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={themeColors.textSecondary} />
              </Pressable>
            ) : null}
            {/* Kept mounted while closed so typed answers survive switching rows */}
            <View style={many && !open ? { display: 'none' } : many ? { paddingHorizontal: 14, paddingBottom: 14 } : null}>
            {whoFor[form.key] ? (
              <View style={[s.who, { backgroundColor: bk.tint, borderColor: bk.border }]}>
                <Ionicons name="person-outline" size={14} color={bk.ink} />
                <Text style={[s.whoText, { color: bk.ink }]}>{whoFor[form.key]}</Text>
              </View>
            ) : null}
            {summary ? (
              <View style={s.summary}>
                <Text style={[s.summaryText, { color: themeColors.textSecondary }]} numberOfLines={2}>{summary}</Text>
                <Pressable onPress={() => setShowAll((x) => ({ ...x, [form.key]: true }))} hitSlop={8} accessibilityRole="button">
                  <Text style={[s.edit, { color: bk.ink }]}>Edit</Text>
                </Pressable>
              </View>
            ) : null}
            {fields.filter((f) => !hidden(f)).map((f) => {
              const label = `${(f.label || f.name).replace(/\s*\*$/, '')}${f.required ? '' : ' (optional)'}`;
              const err = errors[`${form.key}:${f.name}`];
              if (f.type === 'select') {
                return (
                  <View key={f.name} style={s.field}>
                    <Text style={[s.label, { color: themeColors.text }]}>{label}</Text>
                    <View style={s.options}>
                      {(f.options || []).filter((o) => o.value !== '').map((o) => {
                        const on = v[f.name] === o.value;
                        return (
                          <Pressable
                            key={o.value}
                            onPress={() => setValue(form.key, f.name, o.value)}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            style={[s.option, { borderColor: on ? bk.border : themeColors.border, backgroundColor: on ? bk.tint : 'transparent' }]}
                          >
                            <Text style={[s.optionText, { color: on ? bk.ink : themeColors.textSecondary }]}>{o.label || o.value}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {err ? <Text style={s.err}>{err}</Text> : null}
                  </View>
                );
              }
              if (f.type === 'date') {
                return (
                  <View key={f.name} style={s.field}>
                    <DateField label={label} value={v[f.name] || ''} onChange={(iso) => setValue(form.key, f.name, iso)} />
                    {err ? <Text style={s.err}>{err}</Text> : null}
                  </View>
                );
              }
              const kind = contactKind(f);
              return (
                <View key={f.name} style={s.field}>
                  <Text style={[s.label, { color: themeColors.text }]}>{f === countryField ? 'Country' : label}</Text>
                  <TextInput
                    value={v[f.name] || ''}
                    onChangeText={(t) => setValue(form.key, f.name,
                      // Age: up to 3 digits. Phone: digits only, 10 for an Indian number.
                      isAgeField(f) ? t.replace(/\D/g, '').slice(0, 3)
                        : kind === 'phone' ? (nationality === 'INDIAN' ? indianPhoneInput(t) : cleanPhone(t, { allowPlus: true }))
                          : t)}
                    style={boxFor(`${form.key}:${f.name}`)}
                    {...focusProps(`${form.key}:${f.name}`)}
                    placeholder={
                      f === countryField ? 'e.g. India'
                        : kind === 'phone' ? '10-digit mobile'
                          : kind === 'email' || f.type === 'email' ? 'you@example.com'
                            : kind === 'name' ? 'As on your ID'
                              : isAgeField(f) ? 'e.g. 30'
                                : isPassportField(f) ? 'e.g. A1234567' : undefined
                    }
                    placeholderTextColor={themeColors.textTertiary}
                    keyboardType={
                      kind === 'email' || f.type === 'email' ? 'email-address'
                        : kind === 'phone' || f.type === 'tel' ? 'phone-pad'
                          : f.type === 'number' || isAgeField(f) ? 'number-pad' : 'default'
                    }
                    autoCapitalize={kind === 'email' || f.type === 'email' ? 'none' : kind === 'name' || f === countryField ? 'words' : isPassportField(f) ? 'characters' : 'sentences'}
                    autoCorrect={false}
                    maxLength={isAgeField(f) ? 3 : f.type === 'textarea' ? 500 : 100}
                    autoComplete={isAgeField(f) ? 'off' : kind === 'phone' ? 'tel-national' : undefined}
                    importantForAutofill={isAgeField(f) ? 'no' : undefined}
                    multiline={f.type === 'textarea'}
                  />
                  {err ? <Text style={s.err}>{err}</Text> : null}
                  {f === countryField && codeField && needCode ? (
                    <View style={{ marginTop: 10 }}>
                      <Text style={[s.label, { color: themeColors.text }]}>Country code</Text>
                      <TextInput
                        value={v[codeField.name] || ''}
                        onChangeText={(t) => setValue(form.key, codeField.name, t.toUpperCase())}
                        style={boxFor(`${form.key}:${codeField.name}`)}
                        {...focusProps(`${form.key}:${codeField.name}`)}
                        placeholder="3 letters, e.g. USA"
                        placeholderTextColor={themeColors.textTertiary}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={6}
                      />
                      {errors[`${form.key}:${codeField.name}`] ? <Text style={s.err}>{errors[`${form.key}:${codeField.name}`]}</Text> : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
            </View>
          </View>
        );
      })}
      {noDetails.map((line) => (
        <View key={line} style={s.noDetails}>
          <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
          <Text style={[s.noDetailsText, { color: themeColors.textSecondary }]}>{line}</Text>
        </View>
      ))}
    </View>
  );
});

const s = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, marginTop: 14 },
  title: { fontSize: 16, fontFamily: fonts.extrabold },
  sub: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  form: { paddingTop: 14, marginTop: 10 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, marginBottom: 4 },
  whoText: { fontSize: 12.5, fontFamily: fonts.bold },
  noDetails: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  noDetailsText: { fontSize: 13.5, fontFamily: fonts.semibold, flex: 1 },
  row: { borderWidth: 1, borderRadius: 16, marginTop: 12 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numText: { fontSize: 12.5, fontFamily: fonts.bold },
  rowHint: { fontSize: 12.5, marginTop: 2 },
  formTitle: { fontSize: 14.5, fontFamily: fonts.bold, marginBottom: 4 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  summaryText: { flex: 1, fontSize: 13 },
  edit: { fontSize: 13.5, fontFamily: fonts.bold },
  field: { marginTop: 10 },
  label: { fontSize: 13, fontFamily: fonts.semibold, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  optionText: { fontSize: 13.5, fontFamily: fonts.semibold },
  err: { color: '#DC2626', fontSize: 12.5, marginTop: 5 },
});

// "Isha asks": the one or two things a booking search still needs (which day,
// how many people…) as options to tap, under her reply. Remembered details
// come preselected. The button sends the picks as one message ("Outstation
// cab from Bangalore to Mysore on Sat, 19 Dec 2026, one way, for 5 people")
// and Isha fetches live options. Picking a city or a group size teaches Isha
// for next time (see ishaMemory).
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useIsha } from './ishaTheme';
import { useChatStore } from './useChatStore';
import { InkButton } from './ui';
import { answerOf, askRequest, dayLabels, missingOf, type AskAnswers } from './askRequest';
import { cleanCity, learnFrom, useIshaMemory } from './ishaMemory';
import type { AskCardData, AskQuestion } from './types';

const PICK_DATE = 'Pick a date';

// "Pick a day and how many people": what each question is called when it's missing
const MISSING: Record<string, string> = {
  from: 'where you start',
  date: 'a day',
  people: 'how many',
  days: 'how long',
  who: "who's going",
};
const missingText = (qs: AskQuestion[]) => {
  const names = qs.map((q) => MISSING[q.id] || q.label.replace(/\?$/, '').toLowerCase());
  return `Pick ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}`;
};
// Numbers ("1"…"7+") as small round chips, so a row of them fits on one line
const isShort = (opt: string) => opt.length <= 2;

export default function AskDetails({
  data,
  onSubmit,
  locked = false,
}: {
  data: AskCardData;
  onSubmit: (text: string) => void;
  /** Answered already (the chat moved on): shown, not sent again. */
  locked?: boolean;
}) {
  const t = useIsha();
  const detectedCity = cleanCity(useChatStore((s) => s.chatContext?.userLocation?.city || null));
  const [answers, setAnswers] = useState<AskAnswers>({});
  // Days picked from the calendar: their chip and the words sent
  const [picked, setPicked] = useState<Record<string, { chip: string; said: string }>>({});
  const [typedCity, setTypedCity] = useState('');
  const [sentHere, setSent] = useState(false);
  const sent = sentHere || locked;
  const remembered = useIshaMemory((s) => s.prefs);
  // Nothing preselected by Isha: what this phone remembers, then where it is
  const questions = (data?.questions || []).map((q) => {
    if (q.default) return q;
    if (q.type === 'place') {
      const city = remembered.homeCity || detectedCity;
      return city ? { ...q, default: city } : q;
    }
    if (q.id === 'people' && remembered.travellers) {
      const n = String(remembered.travellers);
      const plus = q.options.find(
        (o) => o.endsWith('+') && Number(o.slice(0, -1)) <= remembered.travellers!
      );
      const pick = q.options.includes(n) ? n : plus;
      return pick ? { ...q, default: pick } : q;
    }
    return q;
  });
  const card: AskCardData = { ...data, questions };
  if (!questions.length) return null;

  const missing = missingOf(card, answers);
  const ready = !missing.length && !sent;
  const teaches = questions.some((q) => q.id === 'from' || q.id === 'people');

  const choose = (q: AskQuestion, option: string | null) => {
    Haptics.selectionAsync().catch(() => {});
    setAnswers((a) => {
      const current = answerOf(q, a);
      // A second tap clears an optional pick; a required one stays chosen
      return { ...a, [q.id]: current === option && q.optional ? null : option };
    });
  };

  const pickDate = (q: AskQuestion) => {
    const today = new Date();
    DateTimePickerAndroid.open({
      value: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
      minimumDate: today,
      mode: 'date',
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        const labels = dayLabels(date);
        setPicked((p) => ({ ...p, [q.id]: labels }));
        choose(q, labels.chip);
      },
    });
  };

  const submit = () => {
    if (!ready) return;
    const extra = Object.fromEntries(Object.values(picked).map((p) => [p.chip, p.said]));
    const text = askRequest(card, answers, extra);
    if (!text) return;
    setSent(true);
    const final: Record<string, unknown> = Object.fromEntries(
      questions.map((q) => [q.id, answerOf(q, answers)])
    );
    useIshaMemory.getState().remember(learnFrom(data.service, final));
    onSubmit(text);
  };

  return (
    <View
      accessibilityLabel={data.title || 'A few quick picks'}
      style={[
        styles.card,
        { borderColor: t.border, backgroundColor: t.surface, shadowColor: t.shadow },
      ]}
    >
      {!!data.title && <Text style={[styles.title, { color: t.text }]}>{data.title}</Text>}

      {questions.map((q) => {
        const value = answerOf(q, answers);
        let options = q.options || [];
        if (q.type === 'place') {
          // Remembered city first, then where the phone is, without repeats
          const extra = [q.default, detectedCity].filter((c): c is string => !!c);
          options = [...new Set([...extra, ...options])];
        }
        if (q.type === 'date' && picked[q.id]) options = [...options, picked[q.id].chip];
        const hint = value && q.hints?.[value];
        return (
          <View key={q.id}>
            <Text style={[styles.legend, { color: t.body }]}>
              {q.label}
              {q.optional && <Text style={{ color: t.faint, fontWeight: '400' }}> · optional</Text>}
            </Text>
            <View style={styles.options} accessibilityRole="radiogroup">
              {options.map((opt) => {
                const on = value === opt;
                return (
                  <Pressable
                    key={opt}
                    disabled={sent}
                    onPress={() => {
                      if (q.type === 'place') setTypedCity('');
                      choose(q, opt);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on, disabled: sent }}
                    style={[
                      styles.opt,
                      isShort(opt) && styles.optShort,
                      on
                        ? { backgroundColor: t.ink, borderColor: t.ink }
                        : { backgroundColor: t.surface, borderColor: t.border },
                      sent && { opacity: 0.6 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optText,
                        { color: on ? t.onInk : t.body, fontWeight: on ? '600' : '400' },
                      ]}
                    >
                      {opt}
                    </Text>
                  </Pressable>
                );
              })}
              {q.type === 'date' && (
                <Pressable
                  disabled={sent}
                  onPress={() => pickDate(q)}
                  accessibilityRole="button"
                  accessibilityLabel="Pick a date from the calendar"
                  style={[
                    styles.opt,
                    styles.optRow,
                    { borderColor: t.borderStrong, borderStyle: 'dashed' },
                    sent && { opacity: 0.6 },
                  ]}
                >
                  <Ionicons name="calendar-outline" size={14} color={t.body} />
                  <Text style={[styles.optText, { color: t.body }]}>{PICK_DATE}</Text>
                </Pressable>
              )}
              {q.type === 'place' && (
                <TextInput
                  value={typedCity}
                  editable={!sent}
                  maxLength={60}
                  placeholder="Other city"
                  placeholderTextColor={t.placeholder}
                  accessibilityLabel="Type your starting city"
                  returnKeyType="done"
                  onChangeText={(v) => {
                    setTypedCity(v);
                    setAnswers((a) => ({ ...a, [q.id]: v.trim() || null }));
                  }}
                  style={[
                    styles.cityInput,
                    {
                      color: t.text,
                      backgroundColor: t.surface,
                      borderColor: typedCity.trim() ? t.ink : t.borderStrong,
                      borderStyle: typedCity.trim() ? 'solid' : 'dashed',
                    },
                  ]}
                />
              )}
            </View>
            {!!hint && (
              <Text style={[styles.hint, { color: t.muted }]}>
                {value} · {hint}
              </Text>
            )}
          </View>
        );
      })}

      <View style={[styles.foot, { borderTopColor: t.divider }]}>
        {!sent && missing.length > 0 && (
          <Text style={[styles.summary, { color: t.muted }]}>{missingText(missing)}</Text>
        )}
        <InkButton
          size="lg"
          label={sentHere ? 'Checking…' : data.button || 'Continue'}
          iconRight={sentHere ? undefined : 'arrow-forward'}
          disabled={!ready && !sentHere}
          busy={sentHere}
          onPress={submit}
          style={{ width: '100%' }}
        />
        {teaches && !sent && (
          <Text style={[styles.memo, { color: t.faint }]}>
            Isha remembers your city and group size for next time.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
    gap: 16,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 1,
  },
  title: { fontSize: 15, fontWeight: '700' },
  legend: { fontSize: 12.5, fontWeight: '600', marginBottom: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opt: {
    height: 36,
    minWidth: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optShort: { minWidth: 0, width: 36, paddingHorizontal: 0 },
  optRow: { flexDirection: 'row', gap: 6 },
  optText: { fontSize: 13, lineHeight: 18 },
  hint: { fontSize: 12, marginTop: 6 },
  cityInput: {
    height: 36,
    minWidth: 128,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 13,
    paddingVertical: 0,
  },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 10 },
  summary: { fontSize: 12.5 },
  memo: { fontSize: 11.5, textAlign: 'center' },
});

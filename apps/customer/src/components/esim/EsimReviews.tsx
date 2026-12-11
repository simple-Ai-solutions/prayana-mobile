// eSIM star ratings.
//   - EsimRateCard: on the order page of an active/finished eSIM, the buyer taps
//     1–5 stars and may add a line. They can change it later.
//   - EsimRatingLine: in the plans sheet, "★ 4.6 · 23 ratings" and the latest
//     comment, once a country has at least 3 ratings (the server decides).
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@prayana/shared-ui';
import { esimAPI } from '@prayana/shared-services';
import { bookColors } from '../../lib/bookButton';

const STAR = '#F59E0B';
const LABELS = ['', 'Did not work', 'Poor', 'Okay', 'Good', 'Worked great'];

type Summary = { average: number | null; count: number; recent: { rating: number; text: string; name: string }[] };
const summaryCache: Record<string, Summary> = {};

function Stars({ value, size = 30, onPick }: { value: number; size?: number; onPick?: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: size > 20 ? 8 : 2 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Ionicons name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? STAR : '#9CA3AF'} />;
        return onPick ? (
          <Pressable key={n} onPress={() => onPick(n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}>
            {icon}
          </Pressable>
        ) : (
          <View key={n}>{icon}</View>
        );
      })}
    </View>
  );
}

export function EsimRateCard({ orderId, sample }: { orderId: string; sample?: boolean }) {
  const { themeColors, isDarkMode } = useTheme();
  const bk = bookColors(isDarkMode);
  const [saved, setSaved] = useState<{ rating: number; text: string } | null>(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sample) return;
    let alive = true;
    esimAPI.getMyReview(orderId).then((res: any) => {
      if (alive && res?.success && res.data) setSaved(res.data);
    }).catch(() => {});
    return () => { alive = false; };
  }, [orderId, sample]);

  const pick = (n: number) => {
    Haptics.selectionAsync().catch(() => {});
    setRating(n);
    setEditing(true);
    setError(null);
  };

  const submit = async () => {
    if (!rating) return;
    setBusy(true);
    setError(null);
    try {
      if (!sample) {
        const res: any = await esimAPI.submitReview(orderId, { rating, text });
        if (!res?.success) throw new Error(res?.message || 'Could not save your rating');
      }
      setSaved({ rating, text: text.trim() });
      setEditing(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e: any) {
      setError(e?.message || 'Could not save your rating');
    } finally {
      setBusy(false);
    }
  };

  const card = [s.card, { backgroundColor: themeColors.surface, borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)' }];

  if (saved && !editing) {
    return (
      <View style={card}>
        <View style={s.row}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[s.title, { color: themeColors.text }]}>Thanks for rating</Text>
            <Stars value={saved.rating} size={18} />
            {saved.text ? <Text style={[s.sub, { color: themeColors.textSecondary }]} numberOfLines={2}>"{saved.text}"</Text> : null}
          </View>
          <Pressable
            onPress={() => { setRating(saved.rating); setText(saved.text); setEditing(true); }}
            style={[s.ghost, { borderColor: isDarkMode ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)' }]}
            accessibilityRole="button"
          >
            <Text style={[s.ghostText, { color: themeColors.text }]}>Edit</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={card}>
      <Text style={[s.title, { color: themeColors.text }]}>How was this eSIM?</Text>
      <Text style={[s.sub, { color: themeColors.textSecondary }]}>Your rating helps other travellers pick a plan.</Text>
      <View style={{ marginTop: 12, alignItems: 'center', gap: 6 }}>
        <Stars value={rating} onPick={pick} />
        <Text style={[s.label, { color: rating ? themeColors.text : themeColors.textTertiary }]}>{rating ? LABELS[rating] : 'Tap a star'}</Text>
      </View>
      {editing ? (
        <>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Anything to add? (optional)"
            placeholderTextColor={themeColors.textTertiary}
            maxLength={500}
            multiline
            style={[s.input, { color: themeColors.text, backgroundColor: isDarkMode ? 'rgba(255,255,255,0.05)' : '#F5F6F8', borderColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)' }]}
          />
          {error ? <Text style={s.error}>{error}</Text> : null}
          <Pressable onPress={submit} disabled={busy || !rating} style={[s.btn, { backgroundColor: bk.bg, opacity: busy || !rating ? 0.6 : 1 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color={bk.fg} /> : <Text style={[s.btnText, { color: bk.fg }]}>Submit rating</Text>}
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/** "★ 4.6 · 23 ratings" and the latest comment; nothing until 3 ratings exist. */
export function EsimRatingLine({ country }: { country?: string | null }) {
  const { themeColors } = useTheme();
  const iso = (country || '').toUpperCase();
  const [sum, setSum] = useState<Summary | null>(iso ? summaryCache[iso] ?? null : null);

  useEffect(() => {
    if (!/^[A-Z]{2}$/.test(iso) || summaryCache[iso]) { setSum(summaryCache[iso] ?? null); return; }
    let alive = true;
    esimAPI.getReviews(iso).then((res: any) => {
      if (res?.success && res.data) {
        summaryCache[iso] = res.data;
        if (alive) setSum(res.data);
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [iso]);

  if (!sum || sum.average == null) return null;
  const latest = sum.recent?.[0];
  return (
    <View style={s.line} accessibilityLabel={`Rated ${sum.average} out of 5 from ${sum.count} ratings`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="star" size={15} color={STAR} />
        <Text style={[s.lineStrong, { color: themeColors.text }]}>{sum.average.toFixed(1)}</Text>
        <Text style={[s.lineSub, { color: themeColors.textSecondary }]}>· {sum.count} traveller ratings</Text>
      </View>
      {latest?.text ? (
        <Text style={[s.lineSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
          "{latest.text}" — {latest.name}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 18, marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 17, fontWeight: '800' },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '700' },
  input: { minHeight: 64, borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 14, fontSize: 14, textAlignVertical: 'top' },
  error: { color: '#DC2626', fontSize: 12.5, marginTop: 8 },
  btn: { marginTop: 12, minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15, fontWeight: '800' },
  ghost: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  ghostText: { fontSize: 13, fontWeight: '800' },
  line: { gap: 3, marginTop: 10 },
  lineStrong: { fontSize: 14, fontWeight: '900' },
  lineSub: { fontSize: 12.5 },
});

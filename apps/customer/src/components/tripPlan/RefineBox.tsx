// "Change something" — ask Isha to edit the saved plan in words ("make day 2
// relaxed"), as the website's RefineDock does (POST /itinerary/:slug/refine).
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { refinePlan } from '../../lib/tripPlan/api';
import type { PlanColors } from './colors';

const IDEAS = ['Make day 2 relaxed', 'Add more food stops', 'Swap a museum for nature', 'Fewer long drives'];

export function RefineBox({
  c, slug, enabled, disabledNote, onChanged,
}: {
  c: PlanColors; slug: string | null; enabled: boolean; disabledNote: string; onChanged: () => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async (instruction: string) => {
    const t = instruction.trim();
    if (!slug || t.length < 3 || busy) return;
    setBusy(true);
    setMsg(null);
    const r = await refinePlan(slug, t);
    if (r.ok && !r.noChanges) {
      await onChanged();
      setText('');
    }
    setMsg({ ok: r.ok && !r.noChanges, text: r.summary || (r.noChanges ? 'Isha couldn’t find anything to change. Try saying it another way.' : 'Done.') });
    setBusy(false);
  };

  return (
    <View style={[s.card, { borderColor: c.ink }]}>
      <View style={s.head}>
        <Ionicons name="sparkles" size={18} color={c.ink} />
        <Text style={[s.title, { color: c.ink }]}>Change something</Text>
      </View>
      {!enabled ? (
        <Text style={[s.sub, { color: c.muted }]}>{disabledNote}</Text>
      ) : (
        <>
          <Text style={[s.sub, { color: c.muted }]}>Tell Isha what to change and she’ll edit the plan.</Text>
          <View style={s.ideas}>
            {IDEAS.map((i) => (
              <Pressable key={i} onPress={() => send(i)} disabled={busy} accessibilityRole="button" style={[s.idea, { borderColor: c.line }]}>
                <Text style={[s.ideaText, { color: c.ink }]}>{i}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[s.inputRow, { borderColor: c.line, backgroundColor: c.soft }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="e.g. add a beach day"
              placeholderTextColor={c.faint}
              style={[s.input, { color: c.ink }]}
              editable={!busy}
              returnKeyType="send"
              onSubmitEditing={() => send(text)}
              accessibilityLabel="What should Isha change?"
            />
            <Pressable
              onPress={() => send(text)}
              disabled={busy || text.trim().length < 3}
              accessibilityRole="button"
              accessibilityLabel="Send"
              style={[s.send, { backgroundColor: text.trim().length >= 3 ? c.ink : c.line }]}
            >
              {busy ? <ActivityIndicator size="small" color={c.onInk} /> : <Ionicons name="arrow-up" size={18} color={c.onInk} />}
            </Pressable>
          </View>
          {busy && <Text style={[s.sub, { color: c.muted }]}>Isha is editing your plan…</Text>}
        </>
      )}
      {msg && <Text style={[s.msg, { color: msg.ok ? c.ink : c.muted }]}>{msg.text}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 22, padding: 16, marginTop: 28 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.extrabold, fontSize: 18 },
  sub: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, marginTop: 6 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  idea: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, height: 34, justifyContent: 'center' },
  ideaText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, paddingLeft: 14, paddingRight: 6, marginTop: 12, height: 52 },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 14.5 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  msg: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, marginTop: 10 },
});

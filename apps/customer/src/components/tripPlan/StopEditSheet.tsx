// The "⋯" on a stop: swap it, move it to another day or remove it, in one
// tap. Isha makes the change through refine and the plan reloads.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { stopEditInstruction, moveTargets, type StopEdit } from '../../lib/tripPlan/stopEdits';
import type { PlanColors } from './colors';

export interface StopTarget {
  name: string;
  day: number;
}

export function StopEditSheet({
  c, target, days, onClose, onSend,
}: {
  c: PlanColors;
  target: StopTarget | null;
  days: number[];
  onClose: () => void;
  onSend: (instruction: string) => Promise<{ ok: boolean; text: string }>;
}) {
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setMoving(false);
    setBusy(false);
    setMsg(null);
  }, [target?.name, target?.day]);

  if (!target) return null;
  const others = moveTargets(target.day, days);

  const run = async (edit: StopEdit) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const r = await onSend(stopEditInstruction(target.name, target.day, edit));
    setBusy(false);
    setMsg(r);
  };

  const close = () => {
    if (!busy) onClose();
  };

  const Option = ({ icon, label, sub, onPress, last }: { icon: any; label: string; sub: string; onPress: () => void; last?: boolean }) => (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={[s.option, !last && { borderBottomWidth: 1, borderBottomColor: c.line }]}>
      <View style={[s.optionIcon, { backgroundColor: c.soft }]}>
        <Ionicons name={icon} size={18} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.optionLabel, { color: c.ink }]}>{label}</Text>
        <Text style={[s.optionSub, { color: c.muted }]}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={c.faint} />
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={close} accessibilityLabel="Close" />
      <View style={[s.sheet, { backgroundColor: c.card, borderColor: c.line }]}>
        <View style={[s.grip, { backgroundColor: c.line }]} />
        <Text style={[s.kicker, { color: c.muted }]}>DAY {target.day}</Text>
        <Text style={[s.title, { color: c.ink }]} numberOfLines={2}>{target.name}</Text>

        {busy ? (
          <View style={s.busy}>
            <ActivityIndicator color={c.ink} />
            <Text style={[s.busyText, { color: c.muted }]}>Isha is changing your plan…</Text>
          </View>
        ) : msg ? (
          <View style={s.busy}>
            <Ionicons name={msg.ok ? 'checkmark-circle' : 'alert-circle-outline'} size={28} color={msg.ok ? c.ink : c.muted} />
            <Text style={[s.msg, { color: msg.ok ? c.ink : c.muted }]}>{msg.text}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" style={[s.done, { backgroundColor: c.ink }]}>
              <Text style={[s.doneText, { color: c.onInk }]}>Done</Text>
            </Pressable>
          </View>
        ) : moving ? (
          <>
            <Text style={[s.q, { color: c.ink }]}>Move it to</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
              {others.map((d) => (
                <Pressable key={d} onPress={() => run({ kind: 'move', toDay: d })} accessibilityRole="button" accessibilityLabel={`Move to day ${d}`} style={[s.day, { borderColor: c.ink }]}>
                  <Text style={[s.dayText, { color: c.ink }]}>Day {d}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable onPress={() => setMoving(false)} accessibilityRole="button" style={s.back}>
              <Ionicons name="chevron-back" size={15} color={c.muted} />
              <Text style={[s.backText, { color: c.muted }]}>Back</Text>
            </Pressable>
          </>
        ) : (
          <View style={[s.options, { borderColor: c.line }]}>
            <Option icon="swap-horizontal" label="Swap for something similar" sub="A different place like this one, nearby" onPress={() => run({ kind: 'swap' })} />
            {others.length > 0 && <Option icon="calendar-outline" label="Move to another day" sub="Same place, on a day you pick" onPress={() => setMoving(true)} />}
            <Option icon="trash-outline" label="Remove from this day" sub="The rest of the day stays the same" onPress={() => run({ kind: 'remove' })} last />
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 34 },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 14 },
  kicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1 },
  title: { fontFamily: fonts.extrabold, fontSize: 20, marginTop: 2 },
  options: { borderWidth: 1, borderRadius: 18, marginTop: 16, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  optionIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  optionLabel: { fontFamily: fonts.bold, fontSize: 15 },
  optionSub: { fontFamily: fonts.medium, fontSize: 12.5, marginTop: 1 },
  q: { fontFamily: fonts.bold, fontSize: 15, marginTop: 18 },
  days: { gap: 8, paddingVertical: 12 },
  day: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 18, height: 44, justifyContent: 'center' },
  dayText: { fontFamily: fonts.bold, fontSize: 15 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 6 },
  backText: { fontFamily: fonts.semibold, fontSize: 13.5 },
  busy: { alignItems: 'center', gap: 10, paddingVertical: 26 },
  busyText: { fontFamily: fonts.medium, fontSize: 14 },
  msg: { fontFamily: fonts.semibold, fontSize: 14.5, lineHeight: 20, textAlign: 'center' },
  done: { borderRadius: 999, paddingHorizontal: 32, height: 46, justifyContent: 'center', marginTop: 6 },
  doneText: { fontFamily: fonts.bold, fontSize: 15 },
});

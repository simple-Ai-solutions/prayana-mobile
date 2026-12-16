// The stay: two dates and who's staying. The fields open a month-by-month
// calendar (tap check-in, then check-out) and a rooms-and-guests sheet. Used by
// the search card and by a hotel's own page, where a change prices it again.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { fonts } from '@prayana/shared-ui';
import {
  MAX_ADULTS, MAX_AHEAD_DAYS, MAX_CHILDREN, MAX_CHILD_AGE, MAX_ROOMS, MONTH_NAMES, addDays, fmtDay, guestsLabel, monthCells, nightsBetween, nightsLabel, pickDay, todayIST, type Party,
} from '../../lib/hotels';
import { PrimaryButton, Sheet, useHotelColors, type HotelColors, type IconName } from './HotelBits';

type Stay = { checkIn: string; checkOut: string };

export function FieldRow({ icon, label, value, onPress, placeholder }: { icon: IconName; label: string; value?: string | null; onPress: () => void; placeholder?: string }) {
  const c = useHotelColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value || placeholder || 'not set'}`} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={20} color={c.textSecondary} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.label, { color: c.muted }]}>{label}</Text>
        <Text style={[s.value, { color: value ? c.text : c.muted }]} numberOfLines={1}>{value || placeholder}</Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={c.textTertiary} />
    </Pressable>
  );
}

/** Dates and guests as two rows; each opens its own picker. */
export function StayFields({ stay, rooms, onStay, onRooms }: { stay: Stay; rooms: Party[]; onStay: (s: Stay) => void; onRooms: (r: Party[]) => void }) {
  const c = useHotelColors();
  const [open, setOpen] = useState<'dates' | 'rooms' | null>(null);
  return (
    <>
      <FieldRow
        icon="calendar-outline"
        label={`Dates · ${nightsLabel(nightsBetween(stay.checkIn, stay.checkOut))}`}
        value={`${fmtDay(stay.checkIn)} – ${fmtDay(stay.checkOut)}`}
        onPress={() => setOpen('dates')}
      />
      <View style={[s.sep, { backgroundColor: c.line }]} />
      <FieldRow icon="people-outline" label="Rooms and guests" value={guestsLabel(rooms)} onPress={() => setOpen('rooms')} />
      <DatesSheet visible={open === 'dates'} stay={stay} onClose={() => setOpen(null)} onDone={onStay} />
      <RoomsSheet visible={open === 'rooms'} rooms={rooms} onClose={() => setOpen(null)} onDone={onRooms} />
    </>
  );
}

// ---- the calendar --------------------------------------------------------------

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_HEAD = 50;

type MonthProps = { year: number; month: number; cells: (string | null)[]; cell: number; from: string | null; to: string | null; min: string; max: string; onDay: (d: string) => void; c: HotelColors };

const Month = memo(function Month({ year, month, cells, cell, from, to, min, max, onDay, c }: MonthProps) {
  return (
    <View>
      <Text style={[s.month, { color: c.text }]} accessibilityRole="header">{MONTH_NAMES[month]} {year}</Text>
      <View style={s.grid}>
        {cells.map((d, i) => {
          if (!d) return <View key={`b${i}`} style={{ width: cell, height: cell }} />;
          const off = d < min || d > max;
          const edge = d === from || d === to;
          const inside = !!from && !!to && d > from && d < to;
          const bandLeft = inside || (d === to && !!from);
          const bandRight = inside || (d === from && !!to);
          return (
            <Pressable
              key={d}
              onPress={() => onDay(d)}
              disabled={off}
              accessibilityRole="button"
              accessibilityLabel={`${fmtDay(d)}${d === from ? ', check-in' : d === to ? ', check-out' : ''}`}
              accessibilityState={{ selected: edge || inside, disabled: off }}
              style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}
            >
              <View pointerEvents="none" style={[s.band, { left: bandLeft ? 0 : cell / 2, right: bandRight ? 0 : cell / 2, backgroundColor: bandLeft || bandRight ? c.soft : 'transparent' }]} />
              <View style={[s.day, { width: cell - 6, height: cell - 6, borderRadius: cell / 2 }, edge && { backgroundColor: c.bk.bg }]}>
                <Text style={[s.dayText, { color: edge ? c.bk.fg : off ? c.textTertiary : c.text }, off && { opacity: 0.55 }]}>{+d.slice(8)}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}, (a, b) => {
  if (a.cell !== b.cell || a.c !== b.c || a.onDay !== b.onDay) return false;
  if (a.from === b.from && a.to === b.to) return true;
  // Only the months the old or new stay touches draw again.
  const first = a.cells.find(Boolean)!;
  const last = a.cells[a.cells.length - 1]!;
  const touches = (f: string | null, t: string | null) => !!f && f <= last && (t || f) >= first;
  return !touches(a.from, a.to) && !touches(b.from, b.to);
});

export function DatesSheet({ visible, stay, onClose, onDone }: { visible: boolean; stay: Stay; onClose: () => void; onDone: (s: Stay) => void }) {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - 32) / 7);
  const today = todayIST();
  const max = addDays(today, MAX_AHEAD_DAYS);
  const [draft, setDraft] = useState<{ checkIn: string | null; checkOut: string | null }>(stay);
  useEffect(() => { if (visible) setDraft(stay); }, [visible, stay]);

  const months = useMemo(() => {
    const y = +today.slice(0, 4);
    const m = +today.slice(5, 7) - 1;
    return Array.from({ length: 13 }, (_, i) => {
      const year = y + Math.floor((m + i) / 12);
      const month = (m + i) % 12;
      return { key: `${year}-${month}`, year, month, cells: monthCells(year, month) };
    }).filter((x) => (x.cells.find(Boolean) as string) <= max);
  }, [today, max]);
  // Each month's height is known from its weeks, so the list can open on the check-in month.
  const layout = useMemo(() => {
    let offset = 0;
    return months.map((m, index) => {
      const length = MONTH_HEAD + Math.ceil(m.cells.length / 7) * cell;
      const l = { length, offset, index };
      offset += length;
      return l;
    });
  }, [months, cell]);
  const startAt = Math.max(0, months.findIndex((m) => m.cells.includes(stay.checkIn)));

  const onDay = useCallback((d: string) => {
    Haptics.selectionAsync().catch(() => {});
    setDraft((cur) => pickDay(cur, d));
  }, []);
  const nights = nightsBetween(draft.checkIn, draft.checkOut);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.page, paddingTop: insets.top + 8 }}>
        <View style={s.calHead}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Ionicons name="close" size={25} color={c.text} /></Pressable>
          <Text style={{ fontSize: 18, fontFamily: fonts.extrabold, color: c.text }} accessibilityRole="header">
            {!draft.checkIn || draft.checkOut ? 'Your dates' : 'Now pick check-out'}
          </Text>
          <View style={{ width: 25 }} />
        </View>
        <View style={[s.week, { borderBottomColor: c.line }]}>
          {WEEK.map((w, i) => <Text key={i} style={{ width: cell, textAlign: 'center', fontSize: 12, fontFamily: fonts.semibold, color: c.muted }}>{w}</Text>)}
        </View>
        {visible ? (
          <FlatList
            data={months}
            keyExtractor={(m) => m.key}
            extraData={draft}
            initialScrollIndex={startAt}
            getItemLayout={(_, i) => layout[i]}
            initialNumToRender={3}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}
            renderItem={({ item }) => (
              <Month year={item.year} month={item.month} cells={item.cells} cell={cell} from={draft.checkIn} to={draft.checkOut} min={today} max={max} onDay={onDay} c={c} />
            )}
          />
        ) : null}
        <View style={[s.calFoot, { borderTopColor: c.line, paddingBottom: Math.max(14, insets.bottom + 4) }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text }} numberOfLines={1}>
              {draft.checkIn ? `${fmtDay(draft.checkIn)}${draft.checkOut ? ` – ${fmtDay(draft.checkOut)}` : ''}` : 'Pick check-in'}
            </Text>
            <Text style={{ fontSize: 12.5, color: c.muted, marginTop: 1 }}>{nights ? nightsLabel(nights) : 'Up to 30 nights'}</Text>
          </View>
          <PrimaryButton
            title="Done"
            disabled={!nights}
            onPress={() => { onDone({ checkIn: draft.checkIn!, checkOut: draft.checkOut! }); onClose(); }}
          />
        </View>
      </View>
    </Modal>
  );
}

// ---- rooms and guests ---------------------------------------------------------------

function Stepper({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const c = useHotelColors();
  const Btn = ({ icon, to, name }: { icon: IconName; to: number; name: string }) => {
    const off = to < min || to > max;
    return (
      <Pressable onPress={() => onChange(to)} disabled={off} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${name} ${label.toLowerCase()}`} accessibilityState={{ disabled: off }} style={[s.step, { borderColor: c.line, opacity: off ? 0.35 : 1 }]}>
        <Ionicons name={icon} size={18} color={c.text} />
      </Pressable>
    );
  };
  return (
    <View style={s.stepRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: c.text }}>{label}</Text>
        {!!hint && <Text style={{ fontSize: 12.5, color: c.muted, marginTop: 1 }}>{hint}</Text>}
      </View>
      <Btn icon="remove" to={value - 1} name={/age$/.test(label) ? 'Lower' : 'Fewer'} />
      <Text style={{ width: 30, textAlign: 'center', fontSize: 16, fontFamily: fonts.bold, color: c.text }} accessibilityLiveRegion="polite">{value}</Text>
      <Btn icon="add" to={value + 1} name={/age$/.test(label) ? 'Raise' : 'More'} />
    </View>
  );
}

export function RoomsSheet({ visible, rooms, onClose, onDone }: { visible: boolean; rooms: Party[]; onClose: () => void; onDone: (r: Party[]) => void }) {
  const c = useHotelColors();
  const [draft, setDraft] = useState<Party[]>(rooms);
  const was = useRef(false);
  useEffect(() => {
    if (visible && !was.current) setDraft(rooms);
    was.current = visible;
  }, [visible, rooms]);
  const set = (i: number, patch: Partial<Party>) => setDraft((d) => d.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Rooms and guests"
      footer={<PrimaryButton title={`Done · ${guestsLabel(draft)}`} onPress={() => { onDone(draft); onClose(); }} />}
    >
      {draft.map((r, i) => (
        <View key={i} style={i ? [s.roomNext, { borderTopColor: c.line }] : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 16, fontFamily: fonts.extrabold, color: c.text }}>Room {i + 1}</Text>
            {draft.length > 1 ? (
              <Pressable onPress={() => setDraft((d) => d.filter((_, j) => j !== i))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove room ${i + 1}`}>
                <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: c.muted }}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
          <Stepper label="Adults" hint="13 years and over" value={r.adults} min={1} max={MAX_ADULTS} onChange={(adults) => set(i, { adults })} />
          <Stepper
            label="Children"
            hint={`0–${MAX_CHILD_AGE} years`}
            value={r.childAges.length}
            min={0}
            max={MAX_CHILDREN}
            onChange={(n) => set(i, { childAges: n > r.childAges.length ? [...r.childAges, 5] : r.childAges.slice(0, n) })}
          />
          {r.childAges.map((age, k) => (
            <Stepper
              key={k}
              label={`Child ${k + 1}'s age`}
              hint={age === 0 ? 'Under 1' : 'At check-in'}
              value={age}
              min={0}
              max={MAX_CHILD_AGE}
              onChange={(a) => set(i, { childAges: r.childAges.map((x, m) => (m === k ? a : x)) })}
            />
          ))}
        </View>
      ))}
      {draft.length < MAX_ROOMS ? (
        <Pressable onPress={() => setDraft((d) => [...d, { adults: 2, childAges: [] }])} accessibilityRole="button" style={[s.addRoom, { borderColor: c.line }]}>
          <Ionicons name="add" size={18} color={c.text} />
          <Text style={{ fontSize: 14.5, fontFamily: fonts.bold, color: c.text }}>Add a room</Text>
        </Pressable>
      ) : (
        <Text style={{ fontSize: 13, color: c.muted, marginTop: 14 }}>Six rooms is the most you can book at once here.</Text>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12, minHeight: 58 },
  label: { fontSize: 12 },
  value: { fontSize: 15.5, fontFamily: fonts.bold, marginTop: 2 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 33 },
  month: { height: MONTH_HEAD, paddingTop: 18, fontSize: 16, fontFamily: fonts.bold },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  band: { position: 'absolute', top: 3, bottom: 3 },
  day: { alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 15, fontFamily: fonts.semibold },
  calHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  week: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  calFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11 },
  step: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  roomNext: { marginTop: 12, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth },
  addRoom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, minHeight: 48, marginTop: 14 },
});

// Sort and filter for hotel results. Choices apply when "Show hotels" is
// tapped. The last two groups need TBO's hotels: we hold no facility list for
// partner rates, so with partner hotels only they'd always come up empty.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { AMENITIES, PILGRIM, PRICE_BANDS, activeFilters, emptyFilters, sortsFor, type HotelFilters } from '../../lib/hotels';
import { Chip, PrimaryButton, Sheet, useHotelColors } from './HotelBits';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useHotelColors();
  return (
    <View style={{ marginBottom: 22 }}>
      <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text, marginBottom: 10 }} accessibilityRole="header">{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function FilterSheet({ visible, value, near, tboOn, onClose, onApply }: {
  visible: boolean; value: HotelFilters; near?: string | null; tboOn: boolean; onClose: () => void; onApply: (f: HotelFilters) => void;
}) {
  const c = useHotelColors();
  const [f, setF] = useState(value);
  useEffect(() => { if (visible) setF(value); }, [visible, value]);
  const set = (patch: Partial<HotelFilters>) => setF((x) => ({ ...x, ...patch }));

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Sort and filter"
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Pressable onPress={() => setF(emptyFilters(near))} hitSlop={10} accessibilityRole="button" disabled={!activeFilters(f)}>
            <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: activeFilters(f) ? c.text : c.textTertiary }}>Clear</Text>
          </Pressable>
          <PrimaryButton title="Show hotels" style={{ flex: 1 }} onPress={() => { onApply(f); onClose(); }} />
        </View>
      }
    >
      <View style={{ marginBottom: 18 }}>
        <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: c.text, marginBottom: 4 }} accessibilityRole="header">Sort by</Text>
        {sortsFor(near).map((o) => {
          const on = f.sort === o.key;
          return (
            <Pressable key={o.key} onPress={() => set({ sort: o.key })} accessibilityRole="radio" accessibilityState={{ checked: on }} style={s.sort}>
              <Text style={{ flex: 1, fontSize: 15, color: c.text, fontFamily: on ? fonts.bold : fonts.medium }}>{o.label}</Text>
              <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? c.text : c.textTertiary} />
            </Pressable>
          );
        })}
      </View>
      <Group title="Price a night">
        {PRICE_BANDS.map((b) => <Chip key={b.key} label={b.label} on={f.price === b.key} onPress={() => set({ price: f.price === b.key ? '' : b.key })} />)}
      </Group>
      <Group title="Stars">
        {[5, 4, 3, 2, 1].map((n) => <Chip key={n} label={`${n} star${n > 1 ? 's' : ''}`} on={f.stars.includes(n)} onPress={() => set({ stars: flip(f.stars, n) })} />)}
      </Group>
      <Group title="Meals">
        <Chip label="Breakfast included" on={f.breakfast} onPress={() => set({ breakfast: !f.breakfast })} />
      </Group>
      <Group title="For older guests and pilgrims">
        {PILGRIM.map((p) => <Chip key={p.key} label={p.label} on={f[p.key]} onPress={() => set({ [p.key]: !f[p.key] } as Partial<HotelFilters>)} />)}
      </Group>
      {tboOn ? (
        <>
          <Group title="Cancellation">
            <Chip label="Free cancellation" on={f.refundable} onPress={() => set({ refundable: !f.refundable })} />
          </Group>
          <Group title="The hotel has">
            {AMENITIES.map((a) => <Chip key={a.key} label={a.label} on={f.amen.includes(a.key)} onPress={() => set({ amen: flip(f.amen, a.key) })} />)}
          </Group>
        </>
      ) : null}
    </Sheet>
  );
}

const s = StyleSheet.create({
  sort: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, minHeight: 44 },
});

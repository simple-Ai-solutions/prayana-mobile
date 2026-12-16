// "Where": a full-height list to pick a city, an area, a landmark or a hotel
// from. Typing asks Google (through our server); picking asks which of TBO's
// cities the place is in and, for a spot inside a city, remembers where it is
// so its hotels list nearest first. When Google can't answer, TBO's own city
// list stands in, and any name can be searched as typed.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { hotelBookingAPI } from '@prayana/shared-services';
import { startPlaces } from '../../lib/hotels';
import { useHotelColors, type IconName } from './HotelBits';

export type PickedPlace = { cityCode: string; cityName: string; place: string | null; near: string | null };

type Row = { key: string; name: string; detail?: string | null; icon: IconName; placeId?: string; code?: string; free?: boolean };

const KIND_ICON: Record<string, IconName> = {
  city: 'business-outline', area: 'location-outline', landmark: 'flag-outline', hotel: 'bed-outline', airport: 'airplane-outline', station: 'train-outline',
};
/** One typing session: Google counts the keystrokes and the pick as one lookup. */
const newSession = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;

export function PlacePicker({ visible, onClose, onPick, tboOn }: { visible: boolean; onClose: () => void; onPick: (p: PickedPlace) => void; tboOn: boolean }) {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const session = useRef<string | null>(null);
  const q = text.trim();

  useEffect(() => {
    if (!visible) return;
    setText('');
    setResolving(null);
    session.current = null;
  }, [visible]);

  useEffect(() => {
    if (!visible || q.length < 2) {
      setRows([]);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      session.current = session.current || newSession();
      const typed: Row = { key: `typed:${q}`, name: q, detail: 'Search this name', icon: 'search-outline', free: true };
      let list: Row[] = [];
      try {
        const r: any = await hotelBookingAPI.places(q, { session: session.current });
        list = (r?.data || []).map((p: any) => ({ key: `g:${p.placeId}`, placeId: p.placeId, name: p.name, detail: p.detail, icon: KIND_ICON[p.kind] || 'location-outline' }));
      } catch { /* TBO's list below */ }
      if (!list.length && tboOn) {
        try {
          const r: any = await hotelBookingAPI.cities(q);
          list = (r?.data || []).map((p: any) => ({ key: `c:${p.code}`, code: p.code, name: p.name, detail: [p.region, p.country].filter(Boolean).join(', '), icon: 'business-outline' }));
        } catch { /* the typed name still works */ }
      }
      if (!alive) return;
      setRows(q.length >= 3 && !list.some((x) => x.name.toLowerCase() === q.toLowerCase()) ? [...list, typed] : list);
      setLoading(false);
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q, visible, tboOn]);

  const done = (p: PickedPlace) => {
    Keyboard.dismiss();
    onPick(p);
    onClose();
  };
  const pick = async (r: Row) => {
    if (!r.placeId) return done({ cityCode: r.code || '', cityName: r.name, place: null, near: null });
    setResolving(r.key);
    try {
      const res: any = await hotelBookingAPI.place(r.placeId, { session: session.current || undefined, name: r.name });
      const d = res?.data;
      if (d) {
        const near = d.near && Number.isFinite(d.lat) && Number.isFinite(d.lng) ? `${d.lat.toFixed(5)},${d.lng.toFixed(5)}` : null;
        return done({ cityCode: d.city?.code || '', cityName: d.city?.name || d.stayPlace || r.name, place: near ? r.name : null, near });
      }
    } catch { /* search by the name */ }
    return done({ cityCode: '', cityName: r.name, place: null, near: null });
  };

  const start: Row[] = startPlaces(tboOn).map((p) => ({ key: `s:${p.name}`, code: p.code, name: p.name, detail: p.note, icon: 'business-outline' }));
  const data = q.length >= 2 ? rows : start;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.page, paddingTop: insets.top + 8 }}>
        <View style={s.bar}>
          <View style={[s.field, { backgroundColor: c.card, borderColor: c.line }]}>
            <Ionicons name="search" size={18} color={c.textSecondary} />
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              autoCorrect={false}
              returnKeyType="search"
              placeholder="City, area, landmark or hotel"
              placeholderTextColor={c.muted}
              style={[s.input, { color: c.text }]}
              accessibilityLabel="Where are you going?"
              onSubmitEditing={() => { if (rows[0]) pick(rows[0]); }}
            />
            {loading ? <ActivityIndicator size="small" color={c.textSecondary} /> : text ? (
              <Pressable onPress={() => setText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear"><Ionicons name="close-circle" size={18} color={c.muted} /></Pressable>
            ) : null}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button"><Text style={{ fontSize: 15, fontFamily: fonts.semibold, color: c.text }}>Cancel</Text></Pressable>
        </View>
        <FlatList
          data={data}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={q.length < 2 ? <Text style={[s.head, { color: c.muted }]}>Popular places</Text> : null}
          ListEmptyComponent={q.length >= 2 && !loading ? <Text style={[s.head, { color: c.muted }]}>No places found. Try another spelling.</Text> : null}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => pick(item)}
              disabled={!!resolving}
              accessibilityRole="button"
              style={({ pressed }) => [s.row, { borderBottomColor: c.line, backgroundColor: pressed ? c.soft : 'transparent' }]}
            >
              <View style={[s.icon, { backgroundColor: c.soft }]}><Ionicons name={item.icon} size={18} color={c.text} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15.5, fontFamily: fonts.semibold, color: c.text }} numberOfLines={1}>{item.free ? `“${item.name}”` : item.name}</Text>
                {!!item.detail && <Text style={{ fontSize: 13, color: c.muted, marginTop: 1 }} numberOfLines={1}>{item.detail}</Text>}
              </View>
              {resolving === item.key ? <ActivityIndicator size="small" color={c.textSecondary} /> : null}
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, minHeight: 48 },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  head: { fontSize: 13, fontFamily: fonts.semibold, paddingHorizontal: 20, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

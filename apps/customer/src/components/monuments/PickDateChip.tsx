// "Pick date" chip for the monument ticket picker: opens the native calendar
// (Android dialog, iOS sheet with Done), like components/common/DateField but
// drawn as a chip beside the next-7-days chips. Value is "YYYY-MM-DD".
import React, { useState } from 'react';
import { View, Text, StyleSheet, Platform, Modal, Pressable, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme, fonts } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';

const toISO = (d: Date) => `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
const parseISO = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

type Props = {
  /** The chosen day when it isn't one of the quick chips, else null. */
  value: string | null;
  /** Label for `value` ("Mon, 21 Dec"). */
  valueLabel?: string;
  minimumDay: string;
  maximumDay?: string;
  onPick: (day: string) => void;
};

export function PickDateChip({ value, valueLabel, minimumDay, maximumDay, onPick }: Props) {
  const { themeColors, isDarkMode } = useTheme();
  const bk = bookColors(isDarkMode);
  const [open, setOpen] = useState(false);
  const min = parseISO(minimumDay) || new Date();
  const max = maximumDay ? parseISO(maximumDay) || undefined : undefined;
  const [draft, setDraft] = useState<Date>(() => parseISO(value || '') || min);
  const on = !!value;

  const picker = (
    <DateTimePicker
      value={draft}
      mode="date"
      display={Platform.OS === 'ios' ? 'inline' : 'default'}
      themeVariant={isDarkMode ? 'dark' : 'light'}
      minimumDate={min}
      maximumDate={max}
      onChange={(event, picked) => {
        if (Platform.OS === 'android') {
          setOpen(false);
          if (event.type === 'set' && picked) onPick(toISO(picked));
          return;
        }
        if (picked) setDraft(picked);
      }}
    />
  );

  return (
    <>
      <Pressable
        onPress={() => {
          setDraft(parseISO(value || '') || min);
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={on ? `Visit date ${valueLabel}. Change date` : 'Pick another date'}
        style={[
          s.chip,
          // A picked day looks like the other chosen chips: solid and filled
          on
            ? { borderColor: bk.border, backgroundColor: bk.bg, borderStyle: 'solid' as const }
            : { borderColor: themeColors.border, backgroundColor: 'transparent' },
        ]}
      >
        <Ionicons name="calendar-outline" size={16} color={on ? bk.fg : themeColors.textSecondary} />
        <Text style={[s.text, { color: on ? bk.fg : themeColors.textSecondary }]} numberOfLines={2}>
          {on ? valueLabel : 'Pick\ndate'}
        </Text>
      </Pressable>

      {open && Platform.OS === 'android' && picker}

      {Platform.OS === 'ios' && (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <View style={s.backdrop}>
            <View style={[s.sheet, { backgroundColor: isDarkMode ? '#1C1C1E' : '#FFFFFF' }]}>
              <View style={[s.bar, { borderBottomColor: themeColors.border }]}>
                <TouchableOpacity onPress={() => setOpen(false)} accessibilityRole="button">
                  <Text style={[s.barBtn, { color: themeColors.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <Text style={[s.barTitle, { color: themeColors.text }]}>Visit date</Text>
                <TouchableOpacity
                  onPress={() => {
                    onPick(toISO(draft));
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={[s.barBtn, { color: themeColors.text, fontFamily: fonts.bold }]}>Done</Text>
                </TouchableOpacity>
              </View>
              {picker}
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const s = StyleSheet.create({
  chip: {
    width: 70, height: 64, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4,
  },
  text: { fontSize: 12, lineHeight: 15, fontFamily: fonts.semibold, textAlign: 'center' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 28 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  barTitle: { fontSize: 15, fontFamily: fonts.bold },
  barBtn: { fontSize: 16 },
});

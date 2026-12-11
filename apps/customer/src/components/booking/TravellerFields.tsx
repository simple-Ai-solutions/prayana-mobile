// The parts of a traveller card on the activity booking screen, as on the
// website's trek checkout (components/activities/ParticipantDetailsForm.jsx):
// the "I'm one of the travellers" tick, and gender, government ID and food
// for one traveller, each shown only when the trip asks for it
// (lib/travellerRules.ts). Picked chips use the app's Book colour.
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TextInput, useTheme } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';
import { DIETS, GENDERS, GOVT_IDS, Traveller, TravellerFields as Fields } from '../../lib/travellerRules';

type ChipProps = { label: string; on: boolean; onPress: () => void };

function Chip({ label, on, onPress }: ChipProps) {
  const { themeColors: t, isDarkMode } = useTheme();
  const bk = bookColors(!!isDarkMode);
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on ? { backgroundColor: bk.bg, borderColor: bk.border } : { borderColor: t.border, backgroundColor: t.card }]}
    >
      <Text style={[styles.chipText, { color: on ? bk.fg : t.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  const { themeColors: t } = useTheme();
  return <Text style={[styles.label, { color: t.textSecondary }]}>{children}</Text>;
}

/** "I'm one of the travellers (Name)": traveller 1 is the person booking unless they untick it. */
export function BookerTravelsRow({ value, onChange, name }: { value: boolean; onChange: (v: boolean) => void; name?: string }) {
  const { themeColors: t, isDarkMode } = useTheme();
  const bk = bookColors(!!isDarkMode);
  return (
    <TouchableOpacity
      onPress={() => onChange(!value)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      style={styles.checkRow}
      hitSlop={{ top: 6, bottom: 6 }}
    >
      <Ionicons name={value ? 'checkbox' : 'square-outline'} size={22} color={value ? bk.ink : t.textTertiary} />
      <Text style={[styles.checkText, { color: t.text }]}>
        I&apos;m one of the travellers
        {value && name?.trim() ? <Text style={{ color: t.textTertiary }}>{`  (${name.trim()})`}</Text> : null}
      </Text>
    </TouchableOpacity>
  );
}

/** Gender, government ID and food for one traveller, as the trip needs. */
export function TravellerExtraFields({
  fields,
  adult,
  person,
  onChange,
}: {
  fields: Fields;
  adult: boolean;
  person: Traveller | undefined;
  onChange: (patch: Partial<Traveller>) => void;
}) {
  const p = person || { name: '', age: '' };
  return (
    <View>
      {fields.gender && adult && (
        <View style={styles.block}>
          <Label>Gender</Label>
          <View style={styles.chips}>
            {GENDERS.map((g) => (
              <Chip key={g.value} label={g.label} on={p.gender === g.value} onPress={() => onChange({ gender: g.value })} />
            ))}
          </View>
        </View>
      )}

      {fields.govtId && adult && (
        <View style={styles.block}>
          <Label>Government ID (for the permit)</Label>
          <View style={styles.chips}>
            {GOVT_IDS.map((g) => (
              <Chip key={g.value} label={g.label} on={p.govtIdType === g.value} onPress={() => onChange({ govtIdType: g.value })} />
            ))}
          </View>
          {p.govtIdType ? (
            <View style={{ marginTop: 10 }}>
              <TextInput
                label={`${GOVT_IDS.find((g) => g.value === p.govtIdType)?.label} number`}
                placeholder={p.govtIdType === 'pan' ? 'ABCDE1234F' : 'As on the ID'}
                value={p.govtIdNumber || ''}
                onChangeText={(v: string) => onChange({ govtIdNumber: v.toUpperCase().replace(/\s+/g, '').slice(0, 20) })}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            </View>
          ) : null}
        </View>
      )}

      {fields.diet && (
        <View style={styles.block}>
          <Label>Food (optional)</Label>
          <View style={styles.chips}>
            {DIETS.map((d) => {
              const on = (p.diet || []).includes(d);
              return (
                <Chip
                  key={d}
                  label={d}
                  on={on}
                  onPress={() => onChange({ diet: on ? (p.diet || []).filter((x) => x !== d) : [...(p.diet || []), d] })}
                />
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  chipText: { fontSize: 13.5, fontWeight: '600' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, marginBottom: 8 },
  checkText: { fontSize: 14.5, fontWeight: '600', flexShrink: 1 },
});

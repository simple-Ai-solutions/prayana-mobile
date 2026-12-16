// One text field on the hotel forms: its name, what was typed, and either
// what's wrong or a hint. Says which field it is to a screen reader.
import React, { forwardRef } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { fonts } from '@prayana/shared-ui';
import { useHotelColors } from './HotelBits';

type Props = TextInputProps & { label: string; error?: string | null; hint?: string | null; wrap?: StyleProp<ViewStyle> };

export const Field = forwardRef<TextInput, Props>(function Field({ label, error, hint, wrap, style, multiline, ...rest }, ref) {
  const c = useHotelColors();
  return (
    <View style={wrap}>
      <Text style={[s.label, { color: c.textSecondary }]}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={error ? `${label}. ${error}` : label}
        placeholderTextColor={c.textTertiary}
        multiline={multiline}
        style={[s.input, { color: c.text, backgroundColor: c.field, borderColor: error ? c.bad : c.fieldBorder }, multiline && { minHeight: 76, paddingTop: 11, textAlignVertical: 'top' }, style]}
        {...rest}
      />
      {error ? <Text style={[s.note, { color: c.bad }]}>{error}</Text> : hint ? <Text style={[s.note, { color: c.muted }]}>{hint}</Text> : null}
    </View>
  );
});

const s = StyleSheet.create({
  label: { fontSize: 13, fontFamily: fonts.semibold, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 13, fontSize: 16 },
  note: { fontSize: 12.5, lineHeight: 17, marginTop: 5 },
});

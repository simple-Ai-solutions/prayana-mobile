// The torn edge of a boarding-pass card: a dashed tear line with a round
// notch cut into each side. Sits between a card's photo and its stub.
//
// The notches are circles in the PAGE colour, half outside the card; the card
// clips them (overflow: 'hidden'), so they read as bites out of the edge.
// The dashes are small views, not borderStyle: 'dashed', which iOS ignores on
// a single border side.
import React from 'react';
import { View, StyleSheet } from 'react-native';

const NOTCH = 18;
const DASHES = 14;

export function TicketTear({ pageColor, lineColor = 'rgba(17,24,39,0.14)', inset = 14 }: {
  /** The colour behind the card, so the notches look cut out. */
  pageColor: string;
  lineColor?: string;
  /** Space between the notches and the first/last dash. */
  inset?: number;
}) {
  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={[styles.notch, styles.left, { backgroundColor: pageColor }]} />
      <View style={[styles.dashes, { marginHorizontal: NOTCH / 2 + inset }]}>
        {Array.from({ length: DASHES }, (_, i) => (
          <View key={i} style={[styles.dash, { backgroundColor: lineColor }]} />
        ))}
      </View>
      <View style={[styles.notch, styles.right, { backgroundColor: pageColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: NOTCH, justifyContent: 'center' },
  notch: { position: 'absolute', top: 0, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2 },
  left: { left: -NOTCH / 2 },
  right: { right: -NOTCH / 2 },
  dashes: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dash: { width: 6, height: 2, borderRadius: 1 },
});

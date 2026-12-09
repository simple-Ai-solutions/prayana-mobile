// A monument ticket's entry QR: the seller's QR picture when it sends one, a QR
// drawn from the code when it sends text (as the web does with qrcode.react),
// or, for ASI's PDF e-tickets, a prompt to open the ticket.
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import type { PassKind } from '../../lib/monumentTicket';

export function TicketQR({ token, kind, size }: { token: string | null; kind: PassKind; size: number }) {
  if (token && kind === 'code') {
    return <QRCode value={token} size={size} color="#111827" backgroundColor="#FFFFFF" quietZone={0} ecl="M" />;
  }
  if (token && (kind === 'image' || kind === 'url')) {
    const uri = kind === 'url' ? token : token.startsWith('data:') ? token : `data:image/png;base64,${token}`;
    return <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="contain" accessibilityLabel="Entry QR code" />;
  }
  // PDF e-ticket (ASI) or nothing issued yet.
  return (
    <View style={[s.placeholder, { width: size, height: size }]}>
      <Ionicons name={kind === 'pdf' ? 'document-text-outline' : 'qr-code-outline'} size={Math.round(size * 0.3)} color="#6B7280" />
      <Text style={s.placeholderText}>{kind === 'pdf' ? 'Open e-ticket' : 'QR pending'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  placeholderText: { fontSize: 11.5, color: '#6B7280', fontFamily: fonts.semibold, textAlign: 'center' },
});

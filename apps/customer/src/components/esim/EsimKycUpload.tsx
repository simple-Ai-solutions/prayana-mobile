// Passport photos for a Matrix eSIM, sent AFTER payment.
//
// The server only accepts KYC once the eSIM has been issued ("Order must be
// fulfilled before uploading KYC"), and expects the files as passportF (photo
// page, required) and passportB (back page, optional). The old checkout tried
// to send one photo before payment under a field name the server doesn't read,
// so it never arrived — and the order screen only said "KYC required" with no
// way to send it.
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { useTheme } from '@prayana/shared-ui';
import { esimAPI } from '@prayana/shared-services';
import type { EsimKyc } from '../../lib/esimOrder';

type Side = 'front' | 'back';

export function EsimKycUpload({ orderId, kyc, issued, onDone }: {
  orderId: string;
  kyc?: EsimKyc;
  /** The eSIM exists (status active / pending_kyc / completed). */
  issued: boolean;
  onDone: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const [front, setFront] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!kyc?.required || kyc.status === 'approved' || kyc.status === 'not_required') return null;

  const amber = { fg: '#92400E', bg: isDarkMode ? 'rgba(245,158,11,0.12)' : '#FFFBEB', line: isDarkMode ? 'rgba(245,158,11,0.3)' : '#FDE68A' };

  if (kyc.status === 'submitted') {
    return (
      <View style={[s.card, { backgroundColor: amber.bg, borderColor: amber.line }]}>
        <View style={s.head}>
          <Ionicons name="time-outline" size={20} color={amber.fg} />
          <View style={{ flex: 1 }}>
            <Text style={[s.title, { color: themeColors.text }]}>Passport sent · being checked</Text>
            <Text style={[s.sub, { color: themeColors.textSecondary }]}>Usually a few hours. We'll let you know when it's approved.</Text>
          </View>
        </View>
      </View>
    );
  }

  const pick = async (side: Side) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Toast.show({ type: 'error', text1: 'Photo access needed', text2: 'Allow photos to add your passport.' });
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    const uri = !res.canceled ? res.assets?.[0]?.uri : null;
    if (uri) {
      (side === 'front' ? setFront : setBack)(uri);
      Haptics.selectionAsync();
    }
  };

  const send = async () => {
    if (!front || busy) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('passportF', { uri: front, name: 'passport-front.jpg', type: 'image/jpeg' } as any);
      if (back) fd.append('passportB', { uri: back, name: 'passport-back.jpg', type: 'image/jpeg' } as any);
      const res: any = await esimAPI.uploadKYC(orderId, fd);
      if (res?.success === false) throw new Error(res?.message || 'Upload failed');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({ type: 'success', text1: 'Passport sent', text2: "We'll tell you when it's approved." });
      onDone();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: "Couldn't send your passport", text2: e?.data?.message || e?.message || 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const rejected = kyc.status === 'rejected';

  return (
    <View style={[s.card, { backgroundColor: amber.bg, borderColor: amber.line }]}>
      <View style={s.head}>
        <Ionicons name="id-card-outline" size={20} color={amber.fg} />
        <View style={{ flex: 1 }}>
          <Text style={[s.title, { color: themeColors.text }]}>
            {rejected ? 'Passport photos not accepted' : 'Add your passport to switch it on'}
          </Text>
          <Text style={[s.sub, { color: themeColors.textSecondary }]}>
            {!issued
              ? "You can add it as soon as your eSIM is ready (usually a minute)."
              : rejected
                ? 'Please send clear photos where every corner and line is readable.'
                : "This country's network needs it by law before the eSIM works."}
          </Text>
        </View>
      </View>

      {issued ? (
        <>
          <View style={s.slots}>
            <Slot label="Photo page" required uri={front} onPress={() => pick('front')} />
            <Slot label="Back page" uri={back} onPress={() => pick('back')} />
          </View>
          <Pressable onPress={send} disabled={!front || busy} accessibilityRole="button"
            style={[s.btn, { opacity: !front || busy ? 0.5 : 1 }]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Send passport</Text>}
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

function Slot({ label, uri, required, onPress }: { label: string; uri: string | null; required?: boolean; onPress: () => void }) {
  const { themeColors, isDarkMode } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Choose ${label} photo`}
      style={[s.slot, { borderColor: isDarkMode ? 'rgba(255,255,255,0.2)' : '#D6B160', backgroundColor: themeColors.surface }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
        <>
          <Ionicons name="camera-outline" size={22} color="#B45309" />
          <Text style={[s.slotText, { color: themeColors.text }]}>{label}</Text>
          <Text style={[s.slotSub, { color: themeColors.textTertiary }]}>{required ? 'Required' : 'Optional'}</Text>
        </>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  head: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  title: { fontSize: 15, fontWeight: '800' },
  sub: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  slots: { flexDirection: 'row', gap: 10 },
  slot: { flex: 1, height: 96, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 2 },
  slotText: { fontSize: 13, fontWeight: '700' },
  slotSub: { fontSize: 11 },
  btn: { minHeight: 48, borderRadius: 999, backgroundColor: '#B45309', alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});

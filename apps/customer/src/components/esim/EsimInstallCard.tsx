// "Install it now" — the first thing on a paid eSIM order.
//
// The server's installUrl is the LPA activation string (LPA:1$smdp$code), not a
// link. Apple (iOS 17.4+) and Google publish universal links that take that
// string and open the phone's own "Add eSIM" screen with everything filled in,
// so one tap replaces scanning a QR with a second phone. Where the link doesn't
// open, the QR code and manual codes below it still work.
import React from 'react';
import { View, Text, StyleSheet, Pressable, Linking, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useTheme } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';

export function lpaOf(e: { installUrl?: string | null; smdpAddress?: string | null; activationCode?: string | null }): string | null {
  if (e.installUrl && /^LPA:/i.test(e.installUrl)) return e.installUrl;
  if (e.smdpAddress && e.activationCode) return `LPA:1$${e.smdpAddress}$${e.activationCode}`;
  return null;
}

export function oneTapInstallUrl(lpa: string): string {
  const host = Platform.OS === 'ios' ? 'esimsetup.apple.com' : 'esimsetup.android.com';
  return `https://${host}/esim_qrcode_provisioning?carddata=${encodeURIComponent(lpa)}`;
}

export function EsimInstallCard({ lpa, ready, installed }: {
  lpa: string | null;
  /** The provider has issued the eSIM (QR / codes exist). */
  ready: boolean;
  installed?: boolean;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const line = isDarkMode ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.06)';
  const bk = bookColors(isDarkMode);

  const install = async () => {
    if (!lpa) return;
    try {
      await Linking.openURL(oneTapInstallUrl(lpa));
    } catch {
      Toast.show({ type: 'info', text1: "This phone can't install from a link", text2: 'Scan the QR code below from Settings → Add eSIM.' });
    }
  };

  if (!ready) {
    return (
      <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: line }]}>
        <View style={s.row}>
          <ActivityIndicator color={themeColors.text} />
          <View style={{ flex: 1 }}>
            <Text style={[s.title, { color: themeColors.text }]}>Creating your eSIM</Text>
            <Text style={[s.sub, { color: themeColors.textSecondary }]}>Usually under a minute. This page updates by itself.</Text>
          </View>
        </View>
      </View>
    );
  }

  if (installed) {
    return (
      <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: line }]}>
        <View style={s.row}>
          <View style={s.ok}><Ionicons name="checkmark" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.title, { color: themeColors.text }]}>Installed on your phone</Text>
            <Text style={[s.sub, { color: themeColors.textSecondary }]}>It connects when you land. Steps for landing are below.</Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[s.card, { backgroundColor: themeColors.surface, borderColor: line }]}>
      <View style={s.row}>
        <View style={[s.icon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#E6F7EF' }]}>
          <Ionicons name="wifi" size={18} color={isDarkMode ? '#fff' : '#047857'} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.kicker, { color: isDarkMode ? '#6EE7B7' : '#047857' }]}>DO THIS NOW</Text>
          <Text style={[s.big, { color: themeColors.text }]}>Install while you're on Wi-Fi</Text>
        </View>
      </View>
      <Text style={[s.sub, { color: themeColors.textSecondary }]}>
        Do it before you fly. The plan's days start when it first connects at your destination.
      </Text>
      {lpa ? (
        <Pressable onPress={install} style={({ pressed }) => [s.btn, { backgroundColor: bk.bg }, pressed && { opacity: 0.88 }]} accessibilityRole="button">
          <Ionicons name="download-outline" size={18} color={bk.fg} />
          <Text style={[s.btnText, { color: bk.fg }]}>Install on this phone</Text>
        </Pressable>
      ) : null}
      <Text style={[s.hint, { color: themeColors.textTertiary }]}>
        Installing on another phone? Scan the QR code below with it.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, padding: 16, gap: 10,
    shadowColor: '#0f172a', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 10.5, fontWeight: '900', letterSpacing: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 15, fontWeight: '800' },
  big: { fontSize: 17, fontWeight: '800' },
  sub: { fontSize: 13, lineHeight: 18 },
  hint: { fontSize: 12, textAlign: 'center' },
  ok: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 999, marginTop: 2 },
  btnText: { fontSize: 16, fontWeight: '800' },
});

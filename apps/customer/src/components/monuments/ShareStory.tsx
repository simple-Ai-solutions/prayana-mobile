// "I'm going to the Taj Mahal": a story-sized card (1080 × 1920) to post after
// booking, like the web's components/monuments/ShareStory.jsx — the monument's
// photo, its name in the poster font, the visit day. It never carries the
// entry QR: whoever has the QR can walk in on that ticket, and stories are
// public. Drawn as a view, saved as a PNG (react-native-view-shot) and handed
// to the share sheet (Instagram, WhatsApp…).
import React, { useRef, useState } from 'react';
import { Modal, View, Text, StyleSheet, Pressable, ActivityIndicator, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import { fonts } from '@prayana/shared-ui';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Thu, 10 Dec" in India time. */
const dayText = (v?: string | null) => {
  if (!v) return null;
  const d = new Date(new Date(v).getTime() + 330 * 60 * 1000);
  return isNaN(d.getTime()) ? null : `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export function ShareStory({
  visible, onClose, monumentName, visitDate, people = 1, photo,
}: {
  visible: boolean;
  onClose: () => void;
  monumentName: string;
  visitDate?: string | null;
  people?: number;
  /** Our photo for the monument; a Commons 500px tile is asked for at 1280px. */
  photo?: string;
}) {
  const { width, height } = useWindowDimensions();
  const card = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const [photoReady, setPhotoReady] = useState(!photo);

  // The card on screen, 9:16, as big as fits above the buttons
  const cw = Math.min(width - 64, (height - 260) * (9 / 16), 360);
  const ch = cw * (16 / 9);
  const k = cw / 360; // everything is laid out for a 360-wide card
  const sharp = photo ? photo.replace(/\/500px-/, '/1280px-') : undefined;
  const name = (monumentName || 'Monument').toUpperCase();
  const nameSize = (name.length > 26 ? 40 : name.length > 16 ? 48 : 56) * k;
  const day = dayText(visitDate);

  const share = async () => {
    if (!card.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, width: 1080, height: 1920, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your story', UTI: 'public.png' });
      } else {
        Toast.show({ type: 'error', text1: "This phone can't share pictures" });
      }
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't make the picture. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.backdrop}>
        <Text style={s.title}>Share your story</Text>
        <Text style={s.sub}>No QR on it, so it's safe to post</Text>

        {/* The card that becomes the picture */}
        {/* Rounded on screen only: the picture itself is captured square */}
        <View style={{ width: cw, height: ch, borderRadius: 18 * k, overflow: 'hidden' }}>
        <View ref={card} collapsable={false} style={[s.card, { width: cw, height: ch }]}>
          {sharp ? (
            <Image source={{ uri: sharp }} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={() => setPhotoReady(true)} onError={() => setPhotoReady(true)} />
          ) : (
            <LinearGradient colors={['#FB923C', '#E61417']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0.92)']}
            locations={[0, 0.3, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={[s.pill, { top: 40 * k, left: 30 * k, paddingHorizontal: 12 * k, height: 30 * k, borderRadius: 15 * k }]}>
            <Text style={[s.pillText, { fontSize: 12.5 * k }]}>🎟️  TICKETS BOOKED</Text>
          </View>
          <View style={[s.bottom, { left: 30 * k, right: 30 * k, bottom: 34 * k }]}>
            <Text style={[s.crew, { fontSize: 17 * k }]}>{people > 1 ? "We're going to" : "I'm going to"}</Text>
            <Text style={[s.name, { fontSize: nameSize, lineHeight: nameSize * 1.02, marginTop: 4 * k }]} numberOfLines={3}>
              {name}
            </Text>
            {day ? <Text style={[s.day, { fontSize: 17 * k, marginTop: 10 * k }]}>{day}</Text> : null}
            <Text style={[s.foot, { fontSize: 12.5 * k, marginTop: 26 * k }]}>Skipped the queue with PrayanaAI</Text>
            <Text style={[s.site, { fontSize: 12.5 * k, marginTop: 4 * k }]}>prayanaai.com/monuments</Text>
          </View>
        </View>
        </View>

        <View style={[s.actions, { width: cw }]}>
          <Pressable onPress={onClose} style={[s.btn, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
            <Text style={[s.btnText, { color: '#fff' }]}>Close</Text>
          </Pressable>
          <Pressable
            onPress={share}
            disabled={busy || !photoReady}
            style={[s.btn, { flex: 1.4, backgroundColor: '#FFFFFF', opacity: busy || !photoReady ? 0.7 : 1 }]}
            accessibilityLabel="Share story picture"
          >
            {busy || !photoReady ? (
              <ActivityIndicator color="#111827" />
            ) : (
              <>
                <Ionicons name="share-social" size={18} color="#111827" />
                <Text style={[s.btnText, { color: '#111827' }]}>Share</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(3,7,18,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { color: '#fff', fontSize: 20, fontFamily: fonts.extrabold },
  sub: { color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 4, marginBottom: 16 },
  card: { overflow: 'hidden', backgroundColor: '#111827' },
  pill: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.95)', justifyContent: 'center' },
  pillText: { color: '#111827', fontFamily: fonts.extrabold, letterSpacing: 0.5 },
  bottom: { position: 'absolute' },
  crew: { color: 'rgba(255,255,255,0.92)', fontFamily: fonts.semibold },
  name: {
    color: '#FFE135', fontFamily: fonts.display,
    textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 },
  },
  day: { color: '#FDBA74', fontFamily: fonts.bold },
  foot: { color: 'rgba(255,255,255,0.75)', fontFamily: fonts.medium },
  site: { color: 'rgba(255,255,255,0.55)', fontFamily: fonts.medium },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  btn: { flex: 1, height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { fontSize: 15, fontFamily: fonts.bold },
});

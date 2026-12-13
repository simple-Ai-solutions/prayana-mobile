// Pieces of the holiday-package detail page: departure dates, the operator
// card, the "⋯" tools sheet, the share picture and the loading skeleton.
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Modal, ActivityIndicator, Animated, Dimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import { useTheme } from '@prayana/shared-ui';
import { PriceAlertButton, DownloadButton, LanguageButton } from './DetailActions';

const { width: SCREEN_W } = Dimensions.get('window');

export type Departure = { iso: string; day: string; mon: string; wk: string; left: number | null };

/** Open departures a booking can still make: past the operator's notice period. */
export function upcomingDepartures(pkg: any, limit = 8): Departure[] {
  if (pkg?.packageType !== 'fixed') return [];
  const notice = Number(pkg?.availability?.advanceBookingDays || 0);
  const first = new Date();
  first.setHours(0, 0, 0, 0);
  first.setDate(first.getDate() + notice);
  return ((pkg?.departures || []) as any[])
    .filter((d) => d?.startDate && ['open', 'filling_fast', undefined].includes(d?.status))
    .filter((d) => new Date(d.startDate).getTime() >= first.getTime())
    .map((d) => ({ d, left: Number(d.availableSlots ?? 0) - Number(d.bookedSlots ?? 0) }))
    .filter(({ d, left }) => !(Number(d.availableSlots) > 0) || left > 0)
    .sort((a, b) => +new Date(a.d.startDate) - +new Date(b.d.startDate))
    .slice(0, limit)
    .map(({ d, left }) => {
      const dt = new Date(d.startDate);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      return {
        iso,
        day: String(dt.getDate()),
        mon: dt.toLocaleDateString('en-IN', { month: 'short' }),
        wk: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
        // Only a real, low count is worth saying; never invented urgency.
        left: Number(d.availableSlots) > 0 && left <= 6 ? left : null,
      };
    });
}

/** "Next departures" — one tap picks the date checkout opens with. */
export function NextDates({ deps, picked, onPick }: {
  deps: Departure[]; picked: string | null; onPick: (iso: string | null) => void;
}) {
  const { themeColors } = useTheme();
  if (!deps.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.dates}>
      {deps.map((d) => {
        const on = picked === d.iso;
        return (
          <Pressable
            key={d.iso}
            onPress={() => onPick(on ? null : d.iso)}
            style={({ pressed }) => [
              s.date,
              { backgroundColor: on ? themeColors.text : themeColors.surface, borderColor: on ? themeColors.text : themeColors.border },
              pressed && { opacity: 0.75 },
            ]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${d.wk} ${d.day} ${d.mon}${d.left ? `, ${d.left} seats left` : ''}`}
          >
            <Text style={[s.dateWk, { color: on ? themeColors.surface : themeColors.textSecondary }]}>{d.wk}</Text>
            <Text style={[s.dateDay, { color: on ? themeColors.surface : themeColors.text }]}>{d.day}</Text>
            <Text style={[s.dateMon, { color: on ? themeColors.surface : themeColors.textSecondary }]}>{d.mon}</Text>
            {d.left ? (
              <View style={[s.leftPill, on && { backgroundColor: '#fff' }]}>
                <Text style={s.leftText}>{d.left} left</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Who runs the trip — only what the package actually says. */
export function OperatorCard({ pkg, onWhatsApp }: { pkg: any; onWhatsApp: () => void }) {
  const { themeColors } = useTheme();
  const b = pkg?.primaryBusiness || {};
  const name = b.businessName || b.name;
  if (!name) return null;
  const ours = !!b.isPrayanaOperated || !!pkg?.isCuratedByPrayana;
  const verified = b.verificationStatus === 'approved';
  const story = pkg?.vendorStory?.headline || pkg?.vendorStory?.narrative;
  const initials = String(name).split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={[s.op, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
      <View style={s.opTop}>
        {b.logo || b.logoUrl ? (
          <Image source={{ uri: b.logo || b.logoUrl }} style={s.opLogo} contentFit="cover" />
        ) : (
          <LinearGradient colors={['#111827', '#374151']} style={s.opLogo}>
            <Text style={s.opInit}>{initials}</Text>
          </LinearGradient>
        )}
        <View style={{ flex: 1 }}>
          <Text style={[s.opLabel, { color: themeColors.textSecondary }]}>Your trip is run by</Text>
          <View style={s.opNameRow}>
            <Text style={[s.opName, { color: themeColors.text }]} numberOfLines={1}>{name}</Text>
            {ours || verified ? <Ionicons name="checkmark-circle" size={16} color="#059669" /> : null}
          </View>
        </View>
      </View>
      <View style={s.opFacts}>
        {ours ? <Fact icon="shield-checkmark-outline" text="Planned and run by Prayana" /> : null}
        {verified && !ours ? <Fact icon="shield-checkmark-outline" text="Verified operator" /> : null}
        <Fact icon="headset-outline" text="Help on WhatsApp before and during the trip" />
        <Fact icon="lock-closed-outline" text="Secure payment · booking confirmed by email" />
      </View>
      {story ? (
        <Text style={[s.opStory, { color: themeColors.textSecondary }]} numberOfLines={3}>{story}</Text>
      ) : null}
      <Pressable
        onPress={onWhatsApp}
        style={({ pressed }) => [s.opBtn, { borderColor: themeColors.border }, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        <Ionicons name="logo-whatsapp" size={17} color="#16A34A" />
        <Text style={[s.opBtnText, { color: themeColors.text }]}>Ask a question</Text>
      </Pressable>
    </View>
  );
}

function Fact({ icon, text }: { icon: string; text: string }) {
  const { themeColors } = useTheme();
  return (
    <View style={s.fact}>
      <Ionicons name={icon as any} size={15} color={themeColors.textSecondary} />
      <Text style={[s.factText, { color: themeColors.text }]}>{text}</Text>
    </View>
  );
}

/** The "⋯" sheet: share as a picture, price alert, PDF itinerary, language. */
export function MoreSheet({ visible, onClose, pkg, variant, price, onShareCard, onShareLink, onTranslated, compared, compareCount, onCompare, onOpenCompare }: {
  visible: boolean; onClose: () => void; pkg: any; variant?: any; price: number;
  onShareCard: () => void; onShareLink: () => void; onTranslated: (data: any | null) => void;
  compared: boolean; compareCount: number; onCompare: () => void; onOpenCompare: () => void;
}) {
  const { themeColors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { backgroundColor: themeColors.surface }]}>
        <View style={s.handle} />
        <Text style={[s.sheetTitle, { color: themeColors.text }]}>More options</Text>
        <SheetRow icon="image-outline" title="Share as a picture" sub="Photo, price and dates — great for WhatsApp" onPress={() => { onClose(); setTimeout(onShareCard, 250); }} />
        <SheetRow icon="link-outline" title="Share link" sub="Send the trip page" onPress={() => { onClose(); onShareLink(); }} />
        <SheetRow
          icon={compared ? 'checkmark-done-outline' : 'git-compare-outline'}
          title={compared ? 'Remove from compare' : 'Add to compare'}
          sub={compareCount > 0 ? `${compareCount} of 3 trips picked` : 'Put up to 3 trips side by side'}
          onPress={onCompare}
        />
        {compared && compareCount >= 2 ? (
          <SheetRow icon="grid-outline" title={`Compare ${compareCount} trips`} sub="Price, hotels, meals and refunds side by side" onPress={() => { onClose(); onOpenCompare(); }} />
        ) : null}
        <View style={s.toolWrap}>
          {price > 0 ? <PriceAlertButton packageId={pkg._id} packageTitle={pkg.title} currentPrice={price} /> : null}
          <DownloadButton kind="itinerary" pkg={pkg} variant={variant} price={price} />
          <LanguageButton packageId={pkg._id} onTranslated={(d) => { onTranslated(d); onClose(); }} />
        </View>
      </View>
    </Modal>
  );
}

function SheetRow({ icon, title, sub, onPress }: { icon: string; title: string; sub: string; onPress: () => void }) {
  const { themeColors } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.sheetRow, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <View style={[s.sheetIcon, { backgroundColor: themeColors.background }]}>
        <Ionicons name={icon as any} size={19} color={themeColors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.sheetRowTitle, { color: themeColors.text }]}>{title}</Text>
        <Text style={[s.sheetRowSub, { color: themeColors.textSecondary }]}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={themeColors.textTertiary} />
    </Pressable>
  );
}

/** A picture of the trip (photo, name, price, dates) for the share sheet. */
export function TripShareCard({ visible, onClose, photo, title, route, nightsDays, price, dates, link }: {
  visible: boolean; onClose: () => void; photo?: string; title: string; route?: string;
  nightsDays?: string; price?: number; dates?: string; link: string;
}) {
  const card = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!photo);
  useEffect(() => { if (visible) setReady(!photo); }, [visible, photo]);
  const cw = Math.min(SCREEN_W - 48, 360);
  const share = async () => {
    if (!card.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, width: 1080, height: 1350, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share this trip', UTI: 'public.png' });
      } else {
        Toast.show({ type: 'error', text1: "This phone can't share pictures" });
      }
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't make the picture" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.shareWrap}>
        <View ref={card} collapsable={false} style={[s.card, { width: cw, height: cw * 1.25 }]}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={() => setReady(true)} onError={() => setReady(true)} />
          ) : (
            <LinearGradient colors={['#0f766e', '#111827']} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.92)']} locations={[0, 0.22, 0.5, 1]} style={StyleSheet.absoluteFill} />
          <View style={s.cardTop}>
            {nightsDays ? <View style={s.cardChip}><Text style={s.cardChipText}>{nightsDays}</Text></View> : null}
            <View style={{ flex: 1 }} />
            <Text style={s.cardBrand}>PrayanaAI</Text>
          </View>
          <View style={s.cardBottom}>
            <Text style={s.cardTitle} numberOfLines={3}>{title}</Text>
            {route ? <Text style={s.cardRoute} numberOfLines={2}>{route}</Text> : null}
            <View style={s.cardRow}>
              {price ? (
                <View>
                  <Text style={s.cardFrom}>from</Text>
                  <Text style={s.cardPrice}>₹{price.toLocaleString('en-IN')}<Text style={s.cardPer}> /person</Text></Text>
                </View>
              ) : <View />}
              {dates ? (
                <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                  <Text style={s.cardFrom}>next dates</Text>
                  <Text style={s.cardDates} numberOfLines={1}>{dates}</Text>
                </View>
              ) : null}
            </View>
            <Text style={s.cardLink} numberOfLines={1}>Book at {link.replace(/^https?:\/\//, '').split('/')[0]}</Text>
          </View>
        </View>
        <View style={s.shareBtns}>
          <Pressable onPress={onClose} style={[s.shareBtn, s.shareGhost]} accessibilityRole="button">
            <Text style={[s.shareBtnText, { color: '#fff' }]}>Close</Text>
          </Pressable>
          <Pressable onPress={share} disabled={busy || !ready} style={[s.shareBtn, { backgroundColor: '#fff', opacity: busy || !ready ? 0.6 : 1 }]} accessibilityRole="button">
            {busy || !ready ? <ActivityIndicator color="#111827" /> : (
              <>
                <Ionicons name="share-social" size={17} color="#111827" />
                <Text style={[s.shareBtnText, { color: '#111827' }]}>Share</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** Shapes of the page while it loads, gently pulsing. */
export function DetailSkeleton() {
  const { themeColors, isDarkMode } = useTheme();
  const a = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [a]);
  const bg = isDarkMode ? '#1f2937' : '#e7e5e4';
  const Box = ({ st }: { st: any }) => <Animated.View style={[{ backgroundColor: bg, opacity: a }, st]} />;
  return (
    <View style={{ flex: 1, backgroundColor: themeColors.background }}>
      <Box st={{ height: 260, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }} />
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 18, marginTop: -30 }}>
        {[0, 1, 2, 3].map((i) => <Box key={i} st={{ width: 60, height: 60, borderRadius: 16, borderWidth: 3, borderColor: themeColors.background }} />)}
      </View>
      <View style={{ padding: 18, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Box st={{ width: 70, height: 28, borderRadius: 14 }} />
          <Box st={{ width: 100, height: 28, borderRadius: 14 }} />
        </View>
        <Box st={{ width: '90%', height: 26, borderRadius: 8 }} />
        <Box st={{ width: '60%', height: 26, borderRadius: 8 }} />
        <Box st={{ width: '80%', height: 14, borderRadius: 6 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
          {[0, 1, 2, 3, 4].map((i) => <Box key={i} st={{ width: 48, height: 48, borderRadius: 16 }} />)}
        </View>
        <View style={{ flexDirection: 'row', gap: 9, marginTop: 16 }}>
          {[0, 1, 2].map((i) => <Box key={i} st={{ flex: 1, height: 110, borderRadius: 18 }} />)}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dates: { gap: 8, paddingHorizontal: 18 },
  date: { width: 64, borderWidth: 1.5, borderRadius: 16, alignItems: 'center', paddingTop: 8, paddingBottom: 9 },
  dateWk: { fontSize: 11, fontWeight: '600' },
  dateDay: { fontSize: 20, fontWeight: '800', lineHeight: 25 },
  dateMon: { fontSize: 11.5, fontWeight: '600' },
  leftPill: { marginTop: 5, backgroundColor: '#fef2f2', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  leftText: { fontSize: 9.5, fontWeight: '800', color: '#dc2626' },

  op: { marginHorizontal: 18, borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  opTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  opLogo: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  opInit: { color: '#fff', fontSize: 16, fontWeight: '800' },
  opLabel: { fontSize: 12, fontWeight: '500' },
  opNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  opName: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
  opFacts: { gap: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  factText: { fontSize: 13, fontWeight: '500', flexShrink: 1 },
  opStory: { fontSize: 13, lineHeight: 19 },
  opBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderRadius: 14, paddingVertical: 11 },
  opBtnText: { fontSize: 14, fontWeight: '700' },

  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 34 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#d1d5db', marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '800', marginBottom: 6 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  sheetIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sheetRowTitle: { fontSize: 15, fontWeight: '700' },
  sheetRowSub: { fontSize: 12.5, marginTop: 1 },
  toolWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },

  shareWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', gap: 22 },
  card: { borderRadius: 24, overflow: 'hidden', backgroundColor: '#111827' },
  cardTop: { position: 'absolute', top: 16, left: 16, right: 16, flexDirection: 'row', alignItems: 'center' },
  cardBrand: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  cardChip: { backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  cardChipText: { fontSize: 12, fontWeight: '800', color: '#111827' },
  cardBottom: { position: 'absolute', left: 18, right: 18, bottom: 18, gap: 8 },
  cardTitle: { color: '#fff', fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3 },
  cardRoute: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5, fontWeight: '600' },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginTop: 4 },
  cardFrom: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '600' },
  cardPrice: { color: '#fff', fontSize: 22, fontWeight: '800' },
  cardPer: { fontSize: 12, fontWeight: '600' },
  cardDates: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  cardLink: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: '600', marginTop: 2 },
  shareBtns: { flexDirection: 'row', gap: 12 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 48, minWidth: 130, borderRadius: 14, paddingHorizontal: 20 },
  shareGhost: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  shareBtnText: { fontSize: 15, fontWeight: '800' },
});

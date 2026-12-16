// The small pieces every hotel screen shares: its colours (the website's
// black, white and grey with gold stars; the app's Midnight for buttons), the
// top bar, stars, Google's rating, badges, chips, photos, and the bottom sheet.
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '@prayana/shared-ui';
import { bookColors } from '../../lib/bookButton';
import { useGoBack } from '../../lib/goBack';
import { useHotelPhotos } from '../../lib/hotelPhotos';

export type IconName = keyof typeof Ionicons.glyphMap;

export function useHotelColors() {
  const { themeColors, isDarkMode } = useTheme();
  return useMemo(
    () => ({
      ...themeColors,
      dark: isDarkMode,
      page: isDarkMode ? themeColors.background : '#F7F7F5',
      card: isDarkMode ? themeColors.surface : '#FFFFFF',
      soft: isDarkMode ? themeColors.surfaceElevated : '#F3F3F1',
      line: isDarkMode ? themeColors.border : '#E7E5E4',
      // The theme's tertiary grey is too faint for prices' small print in light mode.
      muted: isDarkMode ? '#A1A1AC' : '#6B6B6B',
      star: '#F0A61C',
      good: isDarkMode ? '#6EE7A8' : '#15803D',
      goodBg: isDarkMode ? 'rgba(52,211,153,0.12)' : '#ECFDF3',
      bad: isDarkMode ? '#FCA5A5' : '#B91C1C',
      badBg: isDarkMode ? 'rgba(248,113,113,0.12)' : '#FEF2F2',
      warn: isDarkMode ? '#FCD34D' : '#92400E',
      warnBg: isDarkMode ? 'rgba(251,191,36,0.12)' : '#FFFBEB',
      bk: bookColors(isDarkMode),
    }),
    [themeColors, isDarkMode],
  );
}
export type HotelColors = ReturnType<typeof useHotelColors>;

// ---- top bar -------------------------------------------------------------------

export function HotelTopBar({ title, sub, right, onBack, fallback = '/hotels' }: {
  title: string; sub?: string | null; right?: React.ReactNode; onBack?: () => void; fallback?: string;
}) {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const back = useGoBack(fallback);
  return (
    <View style={[s.top, { paddingTop: insets.top + 6, backgroundColor: c.page, borderBottomColor: c.line }]}>
      <Pressable onPress={onBack || back} hitSlop={10} style={[s.round, { backgroundColor: c.card, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={21} color={c.text} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.topTitle, { color: c.text }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {!!sub && <Text style={[s.topSub, { color: c.muted }]} numberOfLines={1}>{sub}</Text>}
      </View>
      {right}
    </View>
  );
}

// ---- stars, rating, badges, chips ----------------------------------------------

export function Stars({ n, size = 12 }: { n?: number | null; size?: number }) {
  const c = useHotelColors();
  const k = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  if (!k) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessible accessibilityLabel={`${k}-star hotel`}>
      {Array.from({ length: k }).map((_, i) => <Ionicons key={i} name="star" size={size} color={c.star} />)}
    </View>
  );
}

/** Google's rating, named as Google's: "4.6 · 1,842 on Google". */
export function GoogleRating({ google, long = false }: { google?: { rating?: number | null; count?: number | null; url?: string | null } | null; long?: boolean }) {
  const c = useHotelColors();
  const rating = Number(google?.rating) || 0;
  if (!rating) return null;
  const count = Number(google?.count) || 0;
  const body = (
    <View style={s.rating}>
      <View style={[s.ratingBox, { backgroundColor: c.goodBg }]}>
        <Text style={[s.ratingNum, { color: c.good }]}>{rating.toFixed(1)}</Text>
      </View>
      <Text style={{ fontSize: 12, color: c.muted }}>
        {count ? `${count.toLocaleString()} ` : ''}{long ? 'reviews on Google' : 'on Google'}
      </Text>
    </View>
  );
  if (!long || !google?.url) return body;
  return (
    <Pressable onPress={() => Linking.openURL(google.url!).catch(() => {})} hitSlop={8} accessibilityRole="link" accessibilityLabel={`Rated ${rating} on Google, open in Google Maps`}>
      {body}
    </Pressable>
  );
}

export function PartnerBadge() {
  const c = useHotelColors();
  return (
    <View style={[s.badge, { backgroundColor: c.bk.bg }]}>
      <Ionicons name="ribbon" size={11} color={c.bk.fg} />
      <Text style={[s.badgeText, { color: c.bk.fg }]}>Prayana partner</Text>
    </View>
  );
}

type Tone = 'plain' | 'good' | 'bad' | 'warn';
/** A small fact about a hotel or a room: not tappable. */
export function Fact({ icon, text, tone = 'plain' }: { icon?: IconName; text: string; tone?: Tone }) {
  const c = useHotelColors();
  const [fg, bg] = tone === 'good' ? [c.good, c.goodBg] : tone === 'bad' ? [c.bad, c.badBg] : tone === 'warn' ? [c.warn, c.warnBg] : [c.textSecondary, c.soft];
  return (
    <View style={[s.fact, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text style={[s.factText, { color: fg }]}>{text}</Text>
    </View>
  );
}

/** What a hotel offers pilgrims and older guests: TBO's facility list, or what our desk recorded. */
export function PilgrimFacts({ a }: { a?: any }) {
  if (!a) return null;
  return (
    <>
      {a.lift ? <Fact icon="swap-vertical" text="Lift" /> : null}
      {a.stepFree ? <Fact icon="accessibility-outline" text="Step-free" /> : null}
      {a.veg || a.pureVeg ? <Fact icon="leaf-outline" text={a.pureVeg ? 'Pure veg' : 'Veg food'} tone="good" /> : null}
    </>
  );
}

/** A filter or choice you can tap on and off. */
export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) {
  const c = useHotelColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      style={[s.chip, { backgroundColor: on ? c.bk.bg : c.card, borderColor: on ? c.bk.bg : c.line }]}
    >
      {icon ? <Ionicons name={icon} size={14} color={on ? c.bk.fg : c.text} /> : null}
      <Text style={[s.chipText, { color: on ? c.bk.fg : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function PrimaryButton({ title, onPress, loading, disabled, icon, danger = false, style }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean; icon?: IconName; danger?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const c = useHotelColors();
  const bg = danger ? '#B91C1C' : c.bk.bg;
  const fg = danger ? '#FFFFFF' : c.bk.fg;
  const off = !!disabled || !!loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: !!loading }}
      style={({ pressed }) => [s.primary, { backgroundColor: bg, opacity: disabled && !loading ? 0.4 : pressed ? 0.85 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Ionicons name={icon} size={17} color={fg} /> : null}
          <Text style={[s.primaryText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function TextLink({ title, onPress, icon }: { title: string; onPress: () => void; icon?: IconName }) {
  const c = useHotelColors();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {icon ? <Ionicons name={icon} size={14} color={c.text} /> : null}
      <Text style={{ fontSize: 13, fontFamily: fonts.bold, color: c.text, textDecorationLine: 'underline' }}>{title}</Text>
    </Pressable>
  );
}

/** Shown wherever TBO's hotels are while the server sells them in test mode. */
export function TestBanner() {
  const c = useHotelColors();
  return (
    <View style={[s.banner, { backgroundColor: c.warnBg }]}>
      <Ionicons name="flask-outline" size={15} color={c.warn} />
      <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 17, color: c.warn }}>
        Instant booking is in testing: those hotels show test prices and can&apos;t really be booked yet. Partner hotels are real.
      </Text>
    </View>
  );
}

export function Problem({ icon = 'search-outline', title, text, children }: { icon?: IconName; title: string; text?: string | null; children?: React.ReactNode }) {
  const c = useHotelColors();
  return (
    <View style={s.problem}>
      <View style={[s.problemIcon, { backgroundColor: c.soft }]}><Ionicons name={icon} size={26} color={c.textSecondary} /></View>
      <Text style={[s.problemTitle, { color: c.text }]} accessibilityRole="header">{title}</Text>
      {!!text && <Text style={[s.problemText, { color: c.textSecondary }]}>{text}</Text>}
      {children ? <View style={{ marginTop: 18, gap: 12, alignItems: 'center' }}>{children}</View> : null}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useHotelColors();
  return <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }, style]}>{children}</View>;
}
export function SectionTitle({ children, sub }: { children: React.ReactNode; sub?: string | null }) {
  const c = useHotelColors();
  return (
    <View>
      <Text style={[s.section, { color: c.text }]} accessibilityRole="header">{children}</Text>
      {!!sub && <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, marginTop: 3 }}>{sub}</Text>}
    </View>
  );
}

// ---- photos ----------------------------------------------------------------------

/** A hotel photo, or a bed on grey when it has none or won't load. */
export function HotelPhoto({ uri, style, iconSize = 30 }: { uri?: string | null; style?: StyleProp<ViewStyle>; iconSize?: number }) {
  const c = useHotelColors();
  const [broken, setBroken] = useState<string | null>(null);
  const ok = !!uri && broken !== uri;
  return (
    <View style={[{ backgroundColor: c.soft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      {ok ? (
        <Image source={{ uri: uri! }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={180} onError={() => setBroken(uri!)} />
      ) : (
        <Ionicons name="bed-outline" size={iconSize} color={c.textTertiary} />
      )}
    </View>
  );
}

/** A partner hotel's first photo, looked up by name. */
export function OwnHotelPhoto({ query, style, iconSize }: { query?: string | null; style?: StyleProp<ViewStyle>; iconSize?: number }) {
  const urls = useHotelPhotos(query, 1);
  return <HotelPhoto uri={urls?.[0]} style={style} iconSize={iconSize} />;
}

// ---- bottom sheet ------------------------------------------------------------------

/**
 * A sheet from the bottom, in the app's theme (common/BottomModal is always
 * white). `footer` stays put under the scrolling part. A toast can't show over
 * a sheet on iOS, so sheets show their own errors.
 */
export function Sheet({ visible, onClose, title, children, footer, locked = false }: {
  visible: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode;
  /** No closing while something is being sent. */
  locked?: boolean;
}) {
  const c = useHotelColors();
  const insets = useSafeAreaInsets();
  const close = () => { if (!locked) onClose(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} onPress={close} accessibilityLabel="Close" />
        <View style={[s.sheet, { backgroundColor: c.dark ? c.surfaceElevated : '#FFFFFF' }]} accessibilityViewIsModal>
          <View style={[s.sheetBar, { borderBottomColor: c.line }]}>
            <Text style={[s.sheetTitle, { color: c.text }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
            <Pressable onPress={close} hitSlop={12} disabled={locked} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={c.text} />
            </Pressable>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ padding: 20, paddingBottom: footer ? 20 : Math.max(20, insets.bottom + 12) }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? <View style={[s.sheetFoot, { borderTopColor: c.line, paddingBottom: Math.max(14, insets.bottom + 4) }]}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 18, lineHeight: 23, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  topSub: { fontSize: 12.5, marginTop: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ratingBox: { borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1.5 },
  ratingNum: { fontSize: 12, fontFamily: fonts.bold },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3.5 },
  badgeText: { fontSize: 11, fontFamily: fonts.bold },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  factText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, minHeight: 36, justifyContent: 'center' },
  chipText: { fontSize: 13, fontFamily: fonts.semibold },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 50, borderRadius: 999, paddingHorizontal: 24 },
  primaryText: { fontSize: 16, fontFamily: fonts.bold },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 12, padding: 11 },
  problem: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 44 },
  problemIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  problemTitle: { fontSize: 19, lineHeight: 25, fontFamily: fonts.extrabold, letterSpacing: -0.3, marginTop: 14, textAlign: 'center' },
  problemText: { fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 18, padding: 16 },
  section: { fontSize: 19, lineHeight: 25, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  sheetBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetTitle: { flex: 1, fontSize: 18, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  sheetFoot: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});

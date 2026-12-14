// The top of Profile: who you are, and VIP. (The level card and the counts row
// were dropped to keep Profile short; bookings, trips and credits are menu rows.)
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';

const TEAL_INK = '#163A35';


export type ProfileHeroData = {
  name: string;
  email: string | null;
  phone: string | null;
  photo?: string;
  isVip: boolean;
  vipDaysLeft: number;
};

/** "+919876543421" -> "+91 98••• ••421" */
function maskPhone(p: string) {
  const digits = p.replace(/\D/g, '');
  if (digits.length < 10) return p;
  // The last 10 digits are the number; anything before them is the country code.
  const cc = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : '';
  const num = digits.slice(-10);
  return `${cc}${num.slice(0, 2)}••• ••${num.slice(-3)}`;
}

export function ProfileHero({
  data,
  onEdit,
  onVip,
}: {
  data: ProfileHeroData;
  onEdit: () => void;
  onVip: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const initial = (data.name || 'P').trim().charAt(0).toUpperCase();
  const sub = [data.phone ? maskPhone(data.phone) : null, data.email].filter(Boolean).join(' · ');
  const card = isDarkMode ? '#15191C' : '#FFFFFF';

  return (
    <View style={s.wrap}>
      {/* Who you are */}
      <View style={s.who}>
        <View style={s.ring}>
          {data.photo ? (
            <Image source={{ uri: data.photo }} style={s.avatar} contentFit="cover" />
          ) : (
            <View style={[s.avatar, { backgroundColor: TEAL_INK, alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={s.initial}>{initial}</Text>
            </View>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.name, { color: themeColors.text }]} numberOfLines={1}>{data.name}</Text>
          {sub ? (
            <Text style={[s.sub, { color: themeColors.textSecondary }]} numberOfLines={1}>{sub}</Text>
          ) : (
            <Text style={[s.sub, { color: isDarkMode ? '#7FD1C1' : '#1F7A6C' }]} onPress={onEdit}>+ Add your email</Text>
          )}
        </View>
        <Pressable
          onPress={onEdit}
          style={({ pressed }) => [s.edit, { backgroundColor: card, borderColor: themeColors.border }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
        >
          <Text style={[s.editText, { color: themeColors.text }]}>Edit</Text>
        </Pressable>
      </View>

      {/* VIP */}
      <Pressable onPress={onVip} accessibilityRole="button" accessibilityLabel={data.isVip ? `Prayana VIP, ${data.vipDaysLeft} days left` : 'Join Prayana VIP'}>
        <LinearGradient colors={['#17130B', '#1E1A10', '#4A3A12']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.vip}>
          <Ionicons name="ribbon" size={22} color="#F5C84B" />
          <View style={{ flex: 1 }}>
            <Text style={s.vipTitle}>PRAYANA VIP</Text>
            <Text style={s.vipSub} numberOfLines={1}>
              {data.isVip ? `Active · ${data.vipDaysLeft} day${data.vipDaysLeft === 1 ? '' : 's'} left` : '12% off every booking · priority help'}
            </Text>
          </View>
          <View style={s.vipBtn}>
            <Text style={s.vipBtnText}>{data.isVip ? 'View' : 'Join'}</Text>
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const SHADOW = { shadowColor: '#0F172A', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5 };

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, gap: 14, paddingTop: 4 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 2 },
  ring: { width: 70, height: 70, borderRadius: 35, borderWidth: 2.5, borderColor: '#4FBFAE', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 30 },
  initial: { color: '#FFFFFF', fontSize: 24, fontFamily: fonts.extrabold },
  name: { fontSize: 24, lineHeight: 30, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  sub: { fontSize: 13, fontFamily: fonts.medium, marginTop: 2 },
  edit: { paddingHorizontal: 16, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  editText: { fontSize: 14, fontFamily: fonts.bold },


  vip: { borderRadius: 22, paddingVertical: 14, paddingLeft: 18, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12, ...SHADOW, shadowOpacity: 0.08 },
  vipTitle: { color: '#F5C84B', fontSize: 16, fontFamily: fonts.extrabold, letterSpacing: 0.6 },
  vipSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, fontFamily: fonts.medium, marginTop: 1 },
  vipBtn: { backgroundColor: '#F5C84B', borderRadius: 18, paddingHorizontal: 18, height: 38, alignItems: 'center', justifyContent: 'center' },
  vipBtnText: { color: '#2A210A', fontSize: 14, fontFamily: fonts.extrabold },

});

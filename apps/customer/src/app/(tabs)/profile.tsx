import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { PAGE_TITLE } from '../../lib/typeScale';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Platform,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  Avatar,
  Card,
  colors,
  fontSize,
  fontWeight,
  spacing,
  borderRadius,
  shadow,
  useTheme,
} from '@prayana/shared-ui';
import { useAuth } from '@prayana/shared-hooks';
import { useAppStore } from '@prayana/shared-stores';
import { fetchUserProfile, createTripAPI, membershipAPI, favoritesAPI, bookingAPI, holidayPackagesAPI, referralAPI } from '@prayana/shared-services';
import { AppearanceRow, CompleteProfileCard, MenuGroup, NextTripCard, ReferCard, WalletRow, pickNextTrip, type NextTrip } from '../../components/profile/ProfileExtras';
import { useSavedActivities, loadSaved } from '../../lib/savedActivities';
import { ProfileHero } from '../../components/profile/ProfileHero';
import Toast from 'react-native-toast-message';
import { clearTickets } from '../../lib/ticketCache';

// ============================================================
// TYPES
// ============================================================
interface UserStats {
  totalTrips: number;
  totalBookings: number;
  memberSince: string;
  loyaltyPoints: number;
  /** Membership tier from the backend (Bronze/Silver/Gold/Platinum). */
  tier: string;
  lifetimeSpend: number;
  cities: number;
  daysPlanned: number;
  phone: string;
  saved: number | null;
  isVip: boolean;
  vipDaysLeft: number;
}

interface MenuItem {
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  route?: string;
  action?: () => void;
  iconColor?: string;
  iconBg?: string;
}

interface MenuSection {
  title: string;
  items: MenuItem[];
}

// ============================================================
// STAT CARD COMPONENT
// ============================================================
function StatItem({
  value,
  label,
  icon,
}: {
  value: string | number;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  const { themeColors } = useTheme();
  return (
    <View style={styles.statItem}>
      <View style={styles.statIconContainer}>
        <Ionicons name={icon} size={18} color={colors.primary[500]} />
      </View>
      <Text style={[styles.statValue, { color: themeColors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: themeColors.textSecondary }]}>{label}</Text>
    </View>
  );
}

// ============================================================
// MENU ITEM COMPONENT
// ============================================================
function MenuItemRow({
  item,
  isLast,
  onPress,
}: {
  item: MenuItem;
  isLast: boolean;
  onPress: () => void;
}) {
  const { themeColors, isDarkMode } = useTheme();
  // The pastel tiles are for a white page; in dark mode use the icon's own
  // colour, faint, so each row keeps its hue without a bright square.
  const tileBg = isDarkMode
    ? `${item.iconColor || colors.primary[500]}26`
    : item.iconBg || colors.primary[50];
  return (
    <TouchableOpacity
      style={[styles.menuItem, !isLast && [styles.menuItemBorder, { borderBottomColor: themeColors.border }]]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.menuItemLeft}>
        <View
          style={[
            styles.menuIconContainer,
            { backgroundColor: tileBg },
          ]}
        >
          <Ionicons
            name={item.icon}
            size={20}
            color={item.iconColor || colors.primary[500]}
          />
        </View>
        <View style={styles.menuTextContainer}>
          <Text style={[styles.menuLabel, { color: themeColors.text }]}>{item.label}</Text>
          {item.subtitle && (
            <Text style={[styles.menuSubtitle, { color: themeColors.textSecondary }]}>{item.subtitle}</Text>
          )}
        </View>
      </View>
      <Ionicons
        name="chevron-forward-outline"
        size={20}
        color={colors.textTertiary}
      />
    </TouchableOpacity>
  );
}

// ============================================================
// FORMAT DATE
// ============================================================
function formatMemberSince(dateString: string | undefined): string {
  if (!dateString) return 'Recently joined';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Recently joined';
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return `${months[date.getMonth()]} ${date.getFullYear()}`;
  } catch {
    return 'Recently joined';
  }
}

// ============================================================
// MAIN PROFILE SCREEN
// ============================================================
export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { isDarkMode, toggleTheme, themeColors } = useTheme();
  const userPreferences = useAppStore((state) => state.userPreferences);

  // --- State ---
  const [stats, setStats] = useState<UserStats>({
    totalTrips: 0,
    totalBookings: 0,
    memberSince: '',
    loyaltyPoints: 0,
    tier: 'Bronze',
    lifetimeSpend: 0,
    cities: 0,
    daysPlanned: 0,
    phone: '',
    saved: null,
    isVip: false,
    vipDaysLeft: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Backend-sourced name/email so the header reflects edits made in edit-profile
  // (which writes `name` to Mongo, NOT Firebase displayName). Falls back to the
  // Firebase user until the profile loads.
  const [backendName, setBackendName] = useState('');
  const [backendEmail, setBackendEmail] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [nextTrip, setNextTrip] = useState<NextTrip | null>(null);
  const [wallet, setWallet] = useState({ travel: 0, isha: 0 });
  const [hasPrefs, setHasPrefs] = useState(true);
  const [refer, setRefer] = useState<{ code: string; reward: number; message: string } | null>(null);
  const wishlistCount = useSavedActivities((st) => st.ids.length);
  useEffect(() => { loadSaved(); }, []);

  // ============================================================
  // FETCH USER STATS
  // ============================================================
  const loadUserStats = useCallback(async () => {
    if (!user?.uid || user.uid === 'guest-user') {
      setLoading(false);
      return;
    }

    try {
      // GET /auth/profile returns { data: { profile } } (getProfileForDisplay).
      // The old code read fields off the raw envelope, so every stat was 0.
      // Planned itineraries count as trips too: tripsCompleted alone was 0 for
      // someone with 16 planned trips, and Profile told them to plan their first.
      const [res, tripsRes, vipRes, favRes]: any[] = await Promise.all([
        fetchUserProfile(),
        createTripAPI.getUserTrips(user.uid).catch(() => null),
        membershipAPI.getStatus().catch(() => null),
        favoritesAPI.getFavorites().catch(() => null),
      ]);
      // Side cards load on their own so a slow one never holds the top card.
      Promise.all([
        bookingAPI.getMyBookings().catch(() => null),
        holidayPackagesAPI.getMyBookings().catch(() => null),
      ]).then(([a, b]: any[]) => {
        const acts = Array.isArray(a?.data) ? a.data : [];
        const pkgs = Array.isArray(b?.data) ? b.data : [];
        setNextTrip(pickNextTrip(acts, pkgs));
      });
      referralAPI.getMe().then((r: any) => {
        const d = r?.data;
        if (r?.success && d?.referralCode) {
          setRefer({ code: d.referralCode, reward: Number(d.rewards?.bookingReferrer?.travel) || 0, message: d.shareMessage || d.shareUrl || d.referralCode });
        }
      }).catch(() => {});
      const vip = vipRes?.data || vipRes || {};
      const planned = Array.isArray(tripsRes?.data) ? tripsRes.data.length : Array.isArray(tripsRes) ? tripsRes.length : 0;
      const profile = res?.data?.profile || res?.data;
      if (profile) {
        // Header reflects the backend name/email, so a name edited in
        // edit-profile shows here on return (Firebase displayName isn't updated).
        if (profile.name) setBackendName(profile.name);
        if (profile.email) setBackendEmail(profile.email);
        setWallet({ travel: profile.membership?.credits?.balance ?? 0, isha: profile.aiCredits?.balance ?? 0 });
        setHasPrefs(!!(profile.preferences?.interests?.length || profile.preferences?.travelStyle));
        setStats({
          totalTrips: Math.max(profile.travelStats?.tripsCompleted ?? 0, planned),
          totalBookings: profile.membership?.bookingStats?.completedCount ?? 0,
          memberSince:
            profile.membership?.memberSince ??
            user.metadata?.creationTime ??
            '',
          loyaltyPoints: profile.membership?.loyaltyPoints ?? 0,
          tier: profile.membership?.tier || 'Bronze',
          lifetimeSpend: profile.membership?.bookingStats?.lifetimeSpend ?? 0,
          cities: profile.travelStats?.citiesVisited ?? 0,
          daysPlanned: profile.travelStats?.totalDaysPlanned ?? 0,
          phone: profile.phone || profile.phoneNumber || user.phoneNumber || '',
          saved: Array.isArray(favRes?.favorites) ? favRes.favorites.length : null,
          isVip: !!vip.isVip,
          vipDaysLeft: Number(vip.daysRemaining) || 0,
        });
      }
    } catch (err: any) {
      console.warn('[Profile] Failed to fetch user stats:', err.message);
      // Fallback: use Firebase metadata
      setStats((prev) => ({
        ...prev,
        memberSince: user.metadata?.creationTime ?? '',
      }));
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Refetch whenever the tab regains focus — so returning from edit-profile,
  // travel-preferences, membership, etc. shows the freshly-saved values.
  useFocusEffect(
    useCallback(() => {
      loadUserStats();
    }, [loadUserStats])
  );

  useEffect(() => {
    loadUserStats();
  }, [loadUserStats]);

  // ============================================================
  // PULL TO REFRESH
  // ============================================================
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadUserStats();
    setRefreshing(false);
  }, [loadUserStats]);

  // ============================================================
  // SIGN OUT
  // ============================================================
  const handleSignOut = useCallback(() => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out? Your data will be synced when you sign back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            setLoggingOut(true);
            try {
              // The offline copy of monument tickets goes with the account
              const uid = (user as any)?.uid;
              if (uid) await clearTickets(uid);
              await logout();
              Toast.show({
                type: 'success',
                text1: 'Signed out',
                text2: 'You have been signed out successfully.',
              });
            } catch (err: any) {
              console.warn('[Profile] Sign out failed:', err.message);
              Toast.show({
                type: 'error',
                text1: 'Sign out failed',
                text2: 'Please try again.',
              });
            } finally {
              setLoggingOut(false);
            }
          },
        },
      ]
    );
  }, [logout]);

  // ============================================================
  // MENU SECTIONS
  // ============================================================
  // Shortcuts at the top for what people open most; the rest in four
  // short groups. Subtitles only where the label doesn't say it all.
  const quickItems: MenuItem[] = [
        {
          // Activities, eSIMs and holiday packages — previously the bookings
          // screen was only reachable right after checkout, so purchases
          // "disappeared" from the app.
          label: 'My Bookings',
          icon: 'receipt-outline',
          route: '/bookings',
          iconColor: '#0ea5e9',
          iconBg: '#f0f9ff',
        },
        {
          label: 'My Trips',
          icon: 'map-outline',
          route: '/(tabs)/trips',
          iconColor: '#059669',
          iconBg: '#ecfdf5',
        },
        {
          label: 'My Wishlist',
          icon: 'bookmark-outline',
          route: '/wishlist',
          iconColor: '#e11d48',
          iconBg: '#fff1f2',
        },
        {
          label: 'Membership & Rewards',
          subtitle: `${stats.loyaltyPoints.toLocaleString()} points · ${stats.tier} Member`,
          icon: 'ribbon-outline',
          route: '/profile/membership',
          iconColor: '#f97316',
          iconBg: '#fff7ed',
        },
  ];

  const menuSections: MenuSection[] = [
    {
      title: 'Your travel',
      items: [
        {
          // Splitwise-style aggregate of open balances across every trip you
          // share an expense in — settle up from one place.
          label: 'My Expenses',
          subtitle: 'Split & settle trip costs with friends',
          icon: 'wallet-outline',
          route: '/my-expenses',
          iconColor: '#0d9488',
          iconBg: '#f0fdfa',
        },
        {
          label: 'Monument Tickets',
          subtitle: 'Book ASI monument entry over ONDC',
          icon: 'business-outline',
          route: '/monuments',
          iconColor: '#E38B29',
          iconBg: '#fdf3e7',
        },
        {
          label: 'My Favorites',
          icon: 'heart-outline',
          route: '/profile/favorites',
          iconColor: '#ef4444',
          iconBg: '#fef2f2',
        },
        {
          // Moved here from the home header, which keeps only bell and avatar.
          label: 'Community',
          icon: 'people-outline',
          route: '/community',
          iconColor: '#0D9488',
          iconBg: '#f0fdfa',
        },
      ],
    },
    {
      title: 'Account & settings',
      items: [
        {
          label: 'Edit Profile',
          icon: 'person-outline',
          route: '/settings/edit-profile',
          iconColor: colors.primary[500],
          iconBg: colors.primary[50],
        },
        {
          label: 'Travel Preferences',
          icon: 'options-outline',
          route: '/profile/travel-preferences',
          iconColor: '#8b5cf6',
          iconBg: '#f3f0ff',
        },
        {
          label: 'Notification Preferences',
          icon: 'notifications-outline',
          route: '/settings/notifications',
          iconColor: '#f59e0b',
          iconBg: '#fffbeb',
        },
        {
          label: 'Country & Currency',
          subtitle: `${userPreferences.countryName} (${userPreferences.currencySymbol}${userPreferences.currency})`,
          icon: 'globe-outline',
          route: '/settings/country',
          iconColor: '#3b82f6',
          iconBg: '#eff6ff',
        },
        {
          label: 'Privacy choices',
          icon: 'shield-checkmark-outline',
          route: '/settings/privacy',
          iconColor: '#0d9488',
          iconBg: '#f0fdfa',
        },
      ],
    },
    {
      title: 'Wallet & rewards',
      items: [
        {
          label: 'Saved payment methods',
          icon: 'card-outline',
          route: '/profile/payment-methods',
          iconColor: '#10b981',
          iconBg: '#ecfdf5',
        },
        {
          label: 'Identity Vault',
          subtitle: 'Passport, Aadhaar, PAN — encrypted',
          icon: 'lock-closed-outline',
          route: '/profile/identity',
          iconColor: '#7c3aed',
          iconBg: '#f5f3ff',
        },
        {
          label: 'Refer & Earn',
          subtitle: 'Invite friends — you both earn credits',
          icon: 'gift-outline',
          route: '/profile/refer',
          iconColor: '#059669',
          iconBg: '#ecfdf5',
        },
      ],
    },
    {
      title: 'Help & about',
      items: [
        {
          label: 'Help & Support',
          icon: 'help-circle-outline',
          route: '/support',
          iconColor: '#6366f1',
          iconBg: '#eef2ff',
        },
        {
          label: 'Send Feedback',
          icon: 'chatbubble-ellipses-outline',
          route: '/profile/feedback',
          iconColor: '#0ea5e9',
          iconBg: '#f0f9ff',
        },
        {
          label: 'About Prayana',
          icon: 'information-circle-outline',
          route: '/about',
          iconColor: colors.textSecondary,
          iconBg: colors.backgroundSecondary,
        },
        {
          label: 'Careers',
          icon: 'briefcase-outline',
          route: '/careers',
          iconColor: '#f97316',
          iconBg: '#fff7ed',
        },
        {
          label: 'Legal & Policies',
          icon: 'document-text-outline',
          route: '/legal',
          iconColor: '#0d9488',
          iconBg: '#f0fdfa',
        },
      ],
    },
  ];

  // ============================================================
  // HANDLE MENU PRESS
  // ============================================================
  // Routes that need a real account. Tapping them as a guest opens the login
  // prompt instead of navigating into a screen that won't have data.
  const AUTH_GATED_ROUTES = useMemo(
    () =>
      new Set([
        '/profile/favorites',
        '/profile/identity',
        '/profile/payment-methods',
        '/profile/notifications',
        '/profile/travel-preferences',
        '/profile/feedback',
        '/profile/membership',
      ]),
    [],
  );

  const handleMenuPress = useCallback(
    (item: MenuItem) => {
      if (item.action) {
        item.action();
        return;
      }
      if (!item.route) return;

      const needsAuth = AUTH_GATED_ROUTES.has(item.route);
      const isGuestUser = !user?.uid || user.uid === 'guest-user';
      if (needsAuth && isGuestUser) {
        router.push({
          pathname: '/(auth)/login',
          params: { redirectTo: item.route },
        } as any);
        return;
      }
      router.push(item.route as any);
    },
    [router, user?.uid, AUTH_GATED_ROUTES],
  );

  // ============================================================
  // DISPLAY VALUES
  // ============================================================
  // Prefer the backend name/email (reflects edit-profile saves) over Firebase.
  const displayName = backendName || user?.displayName || 'Prayana User';
  // No email on file reads like an error inside the card; offer to add one.
  const displayEmail = backendEmail || user?.email || null;
  const displayPhoto = user?.photoURL || undefined;
  const isGuest = !user?.uid || user.uid === 'guest-user';
  const initials = displayName
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary[500]}
            colors={[colors.primary[500]]}
          />
        }
      >
        {/* ====== HEADER ====== */}
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: themeColors.text }]}>Profile</Text>
        </View>

        {/* ====== YOU, YOUR LEVEL, VIP, COUNTS ====== */}
        <ProfileHero
          loading={loading}
          data={{
            name: displayName,
            email: displayEmail,
            phone: stats.phone || (user as any)?.phoneNumber || null,
            photo: displayPhoto,
            tier: stats.tier,
            completedBookings: stats.totalBookings,
            lifetimeSpend: stats.lifetimeSpend,
            trips: stats.totalTrips,
            cities: stats.cities,
            daysPlanned: stats.daysPlanned,
            coins: stats.loyaltyPoints,
            saved: stats.saved == null ? wishlistCount : stats.saved + wishlistCount,
            isVip: stats.isVip,
            vipDaysLeft: stats.vipDaysLeft,
          }}
          onEdit={() => router.push('/settings/edit-profile' as any)}
          onLevel={() => handleMenuPress({ route: '/profile/membership' } as any)}
          onVip={() => router.push('/vip' as any)}
          onBookings={() => router.push('/bookings' as any)}
          onSaved={() => router.push('/wishlist' as any)}
          onCoins={() => handleMenuPress({ route: '/profile/membership' } as any)}
        />
        <View style={{ height: 6 }} />

        {/* ====== NEXT TRIP, WALLET, TO-DO, INVITE ====== */}
        {!isGuest && (
          <View style={styles.blocks}>
            {nextTrip && <NextTripCard trip={nextTrip} onPress={() => router.push(nextTrip.route as any)} />}
            <WalletRow
              travelCredits={wallet.travel}
              ishaCredits={wallet.isha}
              onTravel={() => handleMenuPress({ route: '/profile/membership' } as any)}
              onIsha={() => router.push({ pathname: '/chat', params: { initialMessage: '', context: 'profile' } } as any)}
            />
            {!loading && (
              <CompleteProfileCard
                todos={[
                  { key: 'email', label: 'Add your email', done: !!displayEmail, onPress: () => router.push('/settings/edit-profile' as any) },
                  { key: 'phone', label: 'Add your phone number', done: !!(stats.phone || (user as any)?.phoneNumber), onPress: () => router.push('/settings/edit-profile' as any) },
                  { key: 'prefs', label: 'Tell us how you like to travel', done: hasPrefs, onPress: () => handleMenuPress({ route: '/profile/travel-preferences' } as any) },
                ]}
              />
            )}
            {refer && <ReferCard code={refer.code} reward={refer.reward} message={refer.message} onMore={() => handleMenuPress({ route: '/profile/refer' } as any)} />}
          </View>
        )}

        {/* ====== ONE SHORT MENU ====== */}
        <View style={styles.blocks}>
          <MenuGroup
            title="My travel"
            rows={[
              { label: 'Bookings', icon: 'receipt-outline', sub: 'Activities, eSIMs and holidays', onPress: () => router.push('/bookings' as any) },
              { label: 'Trips', icon: 'map-outline', sub: 'Plans you made with Isha', onPress: () => router.push('/(tabs)/trips' as any) },
              { label: 'Saved activities', icon: 'bookmark-outline', onPress: () => router.push('/wishlist' as any) },
              { label: 'Saved places', icon: 'heart-outline', onPress: () => handleMenuPress({ route: '/profile/favorites' } as any) },
              { label: 'Expenses', icon: 'wallet-outline', sub: 'Split & settle trip costs with friends', onPress: () => router.push('/my-expenses' as any) },
              { label: 'Community', icon: 'people-outline', onPress: () => router.push('/community' as any) },
            ]}
          />
          <MenuGroup
            title="Account"
            rows={[
              { label: 'Edit profile', icon: 'person-outline', onPress: () => router.push('/settings/edit-profile' as any) },
              { label: 'Membership & rewards', icon: 'ribbon-outline', sub: `${stats.tier} Member`, onPress: () => handleMenuPress({ route: '/profile/membership' } as any) },
              { label: 'Travel preferences', icon: 'options-outline', onPress: () => handleMenuPress({ route: '/profile/travel-preferences' } as any) },
              { label: 'Notifications', icon: 'notifications-outline', onPress: () => router.push('/settings/notifications' as any) },
              { label: 'Country & currency', icon: 'globe-outline', sub: `${userPreferences.countryName} (${userPreferences.currencySymbol}${userPreferences.currency})`, onPress: () => router.push('/settings/country' as any) },
              { label: 'Saved payment methods', icon: 'card-outline', onPress: () => handleMenuPress({ route: '/profile/payment-methods' } as any) },
              { label: 'Identity vault', icon: 'lock-closed-outline', sub: 'Passport, Aadhaar, PAN — encrypted', onPress: () => handleMenuPress({ route: '/profile/identity' } as any) },
              { label: 'Privacy choices', icon: 'shield-checkmark-outline', onPress: () => router.push('/settings/privacy' as any) },
            ]}
          />
          <MenuGroup
            title="Help"
            rows={[
              { label: 'Help & support', icon: 'help-circle-outline', onPress: () => router.push('/support' as any) },
              { label: 'Send feedback', icon: 'chatbubble-ellipses-outline', onPress: () => handleMenuPress({ route: '/profile/feedback' } as any) },
              { label: 'About Prayana', icon: 'information-circle-outline', sub: 'Legal, careers and more', onPress: () => router.push('/about' as any) },
            ]}
          />
          <AppearanceRow />
        </View>

        {/* ====== SIGN IN / SIGN OUT BUTTON ====== */}
        <View style={styles.signOutSection}>
          {user?.uid === 'guest-user' || !user?.uid ? (
            <TouchableOpacity
              style={[
                styles.signOutButton,
                {
                  backgroundColor: colors.primary[50],
                  borderColor: colors.primary[200],
                },
              ]}
              onPress={() =>
                router.push({ pathname: '/(auth)/login', params: { redirectTo: '/(tabs)/profile' } } as any)
              }
              activeOpacity={0.7}
            >
              <Ionicons name="log-in-outline" size={20} color={colors.primary[600]} />
              <Text style={[styles.signOutText, { color: colors.primary[700] }]}>
                Sign in to your account
              </Text>
            </TouchableOpacity>
          ) : (
            <MenuGroup
              rows={[{ label: loggingOut ? 'Signing out…' : 'Sign out', icon: 'log-out-outline', danger: true, onPress: loggingOut ? () => {} : handleSignOut }]}
            />
          )}
        </View>

        {/* ====== APP VERSION ====== */}
        <View style={styles.versionSection}>
          <Text style={[styles.versionText, { color: themeColors.textTertiary }]}>Prayana AI v1.0.0</Text>
          <Text style={[styles.versionSubtext, { color: themeColors.textTertiary }]}>
            Your Intelligent Journey Companion
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ============================================================
// STYLES
// ============================================================
const styles = StyleSheet.create({
  quickGrid: { flexDirection: 'row', gap: 10, marginHorizontal: spacing.xl, marginBottom: spacing.lg },
  quickTile: {
    flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 16, gap: 8,
    shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  quickIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  scrollContent: {
    paddingBottom: spacing['3xl'],
  },

  // --- Header ---
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerTitle: {
    ...PAGE_TITLE,
    color: colors.text,
  },

  // --- Profile Card ---
  blocks: { paddingHorizontal: 16, gap: 14, marginTop: 14 },
  profileCardWrapper: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadow.lg,
  },
  profileGradient: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrapper: {
    borderRadius: 40,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.4)',
    overflow: 'hidden',
  },
  profileInfo: {
    marginLeft: spacing.lg,
    flex: 1,
  },
  profileName: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: '#ffffff',
  },
  profileEmail: {
    fontSize: fontSize.sm,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
  profileMemberSince: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 3,
  },
  profileBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    gap: 8,
  },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    backgroundColor: '#f59e0b',
    gap: 4,
  },
  memberBadgeText: {
    fontSize: 10,
    fontWeight: '700' as any,
    color: '#92400E',
  },
  editProfileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    gap: 4,
  },
  editProfileBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    color: '#ffffff',
  },

  // --- Stats Card ---
  addEmail: { textDecorationLine: 'underline', fontWeight: '600' },
  firstTrip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.sm },
  firstTripIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary[50],
  },
  firstTripTitle: { fontSize: 15, fontWeight: '700' },
  firstTripText: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  firstTripBtn: {
    backgroundColor: colors.primary[500],
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  firstTripBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  statsCard: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  statValue: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: 2,
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.border,
  },
  statsLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  statsLoadingText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },

  // --- Menu Sections ---
  menuSection: {
    marginBottom: spacing.lg,
  },
  menuSectionTitle: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.sm,
  },
  menuCard: {
    marginHorizontal: spacing.xl,
    paddingHorizontal: 0,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  menuItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.md,
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextContainer: {
    marginLeft: spacing.md,
    flex: 1,
  },
  menuLabel: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  menuSubtitle: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // --- AI Assistant Card ---
  aiSection: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.xl,
  },
  aiCard: {
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  aiCardGradient: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  aiCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aiIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTextContainer: {
    flex: 1,
    marginLeft: spacing.lg,
  },
  aiTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: '#ffffff',
  },
  aiSubtitle: {
    fontSize: fontSize.sm,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },

  // --- Sign Out ---
  signOutSection: {
    marginHorizontal: 16, marginTop: 14,
    marginBottom: spacing.lg,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.xl,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    gap: spacing.sm,
  },
  signOutText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: '#ef4444',
  },

  // --- Version ---
  versionSection: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  versionText: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
    fontWeight: fontWeight.medium,
  },
  versionSubtext: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 2,
  },
});

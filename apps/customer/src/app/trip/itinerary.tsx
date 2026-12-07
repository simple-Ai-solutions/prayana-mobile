import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Share,
  StyleSheet,
  Platform,
  ActionSheetIOS,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { colors, spacing, fontSize, fontWeight, shadow, useTheme } from '@prayana/shared-ui';
import {
  makeAPICall,
  tripPlanningAPI,
  generateShareLink,
  generateICalendar,
} from '@prayana/shared-services';
import { parseMarkdown } from '../../utils/markdownParser';
import { MarkdownItineraryView } from '../../components/trip/MarkdownItineraryView';
import { StructuredTimelineView } from '../../components/trip/StructuredTimelineView';
import { TripEssentials } from '../../components/trip/TripEssentials';
import { downloadItineraryPdf } from '../../utils/itineraryPdf';
import { addRecentItinerary } from '../../utils/recentItineraries';
import { goBack } from '../../lib/goBack';

type TabType = 'guide' | 'timeline' | 'essentials';

export default function ItineraryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    markdown: string;
    title: string;
    destination: string;
    duration: string;
    transportMode: string;
    startingPoint: string;
    markdownItineraryId: string;
  }>();

  const { themeColors } = useTheme();

  const [activeTab, setActiveTab] = useState<TabType>('guide');
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [structuredData, setStructuredData] = useState<any>(null);
  const [structuredLoading, setStructuredLoading] = useState(false);

  const parsed = useMemo(
    () => parseMarkdown(params.markdown || ''),
    [params.markdown]
  );

  // Prefer the params, but fall back to the guide's own header. An itinerary
  // reopened from Recent Itineraries carries no startingPoint (it was never
  // stored) and its transportMode may have been defaulted, so without this the
  // timeline silently regenerates a different trip than the guide describes.
  const startingPoint =
    params.startingPoint ||
    (params.markdown || '').match(/\*\*From:\*\*\s*([^\n*]+)/)?.[1]?.trim() ||
    '';
  const transportMode =
    params.transportMode ||
    (params.markdown || '').match(/\*\*Transport:\*\*\s*([^\n*]+)/)?.[1]?.trim() ||
    '';

  // Auto-save to local "Recent Itineraries" history so it surfaces on the home
  // screen without needing an explicit bookmark.
  useEffect(() => {
    if (!params.markdown || !params.destination) return;
    addRecentItinerary({
      title: parsed.title || `${params.destination} Trip`,
      destination: params.destination,
      duration: params.duration || '5',
      markdown: params.markdown,
      startingPoint,
      transportMode,
      markdownItineraryId: params.markdownItineraryId,
    });
  }, [params.markdown, params.destination, params.duration, params.markdownItineraryId, parsed.title, startingPoint, transportMode]);

  const shareItinerary = useCallback(async () => {
    try {
      await Share.share({
        title: parsed.title || `${params.destination} Itinerary`,
        message: params.markdown || `Check out my ${params.duration}-day ${params.destination} itinerary!`,
      });
    } catch (_) {
      // User cancelled
    }
  }, [parsed.title, params.markdown, params.destination, params.duration]);

  const sharePublicLink = useCallback(async () => {
    try {
      // Server returns { shareUrl, slug, expiresAt }. If the trip isn't yet
      // saved server-side, fall back to sharing the markdown directly.
      const tripId = params.markdownItineraryId;
      if (!tripId) {
        await shareItinerary();
        return;
      }
      const res: any = await generateShareLink(tripId, { duration: 7 });
      const url = res?.shareUrl || res?.url;
      if (!url) {
        await shareItinerary();
        return;
      }
      await Share.share({
        title: parsed.title || `${params.destination} Itinerary`,
        message: `${parsed.title || params.destination} — ${url}`,
        url,
      });
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Could not share', text2: err?.message });
    }
  }, [params.markdownItineraryId, params.destination, parsed.title, shareItinerary]);

  const copyAsCalendar = useCallback(async () => {
    try {
      const ics = generateICalendar({
        title: parsed.title || `${params.destination} Trip`,
        destination: params.destination,
        startDate: new Date().toISOString(),
        days: [],
        markdown: params.markdown,
      } as any);
      await Clipboard.setStringAsync(typeof ics === 'string' ? ics : String(ics));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({
        type: 'success',
        text1: 'Calendar (.ics) copied',
        text2: 'Paste into Apple Calendar / Google Calendar.',
      });
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Could not copy', text2: err?.message });
    }
  }, [parsed.title, params.destination, params.markdown]);

  // Show a share action sheet (iOS) or alert menu (Android) with the 3 options.
  const handleShare = useCallback(() => {
    const options = ['Share itinerary', 'Share public link', 'Copy as Calendar (.ics)', 'Cancel'];
    const cancelButtonIndex = options.length - 1;

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex },
        (idx) => {
          if (idx === 0) shareItinerary();
          else if (idx === 1) sharePublicLink();
          else if (idx === 2) copyAsCalendar();
        },
      );
    } else {
      Alert.alert('Share', 'Choose how to share this itinerary', [
        { text: 'Share text', onPress: shareItinerary },
        { text: 'Share public link', onPress: sharePublicLink },
        { text: 'Copy as Calendar', onPress: copyAsCalendar },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }, [shareItinerary, sharePublicLink, copyAsCalendar]);

  const handleDownloadPdf = useCallback(async () => {
    const res = await downloadItineraryPdf({
      markdown: params.markdown || '',
      title: parsed.title || `${params.destination} Trip`,
      destination: params.destination || '',
      duration: params.duration || '5',
    });
    if (!res.ok) {
      Alert.alert('Download failed', res.error || 'Could not create the PDF. Please try again.');
    }
  }, [params.markdown, params.destination, params.duration, parsed.title]);

  const handleBookmark = useCallback(async () => {
    try {
      await tripPlanningAPI.saveTrip({
        id: params.markdownItineraryId || `plan_${Date.now()}`,
        destination: params.destination,
        duration: Number(params.duration),
        transportMode: params.transportMode,
        markdown: params.markdown,
        title: parsed.title || `${params.destination} Trip`,
        savedAt: new Date().toISOString(),
        type: 'plan-a-trip',
      });
      setIsBookmarked(true);
    } catch (_) {
      // Silently fail
    }
  }, [params, parsed.title]);

  const handleGenerateStructured = useCallback(async (forceRegenerate = false) => {
    setStructuredLoading(true);
    try {
      // API only accepts car_bus | bike | flight, and the mode decides the whole
      // trip: 'car_bus' for Bangalore->Manali returns a 2000km overland drive via
      // Nagpur and Ambala, not the flight itinerary. Values reaching here can be
      // free text recovered from the guide header ("Flight", "Car / Bus"), so
      // normalise case and separators instead of silently falling back to road.
      const VALID_MODES = ['car_bus', 'bike', 'flight'];
      const norm = String(transportMode || '').trim().toLowerCase();
      const rawMode =
        norm.includes('flight') || norm.includes('plane') || norm.includes('air') ? 'flight'
        : norm.includes('bike') || norm.includes('motorcycle') ? 'bike'
        : norm.includes('car') || norm.includes('bus') || norm.includes('road') ? 'car_bus'
        : norm;
      const safeMode = VALID_MODES.includes(rawMode) ? rawMode : 'car_bus';
      console.log('[Timeline] mode:', JSON.stringify(transportMode), '->', safeMode, '| from:', startingPoint || '(none)');
      const response = await makeAPICall('/itinerary/generate', {
        method: 'POST',
        body: JSON.stringify({
          destination: params.destination,
          duration: Number(params.duration),
          startingPoint: startingPoint || undefined,
          transportMode: safeMode,
          // Without this the server's reuse fast-path returns the SAME stored
          // itinerary (one case was 11 weeks old), so Regenerate was a no-op
          // that still cost the user credits.
          ...(forceRegenerate ? { forceRegenerate: true } : {}),
          preferences: {
            budget: 'moderate',
            interests: [],
            travelStyle: 'relaxed',
            groupType: 'general',
          },
        }),
        timeout: 60000,
      });

      const extractItinerary = (payload: any) =>
        payload?.data?.data?.itinerary || payload?.data?.itinerary || payload?.itinerary || payload?.data;

      // If the itinerary came back inline, use it.
      const inline = extractItinerary(response);
      if (inline && (inline.days || inline.itinerary)) {
        setStructuredData(inline.itinerary || inline);
        return;
      }

      // Otherwise it's an async job — poll the status URL until completed.
      const pollUrl: string | undefined = response?.pollUrl;
      const interval = response?.pollInterval || 2000;
      console.log('[Timeline] generate response:', JSON.stringify({ success: response?.success, status: response?.status, pollUrl, hasInline: !!inline }));
      if (pollUrl) {
        // makeAPICall already prefixes the base URL (which ends in /api).
        const endpoint = pollUrl.replace(/^\/api/, '');
        const maxTries = 40; // ~80s
        for (let i = 0; i < maxTries; i++) {
          await new Promise((r) => setTimeout(r, interval));
          let poll: any;
          try {
            poll = await makeAPICall(endpoint);
          } catch (err: any) {
            console.warn('[Timeline] poll error:', err?.message);
            continue;
          }
          console.log('[Timeline] poll', i, 'status:', poll?.status);
          if (poll?.status === 'completed') {
            const it = extractItinerary(poll);
            const finalData = it?.days ? it : (it?.itinerary || it);
            console.log('[Timeline] completed. days:', finalData?.days?.length);
            setStructuredData(finalData);
            return;
          }
          if (poll?.status === 'failed') {
            console.warn('[Timeline] generation failed');
            break;
          }
        }
        console.warn('[Timeline] polling timed out');
      }
    } catch (e: any) {
      console.warn('[Timeline] error:', e?.message);
    } finally {
      setStructuredLoading(false);
    }
  }, [params.destination, params.duration, startingPoint, transportMode]);

  // Regenerate on demand. Without this the timeline generates exactly once and
  // any wrong result — one produced before the origin/transport fix, or a stale
  // cached trip — is stuck on screen with no way to retry.
  const handleRegenerate = useCallback(() => {
    setStructuredData(null);
    handleGenerateStructured(true);
  }, [handleGenerateStructured]);

  // Auto-switch to timeline tab triggers generation
  const handleTabChange = useCallback((tab: TabType) => {
    setActiveTab(tab);
    if (tab === 'timeline' && !structuredData && !structuredLoading) {
      handleGenerateStructured();
    }
  }, [structuredData, structuredLoading, handleGenerateStructured]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, shadow.sm, { backgroundColor: themeColors.surface }]}>
        <TouchableOpacity
          onPress={() => goBack()}
          style={styles.headerButton}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={22} color={themeColors.text} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: themeColors.text }]} numberOfLines={1}>
            {parsed.title || params.destination || 'Itinerary'}
          </Text>
          <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
            {params.duration} {Number(params.duration) === 1 ? 'day' : 'days'} {'\u2022'} {params.destination}
          </Text>
        </View>

        <TouchableOpacity
          onPress={handleDownloadPdf}
          style={styles.headerButton}
          activeOpacity={0.7}
        >
          <Ionicons name="download-outline" size={20} color={themeColors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleShare}
          style={styles.headerButton}
          activeOpacity={0.7}
        >
          <Ionicons name="share-outline" size={20} color={themeColors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleBookmark}
          style={styles.headerButton}
          activeOpacity={0.7}
        >
          <Ionicons
            name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
            size={20}
            color={isBookmarked ? '#06B6D4' : themeColors.text}
          />
        </TouchableOpacity>
      </View>

      {/* Tab Bar */}
      <View style={[styles.tabBar, { backgroundColor: themeColors.surface, borderBottomColor: themeColors.border }]}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'guide' && styles.tabActive]}
          onPress={() => handleTabChange('guide')}
          activeOpacity={0.7}
        >
          <Ionicons
            name="book-outline"
            size={16}
            color={activeTab === 'guide' ? '#06B6D4' : themeColors.textSecondary}
          />
          <Text style={[styles.tabText, { color: themeColors.textSecondary }, activeTab === 'guide' && styles.tabTextActive]}>
            Travel Guide
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'timeline' && styles.tabActive]}
          onPress={() => handleTabChange('timeline')}
          activeOpacity={0.7}
        >
          <Ionicons
            name="git-branch-outline"
            size={16}
            color={activeTab === 'timeline' ? '#06B6D4' : themeColors.textSecondary}
          />
          <Text style={[styles.tabText, { color: themeColors.textSecondary }, activeTab === 'timeline' && styles.tabTextActive]}>
            Timeline
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'essentials' && styles.tabActive]}
          onPress={() => handleTabChange('essentials')}
          activeOpacity={0.7}
        >
          <Ionicons
            name="briefcase-outline"
            size={16}
            color={activeTab === 'essentials' ? '#06B6D4' : themeColors.textSecondary}
          />
          <Text style={[styles.tabText, { color: themeColors.textSecondary }, activeTab === 'essentials' && styles.tabTextActive]}>
            Essentials
          </Text>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {activeTab === 'guide' ? (
        <MarkdownItineraryView
          parsed={parsed}
          destination={params.destination || ''}
          duration={params.duration || '5'}
          transportMode={params.transportMode || 'flight'}
        />
      ) : activeTab === 'essentials' ? (
        <TripEssentials destination={params.destination || ''} />
      ) : (
        <View style={{ flex: 1 }}>
          {structuredData && !structuredLoading ? (
            <TouchableOpacity
              style={styles.regenerateBtn}
              onPress={handleRegenerate}
              accessibilityRole="button"
              accessibilityLabel="Regenerate timeline"
              activeOpacity={0.7}
            >
              <Ionicons name="refresh" size={14} color="#06B6D4" />
              <Text style={styles.regenerateText}>Regenerate timeline</Text>
            </TouchableOpacity>
          ) : null}
          <StructuredTimelineView
            structuredData={structuredData}
            destination={params.destination || ''}
            loading={structuredLoading}
            onGenerateStructured={handleRegenerate}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  regenerateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginHorizontal: spacing.lg, marginTop: spacing.md, paddingVertical: 10,
    borderRadius: 999, borderWidth: 1, borderColor: '#06B6D4',
  },
  regenerateText: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, color: '#06B6D4' },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    gap: 2,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  headerTitle: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  headerSubtitle: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    marginTop: 1,
  },

  // Tab Bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[200],
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: '#06B6D4',
  },
  tabText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: '#06B6D4',
    fontWeight: fontWeight.semibold,
  },
});

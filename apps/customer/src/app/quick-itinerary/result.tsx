// Quick Itinerary result — renders a generated (or fetched) itinerary using the
// shared MarkdownItineraryView. Accepts either inline `data` (from generation),
// or an `id` to fetch, plus graceful loading/error states.
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Share,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Share2, AlertCircle } from 'lucide-react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  useTheme,
  colors,
  spacing,
  fontSize,
  fontWeight,
  borderRadius,
  Button,
} from '@prayana/shared-ui';
import { itineraryAPI, makeAPICall } from '@prayana/shared-services';
import { parseMarkdown } from '../../utils/markdownParser';
import { MarkdownItineraryView } from '../../components/trip/MarkdownItineraryView';
import { StructuredTimelineView } from '../../components/trip/StructuredTimelineView';
import { TripEssentials } from '../../components/trip/TripEssentials';
import { downloadItineraryPdf } from '../../utils/itineraryPdf';
import { addRecentItinerary } from '../../utils/recentItineraries';
import { goBack } from '../../lib/goBack';

type TabType = 'guide' | 'timeline' | 'essentials';

// Pull a markdown string out of whatever shape the API returns.
function extractMarkdown(result: any): string {
  if (!result) return '';
  if (typeof result === 'string') return result;
  return (
    result.content ||
    result.markdown ||
    result.markdownContent ||
    result.data?.content ||
    result.data?.markdown ||
    result.itinerary?.content ||
    ''
  );
}

export default function QuickItineraryResultScreen() {
  const { themeColors } = useTheme();
  const params = useLocalSearchParams<{
    data?: string;
    id?: string;
    destination?: string;
    duration?: string;
    startingPoint?: string;
    transportMode?: string;
    error?: string;
  }>();

  const destination = params.destination || 'Your Trip';
  const duration = params.duration || '3';
  // Prefer the params, but fall back to the guide's own header — an itinerary
  // opened before those params existed (or restored from history) still has
  // "**From:** Bangalore" and "**Transport:** flight" in its markdown, and
  // without them the timeline silently regenerates a different trip.
  const markdownForMeta = params.data ? (() => {
    try { return JSON.parse(params.data)?.markdown || ''; } catch { return ''; }
  })() : '';
  const startingPoint =
    params.startingPoint || markdownForMeta.match(/\*\*From:\*\*\s*([^\n*]+)/)?.[1]?.trim() || '';
  const transportMode =
    params.transportMode || markdownForMeta.match(/\*\*Transport:\*\*\s*([^\n*]+)/)?.[1]?.trim() || '';

  const [markdown, setMarkdown] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(params.error || null);
  const [activeTab, setActiveTab] = useState<TabType>('guide');
  const [structuredData, setStructuredData] = useState<any>(null);
  const [structuredLoading, setStructuredLoading] = useState(false);

  // Resolve content: inline data first, otherwise fetch by id.
  useEffect(() => {
    if (params.error) return;
    if (params.data) {
      try {
        const parsedData = JSON.parse(params.data);
        setMarkdown(extractMarkdown(parsedData));
      } catch {
        setMarkdown(String(params.data));
      }
      return;
    }
    if (params.id) {
      let active = true;
      setLoading(true);
      (async () => {
        try {
          const res = await itineraryAPI.getById(params.id!);
          const item = res?.data?.[0] || res?.data || res;
          const md =
            extractMarkdown(item) ||
            (item?.markdownItineraryId
              ? extractMarkdown(await itineraryAPI.getMarkdown(item.markdownItineraryId))
              : '');
          if (active) setMarkdown(md);
        } catch (e: any) {
          if (active) setError(e?.message || 'Failed to load itinerary');
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }
  }, [params.data, params.id, params.error]);

  const parsed = useMemo(() => parseMarkdown(markdown || ''), [markdown]);

  // Auto-save to local "Recent Itineraries" history once content is ready.
  useEffect(() => {
    if (!markdown || !destination) return;
    addRecentItinerary({
      title: parsed.title || `${destination} Trip`,
      destination,
      duration,
      markdown,
      startingPoint,
      transportMode,
      markdownItineraryId: params.id,
    });
  }, [markdown, destination, duration, parsed.title, params.id, startingPoint, transportMode]);

  const handleShare = useCallback(async () => {
    try {
      await Share.share({
        title: parsed.title || `${destination} Itinerary`,
        message:
          markdown || `Check out my ${duration}-day ${destination} itinerary on Prayana!`,
      });
    } catch (e) {
      // user cancelled — ignore
    }
  }, [parsed.title, markdown, destination, duration]);

  const handleDownloadPdf = useCallback(async () => {
    const res = await downloadItineraryPdf({
      markdown: markdown || '',
      title: parsed.title || `${destination} Trip`,
      destination,
      duration,
    });
    if (!res.ok) {
      Alert.alert('Download failed', res.error || 'Could not create the PDF. Please try again.');
    }
  }, [markdown, parsed.title, destination, duration]);

  // Generate structured timeline data on first switch to the Timeline tab.
  const handleGenerateStructured = useCallback(async (forceRegenerate = false) => {
    setStructuredLoading(true);
    try {
      // This used to hardcode car_bus and omit the origin entirely, so a
      // Bangalore->Manali flight came back as a road trip between two unrelated
      // cities: the backend was told only "Manali, 5 days, by road" and filled
      // in a plausible drive. Send the trip the user actually asked for.
      // The mode decides the whole trip: 'car_bus' for Bangalore->Manali returns
      // a 2000km overland drive via Nagpur, not the flight itinerary. Values can
      // be free text recovered from the guide header ("Flight", "Car / Bus"), so
      // normalise rather than silently falling back to road.
      const VALID_MODES = ['car_bus', 'bike', 'flight'];
      const norm = String(transportMode || '').trim().toLowerCase();
      const rawMode =
        norm.includes('flight') || norm.includes('plane') || norm.includes('air') ? 'flight'
        : norm.includes('bike') || norm.includes('motorcycle') ? 'bike'
        : norm.includes('car') || norm.includes('bus') || norm.includes('road') ? 'car_bus'
        : norm;
      const safeMode = VALID_MODES.includes(rawMode) ? rawMode : 'car_bus';
      const response = await makeAPICall('/itinerary/generate', {
        method: 'POST',
        body: JSON.stringify({
          destination,
          duration: Number(duration),
          transportMode: safeMode,
          ...(startingPoint ? { startingPoint } : {}),
          // Without this the server's reuse fast-path returns the SAME stored
          // itinerary (one case was 11 weeks old), so Regenerate was a no-op
          // that still cost the user credits.
          ...(forceRegenerate ? { forceRegenerate: true } : {}),
          preferences: { budget: 'moderate', interests: [], travelStyle: 'relaxed', groupType: 'general' },
        }),
        timeout: 60000,
      });
      const extractItinerary = (payload: any) =>
        payload?.data?.data?.itinerary || payload?.data?.itinerary || payload?.itinerary || payload?.data;
      const inline = extractItinerary(response);
      if (inline && (inline.days || inline.itinerary)) {
        setStructuredData(inline.itinerary || inline);
        return;
      }
      const pollUrl: string | undefined = response?.pollUrl;
      const interval = response?.pollInterval || 2000;
      if (pollUrl) {
        const endpoint = pollUrl.replace(/^\/api/, '');
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, interval));
          let poll: any;
          try { poll = await makeAPICall(endpoint); } catch { continue; }
          if (poll?.status === 'completed') {
            const it = extractItinerary(poll);
            setStructuredData(it?.days ? it : (it?.itinerary || it));
            return;
          }
          if (poll?.status === 'failed') break;
        }
      }
    } catch (e: any) {
      // leave structuredData null — the Timeline view shows a generate prompt
    } finally {
      setStructuredLoading(false);
    }
  }, [destination, duration, startingPoint, transportMode]);

  // Regenerate on demand. Without this the timeline generates exactly once and
  // any wrong result — e.g. one produced before the origin/transport fix, or a
  // stale cached trip — is stuck on screen with no way to retry.
  const handleRegenerate = useCallback(() => {
    setStructuredData(null);
    handleGenerateStructured(true);
  }, [handleGenerateStructured]);

  const handleTabChange = useCallback((tab: TabType) => {
    setActiveTab(tab);
    if (tab === 'timeline' && !structuredData && !structuredLoading) {
      handleGenerateStructured();
    }
  }, [structuredData, structuredLoading, handleGenerateStructured]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: themeColors.background }]}
      edges={['top']}
    >
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: themeColors.border }]}>
        <TouchableOpacity onPress={() => goBack()} style={styles.iconBtn}>
          <ChevronLeft size={26} color={themeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: themeColors.text }]} numberOfLines={1}>
          {destination}
        </Text>
        <TouchableOpacity onPress={handleDownloadPdf} style={styles.iconBtn} disabled={!markdown}>
          <Ionicons
            name="download-outline"
            size={20}
            color={markdown ? themeColors.text : themeColors.textTertiary}
          />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleShare} style={styles.iconBtn} disabled={!markdown}>
          <Share2
            size={22}
            color={markdown ? themeColors.text : themeColors.textTertiary}
          />
        </TouchableOpacity>
      </View>

      {/* Body */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary[500]} size="large" />
          <Text style={[styles.centerText, { color: themeColors.textSecondary }]}>
            Loading your itinerary…
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <AlertCircle size={48} color={colors.error} />
          <Text style={[styles.centerTitle, { color: themeColors.text }]}>
            Couldn’t generate itinerary
          </Text>
          <Text style={[styles.centerText, { color: themeColors.textSecondary }]}>
            {error}
          </Text>
          <Button
            title="Try Again"
            onPress={() => goBack()}
            variant="primary"
            style={{ marginTop: spacing.lg }}
          />
        </View>
      ) : !markdown ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary[500]} size="large" />
          <Text style={[styles.centerText, { color: themeColors.textSecondary }]}>
            Preparing your plan…
          </Text>
        </View>
      ) : (
        <>
          {/* Tab Bar — Travel Guide · Timeline · Essentials */}
          <View style={[styles.tabBar, { backgroundColor: themeColors.surface, borderBottomColor: themeColors.border }]}>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'guide' && styles.tabActive]}
              onPress={() => handleTabChange('guide')}
              activeOpacity={0.7}
            >
              <Ionicons name="book-outline" size={16} color={activeTab === 'guide' ? '#06B6D4' : themeColors.textSecondary} />
              <Text style={[styles.tabText, { color: themeColors.textSecondary }, activeTab === 'guide' && styles.tabTextActive]}>
                Travel Guide
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'timeline' && styles.tabActive]}
              onPress={() => handleTabChange('timeline')}
              activeOpacity={0.7}
            >
              <Ionicons name="git-branch-outline" size={16} color={activeTab === 'timeline' ? '#06B6D4' : themeColors.textSecondary} />
              <Text style={[styles.tabText, { color: themeColors.textSecondary }, activeTab === 'timeline' && styles.tabTextActive]}>
                Timeline
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'essentials' && styles.tabActive]}
              onPress={() => handleTabChange('essentials')}
              activeOpacity={0.7}
            >
              <Ionicons name="briefcase-outline" size={16} color={activeTab === 'essentials' ? '#06B6D4' : themeColors.textSecondary} />
              <Text style={[styles.tabText, { color: themeColors.textSecondary }, activeTab === 'essentials' && styles.tabTextActive]}>
                Essentials
              </Text>
            </TouchableOpacity>
          </View>

          {/* Tab Content */}
          {activeTab === 'guide' ? (
            <MarkdownItineraryView
              parsed={parsed}
              destination={destination}
              duration={duration}
              transportMode="mixed"
            />
          ) : activeTab === 'essentials' ? (
            <TripEssentials destination={destination} />
          ) : (
            <View style={{ flex: 1 }}>
              {structuredData && !structuredLoading ? (
                <TouchableOpacity
                  style={styles.regenerateBtn}
                  onPress={handleRegenerate}
                  accessibilityRole="button"
                  accessibilityLabel="Regenerate timeline"
                >
                  <Ionicons name="refresh" size={14} color="#06B6D4" />
                  <Text style={styles.regenerateText}>Regenerate timeline</Text>
                </TouchableOpacity>
              ) : null}
              <StructuredTimelineView
                structuredData={structuredData}
                destination={destination}
                loading={structuredLoading}
                onGenerateStructured={handleRegenerate}
              />
            </View>
          )}
        </>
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
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  iconBtn: { padding: spacing.xs },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    marginHorizontal: spacing.sm,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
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
  tabActive: { borderBottomColor: '#06B6D4' },
  tabText: { fontSize: fontSize.sm, fontWeight: fontWeight.medium },
  tabTextActive: { color: '#06B6D4', fontWeight: fontWeight.semibold },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  centerTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    marginTop: spacing.md,
  },
  centerText: {
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});

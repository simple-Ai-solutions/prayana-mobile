import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  FlatList,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
// RN's own touchables, NOT gesture-handler's: this renders inside a React
// Native <Modal>, which mounts in a separate native view hierarchy outside
// the GestureHandlerRootView, so gesture-handler touchables get no taps.
import { TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, fontWeight, spacing, borderRadius, shadow, useTheme } from '@prayana/shared-ui';
import { useCreateTripStore } from '@prayana/shared-stores';
import { makeAPICall } from '@prayana/shared-services';
import { ViewOnlyBanner, useIsViewer } from '../../components/trip/ViewOnlyBanner';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { useDebounce, useCollaboration } from '@prayana/shared-hooks';
import type { BottomModalRef } from '../../components/common/BottomModal';
import CollaboratorAvatars from '../../components/trip/CollaboratorAvatars';
import InviteSheet from '../../components/trip/InviteSheet';
import { goBack } from '../../lib/goBack';

// ─── Cyan/sky-blue accent palette (PWA theme) ────────────────────────────────
const P = {
  50: '#F4F4F5', 100: '#EDEDEE', 200: '#D4D4D8', 300: '#A1A1AA',
  400: '#3F3F46', 500: '#111111', 600: '#111111', 700: '#111111',
};

// ─── Types ───────────────────────────────────────────────────────────────────

interface SearchResult {
  id?: string;
  name: string;
  country?: string;
  description?: string;
  image?: string;
  location?: string;
}

interface AISuggestion {
  name: string;
  country?: string;
  description?: string;
  image?: string;
  suggestedDays?: number;
  reason?: string;
}

/** Normalize API autocomplete result to SearchResult shape */
function normalizeSearchResult(item: any, fallbackQuery?: string): SearchResult {
  return {
    id: item._id || item.id || item.placeId || `${(item.name || item.text || '').toLowerCase()}-${Date.now()}`,
    name: item.name || item.text || item.shortName || item.description || fallbackQuery || 'Unknown',
    country: item.country || item.location || item.secondary_text || '',
    description: item.description || item.shortDescription || '',
    image: item.image || item.imageUrls?.[0] || item.images?.[0]?.url || '',
    location: item.location || '',
  };
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function DestinationsScreen() {
  const router = useRouter();
  const isViewer = useIsViewer();
  const { themeColors, isDarkMode } = useTheme();

  // Store state
  const destinations = useCreateTripStore((s: any) => s.destinations) as any[];


  const startDate = useCreateTripStore((s) => s.startDate);
  const endDate = useCreateTripStore((s) => s.endDate);

  // Store actions
  const addDestination = useCreateTripStore((s) => s.addDestination);
  const removeDestination = useCreateTripStore((s) => s.removeDestination);
  const setDestinationDuration = useCreateTripStore((s) => s.setDestinationDuration);
  const setCurrentStep = useCreateTripStore((s) => s.setCurrentStep);
  const tripId = useCreateTripStore((s) => s.tripId);
  const tempTripId = useCreateTripStore((s) => s.tempTripId);

  // Collaboration
  const activeTripId = tripId || tempTripId;
  useCollaboration(activeTripId);
  const inviteSheetRef = useRef<BottomModalRef>(null);

  // Local UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [error, setError] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);

  // Self-heal destination photos, mirroring the web's DestinationsStep.
  // Only the search path attaches an image: a stop added by name (AI
  // suggestion, restored trip, or a backend row with no match) arrives with
  // none, so the card fell back to a generic pin while search-added stops
  // showed a real photo. Look the missing ones up by name and keep the result
  // here rather than writing a fabricated field into the trip store.
  const [destImages, setDestImages] = useState<Record<string, string>>({});
  const triedImages = useRef<Set<string>>(new Set());

  useEffect(() => {
    // Suggestion pills need thumbnails too — same lookup, same cache, so a
    // suggestion already resolved as a destination costs nothing.
    const pool = [...(destinations || []), ...(aiSuggestions || [])];
    const missing = pool.filter(
      (d: any) => d?.name && !d.image && !destImages[d.name] && !triedImages.current.has(d.name),
    );
    if (missing.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const d of missing) {
        if (cancelled) break;
        triedImages.current.add(d.name);
        try {
          const res: any = await makeAPICall(
            `/destinations/search?q=${encodeURIComponent(d.name)}&limit=1`,
          );
          const row = Array.isArray(res?.data) ? res.data[0] : null;
          let img = row?.imageUrl || row?.image;
          if (!img && Array.isArray(row?.images)) {
            img = typeof row.images[0] === 'string' ? row.images[0] : row.images[0]?.url;
          }
          if (img && !cancelled) {
            const url = normalizeImageUrl(img);
            if (url) setDestImages((prev) => ({ ...prev, [d.name]: url }));
          }
        } catch {
          // leave the placeholder — a missing photo must not break the step
        }
      }
    })();
    return () => { cancelled = true; };
  }, [destinations, aiSuggestions]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A destination's photo: its own, else one resolved by name. */
  const imageFor = useCallback(
    (d: any) => d?.image || destImages[d?.name] || '',
    [destImages],
  );
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const searchInputRef = useRef<TextInput>(null);

  // Debounced search query
  const debouncedQuery = useDebounce(searchQuery, 300);

  // ─── Derived values ───

  const totalTripDays = (() => {
    if (!startDate || !endDate) return 0;
    const start = new Date(startDate);
    const end = new Date(endDate);
    return Math.ceil((end.getTime() - start.getTime()) / 86400000) + 1;
  })();

  const assignedDays = destinations.reduce((sum, d) => sum + (d.duration || 0), 0);
  const remainingDays = totalTripDays - assignedDays;

  // ─── Search Logic ───

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.trim().length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }

    let cancelled = false;

    const performSearch = async () => {
      setIsSearching(true);
      try {
        const response = await makeAPICall(
          `/destinations/global-autocomplete?q=${encodeURIComponent(debouncedQuery.trim())}&limit=8`,
          { timeout: 25000 }
        );

        if (cancelled) return;

        if (response.success && Array.isArray(response.data) && response.data.length > 0) {
          setSearchResults(response.data.map((item: any) => normalizeSearchResult(item, debouncedQuery)));
          setShowResults(true);
        } else {
          // Try fallback search endpoint
          await tryFallbackSearch(debouncedQuery.trim(), cancelled);
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Destination search failed:', err);
        await tryFallbackSearch(debouncedQuery.trim(), cancelled);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    };

    const tryFallbackSearch = async (query: string, isCancelled: boolean) => {
      try {
        const fallback = await makeAPICall('/destinations/search', {
          method: 'POST',
          body: JSON.stringify({
            location: query,
            page: 1,
            limit: 8,
            stream: false,
          }),
          timeout: 25000,
        });

        if (isCancelled) return;

        if (fallback.success && Array.isArray(fallback.data) && fallback.data.length > 0) {
          setSearchResults(fallback.data.map((item: any) => normalizeSearchResult(item, query)));
          setShowResults(true);
        } else {
          setSearchResults([]);
          setShowResults(true); // Show "no results" or custom add option
        }
      } catch {
        setSearchResults([]);
        setShowResults(true);
      }
    };

    performSearch();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  // ─── Handlers ───

  // ─── AI Destination Suggestions ───

  const fetchAISuggestions = useCallback(async () => {
    if (destinations.length === 0) {
      setAiSuggestions([]);
      return;
    }

    setIsLoadingAI(true);
    try {
      const tripType = useCreateTripStore.getState().tripType;
      const budget = useCreateTripStore.getState().budget;
      const response = await makeAPICall('/trip-suggestions/destinations', {
        method: 'POST',
        body: JSON.stringify({
          destinations: destinations.map((d) => ({ name: d.name, country: d.country, duration: d.duration })),
          tripType: tripType || 'leisure',
          budget: budget || 'medium',
        }),
        timeout: 30000,
      });

      if (response.success && Array.isArray(response.data)) {
        // Filter out already-added destinations
        const existingNames = new Set(destinations.map((d) => d.name.toLowerCase()));
        const filtered = response.data
          .filter((s: any) => !existingNames.has((s.name || '').toLowerCase()))
          .slice(0, 5);
        setAiSuggestions(filtered);
      }
    } catch {
      // AI suggestions are optional — fail silently
    } finally {
      setIsLoadingAI(false);
    }
  }, [destinations]);

  // Fetch AI suggestions when destinations change
  useEffect(() => {
    if (destinations.length > 0) {
      const timer = setTimeout(fetchAISuggestions, 1000);
      return () => clearTimeout(timer);
    } else {
      setAiSuggestions([]);
    }
  }, [destinations.length]);

  const handleAddAISuggestion = useCallback(
    (suggestion: AISuggestion) => {
      const alreadyAdded = destinations.some(
        (d) => d.name.toLowerCase() === suggestion.name.toLowerCase()
      );
      if (alreadyAdded) return;

      addDestination({
        name: suggestion.name,
        country: suggestion.country || '',
        description: suggestion.description || '',
        image: suggestion.image || '',
        duration: suggestion.suggestedDays || Math.max(1, remainingDays > 0 ? Math.min(remainingDays, 2) : 2),
      });

      // Remove from suggestions
      setAiSuggestions((prev) => prev.filter((s) => s.name !== suggestion.name));
    },
    [destinations, addDestination, remainingDays]
  );

  const handleSelectResult = useCallback(
    (result: SearchResult) => {
      // Check for duplicates
      const alreadyAdded = destinations.some(
        (d) => d.name.toLowerCase() === result.name.toLowerCase()
      );
      if (alreadyAdded) {
        setError(`${result.name} is already added`);
        setTimeout(() => setError(''), 2000);
        return;
      }

      addDestination({
        name: result.name,
        country: result.country || '',
        description: result.description || '',
        image: result.image || '',
        duration: Math.max(1, remainingDays > 0 ? Math.min(remainingDays, 2) : 1),
      });

      setSearchQuery('');
      setSearchResults([]);
      setShowResults(false);
      Keyboard.dismiss();
    },
    [destinations, addDestination, remainingDays]
  );

  const handleAddCustom = useCallback(() => {
    const customName = searchQuery.trim();
    if (!customName) return;

    const alreadyAdded = destinations.some(
      (d) => d.name.toLowerCase() === customName.toLowerCase()
    );
    if (alreadyAdded) {
      setError(`${customName} is already added`);
      setTimeout(() => setError(''), 2000);
      return;
    }

    addDestination({
      name: customName,
      country: '',
      description: '',
      image: '',
      duration: Math.max(1, remainingDays > 0 ? Math.min(remainingDays, 2) : 1),
    });

    setSearchQuery('');
    setSearchResults([]);
    setShowResults(false);
    Keyboard.dismiss();
  }, [searchQuery, destinations, addDestination, remainingDays]);

  const handleRemoveDestination = useCallback(
    (index: number) => {
      removeDestination(index);
    },
    [removeDestination]
  );

  const handleDurationChange = useCallback(
    (index: number, delta: number) => {
      const current = destinations[index]?.duration || 1;
      const newDuration = current + delta;
      if (newDuration < 1) return;

      // Check if total doesn't exceed trip length (allow if no dates set)
      if (totalTripDays > 0) {
        const otherDays = assignedDays - current;
        if (otherDays + newDuration > totalTripDays) return;
      }

      setDestinationDuration(index, newDuration);
    },
    [destinations, totalTripDays, assignedDays, setDestinationDuration]
  );

  const handleNext = useCallback(() => {
    if (destinations.length === 0) {
      setError('Please add at least one destination');
      setTimeout(() => setError(''), 3000);
      return;
    }
    setCurrentStep(3);
    router.push('/trip/planner');
  }, [destinations, setCurrentStep, router]);

  const handleBack = useCallback(() => {
    setCurrentStep(1);
    goBack();
  }, [setCurrentStep, router]);

  // ─── Render Search Result Item ───

  const renderSearchResult = useCallback(
    ({ item }: { item: SearchResult }) => (
      <TouchableOpacity
        style={styles.searchResultItem}
        onPress={() => handleSelectResult(item)}
        activeOpacity={0.7}
      >
        <View style={styles.searchResultIcon}>
          <Ionicons name="location" size={18} color={P[500]} />
        </View>
        <View style={styles.searchResultContent}>
          <Text style={[styles.searchResultName, { color: themeColors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.country ? (
            <Text style={[styles.searchResultCountry, { color: themeColors.textTertiary }]} numberOfLines={1}>
              {item.country}
            </Text>
          ) : null}
        </View>
        <Ionicons name="add-circle-outline" size={22} color={P[500]} />
      </TouchableOpacity>
    ),
    [handleSelectResult]
  );

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: themeColors.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* ── Header ── */}
        <View style={[styles.header, { backgroundColor: themeColors.background, borderBottomColor: themeColors.border }]}>
          <TouchableOpacity onPress={handleBack} style={[styles.backButton, { backgroundColor: themeColors.surface }]} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="arrow-back" size={24} color={themeColors.text} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.stepIndicator}>Step 2 of 4</Text>
            <Text style={[styles.headerTitle, { color: themeColors.text }]}>Destinations</Text>
          </View>
          <View style={styles.headerRight}>
            <CollaboratorAvatars onPress={() => inviteSheetRef.current?.expand()} />
            <TouchableOpacity
              style={styles.inviteBtn}
              onPress={() => inviteSheetRef.current?.expand()}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="person-add-outline" size={16} color={P[500]} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Step Navigation ── */}
        <View style={[styles.stepNav, { backgroundColor: themeColors.background, borderBottomColor: themeColors.border }]}>
          {[
            { step: 1, label: 'Setup', route: '/trip/setup' },
            { step: 2, label: 'Destinations', route: null },
            { step: 3, label: 'Planner', route: '/trip/planner' },
            { step: 4, label: 'Review', route: '/trip/review' },
          ].map((item, idx) => {
            const isCurrent = item.step === 2;
            const isCompleted = item.step < 2;
            return (
              <React.Fragment key={item.step}>
                {idx > 0 && (
                  <View style={[styles.stepConnector, (isCompleted || isCurrent) && styles.stepConnectorActive]} />
                )}
                <TouchableOpacity
                  style={[
                    styles.stepDot,
                    isCompleted && styles.stepDotCompleted,
                    isCurrent && styles.stepDotCurrent,
                  ]}
                  onPress={() => {
                    if (item.route && item.step !== 2) {
                      setCurrentStep(item.step);
                      if (item.step < 2) {
                        goBack();
                      } else {
                        router.push(item.route as any);
                      }
                    }
                  }}
                  disabled={isCurrent}
                  activeOpacity={0.7}
                >
                  {isCompleted ? (
                    <Ionicons name="checkmark" size={10} color="#ffffff" />
                  ) : (
                    <Text style={[styles.stepDotText, isCurrent && styles.stepDotTextCurrent]}>
                      {item.step}
                    </Text>
                  )}
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </View>
        <ViewOnlyBanner />

        {/* ── Search Bar ── (viewers can't add places) */}
        {!isViewer && (
        <View style={styles.searchContainer}>
          <View style={[styles.searchInputWrapper, { backgroundColor: themeColors.inputBackground, borderColor: themeColors.border }]}>
            <Ionicons name="search" size={18} color={themeColors.textTertiary} />
            <TextInput
              ref={searchInputRef}
              style={[styles.searchInput, { color: themeColors.text }]}
              placeholder="Search a place, e.g. Goa"
              placeholderTextColor={themeColors.textTertiary}
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (text.length >= 2) setShowResults(true);
              }}
              returnKeyType="search"
              autoCorrect={false}
            />
            {isSearching && <ActivityIndicator size="small" color={P[500]} />}
            {searchQuery.length > 0 && !isSearching && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setShowResults(false);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={18} color={themeColors.textTertiary} />
              </TouchableOpacity>
            )}
          </View>

          {/* ── Search Results Dropdown ── */}
          {showResults && (searchResults.length > 0 || (debouncedQuery.length >= 2 && !isSearching)) && (
            <View style={[styles.searchDropdown, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
              {/* Add as custom destination (always shown when typing) */}
              {debouncedQuery.trim().length >= 2 && (
                <TouchableOpacity
                  style={styles.customAddItem}
                  onPress={handleAddCustom}
                  activeOpacity={0.7}
                >
                  <View style={styles.customAddIcon}>
                    <Ionicons name="add" size={18} color="#ffffff" />
                  </View>
                  <View style={styles.searchResultContent}>
                    <Text style={styles.customAddText}>Add "{debouncedQuery.trim()}"</Text>
                    <Text style={styles.customAddSubtext}>as custom destination</Text>
                  </View>
                  <Ionicons name="arrow-forward-circle" size={22} color={P[500]} />
                </TouchableOpacity>
              )}

              {searchResults.length > 0 && (
                <>
                  <View style={styles.searchDivider} />
                  <FlatList
                    data={searchResults}
                    renderItem={renderSearchResult}
                    keyExtractor={(item, idx) => item.id || `${item.name}-${idx}`}
                    keyboardShouldPersistTaps="handled"
                    style={styles.searchResultsList}
                    ItemSeparatorComponent={() => <View style={styles.searchDivider} />}
                  />
                </>
              )}

              {searchResults.length === 0 && debouncedQuery.length >= 2 && !isSearching && (
                <View style={styles.noResultsContainer}>
                  <Text style={styles.noResultsText}>No database results for "{debouncedQuery}"</Text>
                  <Text style={[styles.noResultsText, { fontSize: fontSize.xs }]}>Tap above to add as custom destination</Text>
                </View>
              )}
            </View>
          )}
        </View>
        )}

        {/* ── Error Message ── */}
        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="warning-outline" size={16} color={colors.error} />
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        {/* ── Days Progress ── */}
        {totalTripDays > 0 && (
          <View style={styles.daysProgress}>
            <View style={styles.daysProgressBar}>
              <View
                style={[
                  styles.daysProgressFill,
                  {
                    width: `${Math.min((assignedDays / totalTripDays) * 100, 100)}%`,
                    backgroundColor:
                      assignedDays > totalTripDays ? colors.error : P[500],
                  },
                ]}
              />
            </View>
            <Text
              style={[
                styles.daysProgressText,
                { color: themeColors.textSecondary },
                assignedDays > totalTripDays && { color: colors.error },
              ]}
            >
              {assignedDays} of {totalTripDays} days assigned
              {remainingDays > 0 ? ` (${remainingDays} remaining)` : ''}
              {remainingDays < 0 ? ` (${Math.abs(remainingDays)} over)` : ''}
            </Text>
          </View>
        )}

        {/* ── Destinations List ── */}
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {destinations.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="map-outline" size={56} color={colors.gray[300]} />
              <Text style={[styles.emptyTitle, { color: themeColors.textSecondary }]}>No destinations yet</Text>
              <Text style={[styles.emptySubtitle, { color: themeColors.textTertiary }]}>
                Search and add destinations for your trip
              </Text>
            </View>
          ) : (
            destinations.map((dest, index) => (
              <View key={`${dest.name}-${index}`} style={[styles.destCard, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
                <View style={styles.destCardHeader}>
                  {/* Destination image thumbnail with order badge overlay */}
                  <View style={styles.destImageContainer}>
                    {imageFor(dest) ? (
                      <Image
                        source={{ uri: imageFor(dest) }}
                        style={styles.destImage}
                        contentFit="cover"
                        transition={200}
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <View style={[styles.destImage, styles.destImagePlaceholder]}>
                        <Ionicons name="location" size={22} color={P[400]} />
                      </View>
                    )}
                    <View style={styles.destOrderBadge}>
                      <Text style={styles.destOrderText}>{index + 1}</Text>
                    </View>
                  </View>

                  <View style={styles.destInfo}>
                    <Text style={[styles.destName, { color: themeColors.text }]} numberOfLines={1}>
                      {dest.name}
                    </Text>
                    {dest.country ? (
                      <Text style={[styles.destCountry, { color: themeColors.textTertiary }]} numberOfLines={1}>
                        {dest.country}
                      </Text>
                    ) : null}
                  </View>
                  {!isViewer && (
                  <TouchableOpacity
                    onPress={() => handleRemoveDestination(index)}
                    style={styles.destRemoveBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={18} color="#111111" />
                  </TouchableOpacity>
                  )}
                </View>

                {/* Duration Editor */}
                <View style={[styles.durationRow, { borderTopColor: themeColors.border }]}>
                  <Ionicons name="time-outline" size={16} color={themeColors.textSecondary} />
                  <Text style={[styles.durationLabel, { color: themeColors.textSecondary }]}>Duration</Text>
                  {isViewer ? (
                    <Text style={[styles.durationValue, { color: themeColors.text, marginLeft: 'auto' }]}>
                      {dest.duration || 1} {(dest.duration || 1) === 1 ? 'day' : 'days'}
                    </Text>
                  ) : (
                  <View style={styles.durationControls}>
                    <TouchableOpacity
                      style={[
                        styles.durationBtn,
                        (dest.duration || 1) <= 1 && styles.durationBtnDisabled,
                      ]}
                      onPress={() => handleDurationChange(index, -1)}
                      disabled={(dest.duration || 1) <= 1}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name="remove"
                        size={16}
                        color={(dest.duration || 1) <= 1 ? colors.gray[300] : P[500]}
                      />
                    </TouchableOpacity>
                    <Text style={[styles.durationValue, { color: themeColors.text }]}>
                      {dest.duration || 1} {(dest.duration || 1) === 1 ? 'day' : 'days'}
                    </Text>
                    <TouchableOpacity
                      style={[
                        styles.durationBtn,
                        totalTripDays > 0 &&
                          remainingDays <= 0 &&
                          styles.durationBtnDisabled,
                      ]}
                      onPress={() => handleDurationChange(index, 1)}
                      disabled={totalTripDays > 0 && remainingDays <= 0}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name="add"
                        size={16}
                        color={
                          totalTripDays > 0 && remainingDays <= 0
                            ? colors.gray[300]
                            : P[500]
                        }
                      />
                    </TouchableOpacity>
                  </View>
                  )}
                </View>
              </View>
            ))
          )}

          {/* ── AI Destination Suggestions ── */}
          {!isViewer && destinations.length > 0 && (aiSuggestions.length > 0 || isLoadingAI) && (
            <View style={styles.aiSection}>
              <View style={styles.aiSectionHeader}>
                <Ionicons name="sparkles" size={16} color={P[500]} />
                <Text style={[styles.aiSectionTitle, { color: themeColors.textSecondary }]}>Suggested Destinations</Text>
                {isLoadingAI && <ActivityIndicator size="small" color={P[500]} />}
              </View>
              {isLoadingAI && aiSuggestions.length === 0 && (
                <Text style={[styles.aiLoadingText, { color: themeColors.textTertiary }]}>Finding destinations that pair well...</Text>
              )}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.aiPills}>
                {aiSuggestions.map((suggestion, idx) => (
                  <TouchableOpacity
                    key={`ai-${suggestion.name}-${idx}`}
                    style={styles.aiPill}
                    onPress={() => handleAddAISuggestion(suggestion)}
                    activeOpacity={0.7}
                  >
                    {imageFor(suggestion) ? (
                      <Image
                        source={{ uri: imageFor(suggestion) }}
                        style={styles.aiPillImage}
                        contentFit="cover"
                        transition={150}
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <Ionicons name="add-circle" size={16} color={P[500]} />
                    )}
                    <Text style={styles.aiPillName}>{suggestion.name}</Text>
                    {suggestion.suggestedDays ? (
                      <Text style={styles.aiPillDays}>{suggestion.suggestedDays}d</Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {aiSuggestions.some((s) => s.reason) && (
                <Text style={[styles.aiReasonText, { color: themeColors.textTertiary }]}>
                  {aiSuggestions.find((s) => s.reason)?.reason}
                </Text>
              )}
            </View>
          )}

          {/* Bottom spacer */}
          <View style={{ height: 100 }} />
        </ScrollView>

        {/* ── Bottom Bar ── */}
        <View style={[styles.bottomBar, { backgroundColor: themeColors.background, borderTopColor: themeColors.border }]}>
          <TouchableOpacity style={[styles.backBtn, { borderColor: themeColors.border }]} onPress={handleBack} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={18} color={themeColors.textSecondary} />
            <Text style={[styles.backBtnText, { color: themeColors.textSecondary }]} numberOfLines={1}>Back</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.nextButton,
              destinations.length === 0 && styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            activeOpacity={0.8}
            disabled={destinations.length === 0}
          >
            <Text style={styles.nextButtonText} numberOfLines={1}>Day Planner</Text>
            <Ionicons name="arrow-forward" size={18} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Invite Collaborators Sheet */}
      <InviteSheet sheetRef={inviteSheetRef} />
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.full,
    backgroundColor: colors.gray[100],
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  stepIndicator: {
    fontSize: fontSize.xs,
    color: P[500],
    fontWeight: fontWeight.semibold,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  headerTitle: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  inviteBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.full,
    backgroundColor: P[50],
  },

  // Step Navigation
  stepNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gray[200],
  },
  stepDotCompleted: {
    backgroundColor: '#111111',
  },
  stepDotCurrent: {
    backgroundColor: '#111111',
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  stepDotText: {
    fontSize: 10,
    fontWeight: fontWeight.bold,
    color: colors.textTertiary,
  },
  stepDotTextCurrent: {
    color: '#ffffff',
  },
  stepConnector: {
    flex: 1,
    height: 2,
    backgroundColor: colors.gray[200],
    marginHorizontal: spacing.xs,
    maxWidth: 50,
  },
  stepConnectorActive: {
    backgroundColor: '#111111',
  },

  // Search
  searchContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    zIndex: 10,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.gray[50],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
    paddingVertical: Platform.OS === 'ios' ? spacing.md : spacing.sm,
  },
  searchDropdown: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    marginTop: spacing.xs,
    maxHeight: 280,
    ...shadow.lg,
  },
  searchResultsList: {
    maxHeight: 280,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  searchResultIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.full,
    backgroundColor: P[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResultContent: {
    flex: 1,
  },
  searchResultName: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.medium,
    color: colors.text,
  },
  searchResultCountry: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 1,
  },
  searchDivider: {
    height: 1,
    backgroundColor: colors.gray[100],
    marginHorizontal: spacing.lg,
  },
  noResultsContainer: {
    alignItems: 'center',
    paddingVertical: spacing['2xl'],
    gap: spacing.sm,
  },
  noResultsText: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
  },

  // Error Banner
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.errorLight,
    borderRadius: borderRadius.md,
  },
  errorBannerText: {
    fontSize: fontSize.sm,
    color: colors.error,
    fontWeight: fontWeight.medium,
  },

  // Days Progress
  daysProgress: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  daysProgressBar: {
    height: 6,
    backgroundColor: colors.gray[200],
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: spacing.xs,
  },
  daysProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  daysProgressText: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    fontWeight: fontWeight.medium,
  },

  // List
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },

  // Empty State
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['5xl'],
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
    color: colors.textSecondary,
  },
  emptySubtitle: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
    textAlign: 'center',
  },

  // Destination Card
  destCard: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.sm,
  },
  destCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  destImageContainer: {
    position: 'relative',
    width: 56,
    height: 56,
    borderRadius: 10,
    overflow: 'hidden',
  },
  destImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
  },
  destImagePlaceholder: {
    backgroundColor: P[50] || '#F4F4F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  destOrderBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: P[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  destOrderText: {
    fontSize: 10,
    fontWeight: fontWeight.bold,
    color: '#ffffff',
  },
  destInfo: {
    flex: 1,
  },
  destName: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: colors.text,
  },
  destCountry: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 1,
  },
  destRemoveBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.full,
    backgroundColor: '#F4F4F5',
  },

  // Duration Row
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
    gap: spacing.sm,
  },
  durationLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    flex: 1,
  },
  durationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  durationBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
    borderColor: P[300],
    backgroundColor: colors.background,
  },
  durationBtnDisabled: {
    borderColor: colors.gray[200],
    backgroundColor: colors.gray[50],
  },
  durationValue: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.text,
    minWidth: 60,
    textAlign: 'center',
  },

  // Bottom Bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: Platform.OS === 'ios' ? spacing.lg : spacing['2xl'],
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  backBtn: {
    // Footer buttons across the trip flow share one height: the primary
    // used paddingVertical lg (16) and the secondary md (12), so the two
    // rendered at different heights and the row read as misaligned.
    minHeight: 52,
    // Without flexShrink:0 this row competes with the flex:1 next button: Back
    // was squeezed until its label clipped to "ck" while Day Planner rendered
    // undersized on top of it. Pin Back to its content and let Next take the
    // remaining width.
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backBtnText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: colors.textSecondary,
  },
  nextButton: {
    // Footer buttons across the trip flow share one height: the primary
    // used paddingVertical lg (16) and the secondary md (12), so the two
    // rendered at different heights and the row read as misaligned.
    minHeight: 52,
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: P[500],
    borderRadius: borderRadius.xl,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
    ...shadow.md,
  },
  nextButtonDisabled: {
    backgroundColor: colors.gray[300],
  },
  nextButtonText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: '#ffffff',
  },

  // Custom add item
  customAddItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
    backgroundColor: P[50],
  },
  customAddIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.full,
    backgroundColor: P[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  customAddText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: P[600],
  },
  customAddSubtext: {
    fontSize: fontSize.xs,
    color: P[400],
    marginTop: 1,
  },

  // AI Suggestions
  aiSection: {
    marginBottom: spacing.lg,
    paddingTop: spacing.md,
  },
  aiSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  aiSectionTitle: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.textSecondary,
  },
  aiLoadingText: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    fontStyle: 'italic',
    marginBottom: spacing.sm,
  },
  aiPills: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  aiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: P[50],
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: P[200],
  },
  aiPillImage: { width: 20, height: 20, borderRadius: 5 },
  aiPillName: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: P[600],
  },
  aiPillDays: {
    fontSize: fontSize.xs,
    color: P[400],
    fontWeight: fontWeight.medium,
  },
  aiReasonText: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    fontStyle: 'italic',
    marginTop: spacing.sm,
  },
});

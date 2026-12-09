import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Dimensions,
  RefreshControl,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FriendlyEmpty } from '../../components/ui/FriendlyEmpty';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  colors,
  fontSize,
  fontWeight,
  spacing,
  borderRadius,
  shadow,
  Badge,
  StarRating,
  useTheme,
} from '@prayana/shared-ui';
import { activityMarketplaceAPI, makeAPICall } from '@prayana/shared-services';
import { Image as XImage } from 'expo-image';
import { FiltersSheet, ExploreFilters, NO_FILTERS, filterParams, activeFilterCount } from '../../components/explore/FiltersSheet';
import { ExploreCard, FeaturedPoster } from '../../components/explore/ExploreCards';
import { FULL_W, RAIL_GAP, RAIL_PAD, usePairSnap } from '../../lib/railLayout';
import { fallbackPhoto } from '../../lib/fallbackPhoto';

const HERO = require('../../../assets/hero-scenery.jpg');
const ORANGE = '#f97316';
const FEATURED_COUNT = 5;
// A colour per category chip, so the row reads at a glance.
const CAT_COLORS: Record<string, string> = {
  all: '#111827', adventure: '#f97316', cultural: '#8b5cf6', food: '#f43f5e', 'water-sports': '#0ea5e9',
  nature: '#10b981', wellness: '#14b8a6', nightlife: '#6366f1', shopping: '#ec4899', tours: '#f59e0b', photography: '#64748b',
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_IMAGE_HEIGHT = 200;
const PAGE_SIZE = 12;

// ============================================================
// CATEGORY DATA
// ============================================================
const CATEGORIES = [
  { key: 'all', label: 'All', icon: 'apps-outline' as const },
  { key: 'adventure', label: 'Adventure', icon: 'compass-outline' as const },
  { key: 'cultural', label: 'Cultural', icon: 'library-outline' as const },
  { key: 'food', label: 'Food & Dining', icon: 'restaurant-outline' as const },
  { key: 'water-sports', label: 'Water Sports', icon: 'boat-outline' as const },
  { key: 'nature', label: 'Nature', icon: 'leaf-outline' as const },
  { key: 'wellness', label: 'Wellness', icon: 'fitness-outline' as const },
  { key: 'nightlife', label: 'Nightlife', icon: 'moon-outline' as const },
  { key: 'shopping', label: 'Shopping', icon: 'bag-outline' as const },
  { key: 'tours', label: 'Tours', icon: 'map-outline' as const },
  { key: 'photography', label: 'Photography', icon: 'camera-outline' as const },
];

// ============================================================
// SORT OPTIONS
// ============================================================
const SORT_OPTIONS = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'rating', label: 'Rating' },
  { key: 'price_asc', label: 'Price: Low to High' },
  { key: 'price_desc', label: 'Price: High to Low' },
  { key: 'newest', label: 'Newest' },
];

// ============================================================
// SKELETON CARD COMPONENT
// ============================================================
function SkeletonCard() {
  return (
    <View style={[styles.card, shadow.md]}>
      <View style={[styles.cardImage, styles.skeleton]} />
      <View style={styles.cardContent}>
        <View style={[styles.skeletonLine, { width: '75%', height: 16 }]} />
        <View style={[styles.skeletonLine, { width: '50%', height: 12, marginTop: spacing.sm }]} />
        <View style={[styles.skeletonLine, { width: '40%', height: 12, marginTop: spacing.sm }]} />
        <View style={styles.cardFooter}>
          <View style={[styles.skeletonLine, { width: '30%', height: 14 }]} />
          <View style={[styles.skeletonLine, { width: '25%', height: 14 }]} />
        </View>
      </View>
    </View>
  );
}

// ============================================================
// ACTIVITY CARD COMPONENT
// ============================================================
interface ActivityCardProps {
  activity: any;
  onPress: () => void;
}

function ActivityCard({ activity, onPress }: ActivityCardProps) {
  const { themeColors } = useTheme();
  const imageUrl =
    activity.images?.[0]?.url ||
    activity.images?.[0] ||
    activity.coverImage ||
    activity.imageUrl ||
    fallbackPhoto(activity);

  const rating = activity.rating?.average || activity.averageRating || 0;
  const reviewCount = activity.rating?.count || activity.reviewCount || 0;
  const basePrice =
    activity.pricing?.basePrice ?? activity.basePrice ?? activity.price ?? 0;
  const city =
    activity.location?.city || activity.city || activity.destination || '';
  const duration = activity.duration?.label || activity.durationLabel || '';
  const isInstant =
    activity.instantBooking?.enabled ?? activity.isInstantBooking ?? false;

  return (
    <TouchableOpacity
      style={[styles.card, shadow.md, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      {/* Image */}
      {imageUrl ? (
        <Image
          source={{ uri: imageUrl }}
          style={styles.cardImage}
          resizeMode="cover"
        />
      ) : (
        <LinearGradient
          colors={[colors.primary[300], colors.primary[600]]}
          style={styles.cardImage}
        >
          <Ionicons name="image-outline" size={40} color="rgba(255,255,255,0.5)" />
        </LinearGradient>
      )}

      {/* Instant Badge */}
      {isInstant && (
        <View style={styles.instantBadge}>
          <Ionicons name="flash" size={12} color="#ffffff" />
          <Text style={styles.instantBadgeText}>Instant</Text>
        </View>
      )}

      {/* Card Content */}
      <View style={styles.cardContent}>
        <Text style={[styles.cardTitle, { color: themeColors.text }]} numberOfLines={2}>
          {activity.title || activity.name || 'Untitled Activity'}
        </Text>

        {/* Location & Duration Row */}
        <View style={styles.cardMeta}>
          {city ? (
            <View style={styles.metaItem}>
              <Ionicons name="location-outline" size={14} color={themeColors.textSecondary} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]} numberOfLines={1}>
                {city}
              </Text>
            </View>
          ) : null}
          {duration ? (
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color={themeColors.textSecondary} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]} numberOfLines={1}>
                {duration}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Rating */}
        {rating > 0 && (
          <View style={styles.ratingRow}>
            <StarRating rating={Math.round(rating)} size={14} />
            <Text style={[styles.ratingText, { color: themeColors.textSecondary }]}>
              {rating.toFixed(1)} ({reviewCount})
            </Text>
          </View>
        )}

        {/* Footer: Price */}
        <View style={styles.cardFooter}>
          <View>
            <Text style={[styles.priceLabel, { color: themeColors.textTertiary }]}>From</Text>
            <Text style={styles.priceValue}>
              {'\u20B9'}{basePrice.toLocaleString('en-IN')}
            </Text>
          </View>
          {activity.category && (
            <Badge label={activity.category} variant="primary" />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ============================================================
// MAIN EXPLORE SCREEN
// ============================================================
export default function ExploreScreen() {
  const router = useRouter();
  const { themeColors, isDarkMode } = useTheme();
  const params = useLocalSearchParams<{ category?: string; query?: string }>();

  // --- State ---
  const [activities, setActivities] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  // A failed fetch is not an empty catalogue; say which one it was.
  const [loadError, setLoadError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState(params.query || '');
  const [selectedCategory, setSelectedCategory] = useState(params.category || 'all');
  const [sortBy, setSortBy] = useState('recommended');
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [totalResults, setTotalResults] = useState(0);
  // Read by fetchActivities through a ref, so every search / category / sort /
  // load-more request carries the current filters.
  const [filters, setFilters] = useState<ExploreFilters>(NO_FILTERS);
  const filtersRef = useRef<ExploreFilters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  // Treks removed from the pages loaded so far (see fetchActivities).
  const treksHiddenRef = useRef(0);

  // Debounce timer ref
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flatListRef = useRef<FlatList>(null);

  // Track if initial params have been applied
  const initialParamsApplied = useRef(false);

  // ============================================================
  // FETCH ACTIVITIES
  // ============================================================
  const fetchActivities = useCallback(
    async (
      pageNum: number,
      query: string,
      category: string,
      sort: string,
      append: boolean = false
    ) => {
      if (pageNum === 1 && !append) {
        setLoading(true);
        setLoadError(false);
      } else {
        setLoadingMore(true);
      }

      try {
        const filters: Record<string, string> = {
          page: String(pageNum),
          limit: String(PAGE_SIZE),
        };
        if (query.trim()) filters.query = query.trim();
        if (category && category !== 'all') filters.category = category;
        if (sort && sort !== 'recommended') filters.sort = sort;
        Object.assign(filters, filterParams(filtersRef.current));

        const response: any = await activityMarketplaceAPI.searchActivities(filters);

        const rawData = response?.data || response?.activities || [];
        // Treks have their own page (Treks tile -> /experiences/trekking), so
        // Explore never lists them, under any chip.
        const data = rawData.filter((a: any) => !(Array.isArray(a?.category) ? a.category : [a?.category]).some((c: any) => /^trekking$/i.test(String(c || ''))));
        treksHiddenRef.current = (append ? treksHiddenRef.current : 0) + (rawData.length - data.length);
        const pagination = response?.pagination || {};
        const total = pagination.total || response?.total || 0;
        const serverHasMore =
          pagination.hasMore ?? (pageNum * PAGE_SIZE < total);

        if (append) {
          // Pages can overlap when the ranking shifts between requests; never
          // list an activity twice.
          setActivities((prev) => {
            const seen = new Set(prev.map((x: any) => x._id || x.id));
            return [...prev, ...data.filter((x: any) => !seen.has(x._id || x.id))];
          });
        } else {
          setActivities(data);
          // Cities to filter by, from an unfiltered first page (most first).
          if (!activeFilterCount(filtersRef.current) && !query.trim() && (!category || category === 'all')) {
            const counts = new Map<string, number>();
            for (const a of data) {
              const c = String(a?.location?.city || '').trim();
              if (c && c.length <= 24) counts.set(c, (counts.get(c) || 0) + 1);
            }
            const list = [...counts.entries()].sort((x, y) => y[1] - x[1]).map(([c]) => c).slice(0, 10);
            if (list.length) setCityOptions((prev) => (prev.length ? prev : list));
          }
        }

        // The server's total counts treks too; take off the ones hidden so far.
        setTotalResults(Math.max(0, total - treksHiddenRef.current));
        setHasMore(rawData.length >= PAGE_SIZE && serverHasMore);
        setPage(pageNum);
      } catch (err: any) {
        console.warn('[Explore] Failed to fetch activities:', err.message);
        if (!append) {
          setActivities([]);
          setHasMore(false);
          setLoadError(true);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  // ============================================================
  // INITIAL LOAD & PARAM CHANGES
  // ============================================================
  useEffect(() => {
    // Apply route params on mount or when they change
    const incomingCategory = params.category || 'all';
    const incomingQuery = params.query || '';

    if (!initialParamsApplied.current) {
      initialParamsApplied.current = true;
      setSelectedCategory(incomingCategory);
      setSearchQuery(incomingQuery);
      fetchActivities(1, incomingQuery, incomingCategory, sortBy, false);
    }
  }, [params.category, params.query]);

  // ============================================================
  // SEARCH WITH DEBOUNCE
  // ============================================================
  const handleSearchChange = useCallback(
    (text: string) => {
      setSearchQuery(text);

      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }

      debounceRef.current = setTimeout(() => {
        setPage(1);
        fetchActivities(1, text, selectedCategory, sortBy, false);
      }, 300);
    },
    [selectedCategory, sortBy, fetchActivities]
  );

  const handleSearchSubmit = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    setPage(1);
    fetchActivities(1, searchQuery, selectedCategory, sortBy, false);
  }, [searchQuery, selectedCategory, sortBy, fetchActivities]);

  const handleSearchClear = useCallback(() => {
    setSearchQuery('');
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    setPage(1);
    fetchActivities(1, '', selectedCategory, sortBy, false);
  }, [selectedCategory, sortBy, fetchActivities]);

  // ============================================================
  // CATEGORY SELECT
  // ============================================================
  const handleCategorySelect = useCallback(
    (categoryKey: string) => {
      setSelectedCategory(categoryKey);
      setPage(1);
      fetchActivities(1, searchQuery, categoryKey, sortBy, false);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [searchQuery, sortBy, fetchActivities]
  );

  // ============================================================
  // SORT SELECT
  // ============================================================
  const handleSortSelect = useCallback(
    (sortKey: string) => {
      setSortBy(sortKey);
      setSortModalVisible(false);
      setPage(1);
      fetchActivities(1, searchQuery, selectedCategory, sortKey, false);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [searchQuery, selectedCategory, fetchActivities]
  );

  const handleApplyFilters = useCallback(
    (f: ExploreFilters) => {
      filtersRef.current = f;
      setFilters(f);
      setFiltersOpen(false);
      setPage(1);
      fetchActivities(1, searchQuery, selectedCategory, sortBy, false);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [searchQuery, selectedCategory, sortBy, fetchActivities]
  );

  // ============================================================
  // INFINITE SCROLL
  // ============================================================
  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore || loading) return;
    const nextPage = page + 1;
    fetchActivities(nextPage, searchQuery, selectedCategory, sortBy, true);
  }, [loadingMore, hasMore, loading, page, searchQuery, selectedCategory, sortBy, fetchActivities]);

  // ============================================================
  // PULL TO REFRESH
  // ============================================================
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchActivities(1, searchQuery, selectedCategory, sortBy, false);
    setRefreshing(false);
  }, [searchQuery, selectedCategory, sortBy, fetchActivities]);

  // ============================================================
  // NAVIGATE TO ACTIVITY
  // ============================================================
  const handleActivityPress = useCallback(
    (activityId: string) => {
      router.push(`/activity/${activityId}`);
    },
    [router]
  );

  // ============================================================
  // CURRENT SORT LABEL
  // ============================================================
  const currentSortLabel = useMemo(
    () => SORT_OPTIONS.find((s) => s.key === sortBy)?.label || 'Recommended',
    [sortBy]
  );

  // ============================================================
  // RENDER HELPERS
  // ============================================================
  const renderActivityCard = useCallback(
    ({ item }: { item: any }) => (
      <View style={{ paddingHorizontal: 16, marginBottom: 16 }}>
        <ExploreCard a={item} onPress={() => handleActivityPress(item._id || item.id)} />
      </View>
    ),
    [handleActivityPress]
  );

  // The first few lead as big swipeable posters while browsing everything.
  const showFeatured = !loading && !searchQuery.trim() && selectedCategory === 'all' && sortBy === 'recommended' && activities.length > FEATURED_COUNT;
  const featured = showFeatured ? activities.slice(0, FEATURED_COUNT) : [];
  const listData = showFeatured ? activities.slice(FEATURED_COUNT) : activities;
  const featSnap = usePairSnap(FULL_W + RAIL_GAP);
  const [featAt, setFeatAt] = useState(0);
  const onFeatEnd = (e: any) => setFeatAt(Math.round(e.nativeEvent.contentOffset.x / (FULL_W + RAIL_GAP)));

  const keyExtractor = useCallback(
    (item: any, index: number) => item._id || item.id || String(index),
    []
  );

  // --- List Header (search + categories + sort) ---
  const ListHeaderComponent = useMemo(
    () => (
      <View>
        {/* Hero: a soft travel-photo wash behind the title and search. */}
        <View style={styles.hero}>
          <XImage source={HERO} style={[StyleSheet.absoluteFill, { opacity: 0.9 }]} contentFit="cover" blurRadius={6} />
          <LinearGradient
            colors={isDarkMode
              ? ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.55)', themeColors.background]
              : ['rgba(255,255,255,0.1)', 'rgba(255,255,255,0.55)', themeColors.background]}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />
          <Text style={[styles.heroEyebrow, { color: themeColors.textSecondary }]}>Experiences</Text>
          <Text style={[styles.heroTitle, { color: themeColors.text }]}>
            Find your next{'\n'}adventure
          </Text>
          <View style={[styles.searchBar, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}>
            <Ionicons name="search" size={19} color={themeColors.textTertiary} />
            <TextInput
              style={[styles.searchInput, { color: themeColors.text }]}
              value={searchQuery}
              onChangeText={handleSearchChange}
              onSubmitEditing={handleSearchSubmit}
              placeholder="Rafting, food tours, Goa, Coorg…"
              placeholderTextColor={themeColors.textTertiary}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={handleSearchClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={20} color={themeColors.textTertiary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Category chips, each in its own colour. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryList}
          style={styles.categoryScroll}
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.key;
            const tint = CAT_COLORS[cat.key] || ORANGE;
            return (
              <TouchableOpacity
                key={cat.key}
                style={[
                  styles.categoryPill,
                  isSelected
                    ? { backgroundColor: tint, borderColor: tint }
                    : { backgroundColor: themeColors.surface, borderColor: themeColors.border },
                ]}
                onPress={() => handleCategorySelect(cat.key)}
                activeOpacity={0.7}
              >
                <View style={[styles.catIcon, { backgroundColor: isSelected ? 'rgba(255,255,255,0.22)' : `${tint}1A` }]}>
                  <Ionicons name={cat.icon} size={13} color={isSelected ? '#ffffff' : tint} />
                </View>
                <Text style={[styles.categoryPillText, { color: isSelected ? '#fff' : themeColors.text }]}>{cat.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Featured posters */}
        {featured.length > 0 ? (
          <View style={{ marginBottom: 6 }}>
            <View style={styles.secHead}>
              <Text style={[styles.secTitle, { color: themeColors.text }]}>Trending this week</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              contentContainerStyle={{ paddingHorizontal: RAIL_PAD, gap: RAIL_GAP, paddingBottom: 6 }}
              ref={featSnap.setRef}
              {...featSnap.props}
              onScrollEndDrag={(e) => { featSnap.props.onScrollEndDrag(e); onFeatEnd(e); }}
              onMomentumScrollEnd={(e) => { featSnap.props.onMomentumScrollEnd(e); onFeatEnd(e); }}
            >
              {featured.map((a) => <FeaturedPoster key={a._id || a.id} a={a} onPress={() => handleActivityPress(a._id || a.id)} />)}
            </ScrollView>
            <View style={styles.dots}>
              {featured.map((a, i) => <View key={a._id || i} style={[styles.dot, i === featAt && styles.dotOn]} />)}
            </View>
          </View>
        ) : null}

        {/* Sort & Results Count Row */}
        <View style={styles.sortRow}>
          <View style={{ flexShrink: 1 }}>
            <Text style={[styles.secTitle, { color: themeColors.text }]}>
              {searchQuery.trim() ? 'Results' : selectedCategory !== 'all' ? CATEGORIES.find((c) => c.key === selectedCategory)?.label : 'All experiences'}
            </Text>
            <Text style={[styles.resultsCount, { color: themeColors.textSecondary }]}>
              {loading ? 'Searching…' : `${totalResults} to choose from`}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={[styles.sortButton, isDarkMode && { backgroundColor: 'rgba(249,115,22,0.14)', borderColor: 'rgba(249,115,22,0.4)' }]}
            onPress={() => setFiltersOpen(true)}
            activeOpacity={0.7}
            accessibilityLabel={`Filters${activeFilterCount(filters) ? `, ${activeFilterCount(filters)} on` : ''}`}
          >
            <Ionicons name="options-outline" size={16} color={colors.primary[500]} />
            <Text style={styles.sortButtonText}>
              {activeFilterCount(filters) ? `Filters · ${activeFilterCount(filters)}` : 'Filters'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.sortButton, isDarkMode && { backgroundColor: 'rgba(249,115,22,0.14)', borderColor: 'rgba(249,115,22,0.4)' }]}
            onPress={() => setSortModalVisible(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="swap-vertical-outline" size={16} color={colors.primary[500]} />
            <Text style={styles.sortButtonText} numberOfLines={1}>{sortBy === 'recommended' ? 'Sort' : currentSortLabel}</Text>
            <Ionicons name="chevron-down-outline" size={14} color={colors.primary[500]} />
          </TouchableOpacity>
          </View>
        </View>
      </View>
    ),
    [
      searchQuery,
      selectedCategory,
      sortBy,
      currentSortLabel,
      filters,
      totalResults,
      loading,
      themeColors,
      isDarkMode,
      handleSearchChange,
      handleSearchSubmit,
      handleSearchClear,
      handleCategorySelect,
      featured,
      featAt,
    ]
  );

  // --- Footer Loading Indicator ---
  const ListFooterComponent = useMemo(() => {
    if (!loadingMore) return null;
    return (
      <View style={styles.footerLoader}>
        <ActivityIndicator size="small" color={colors.primary[500]} />
        <Text style={[styles.footerLoaderText, { color: themeColors.textSecondary }]}>Loading more...</Text>
      </View>
    );
  }, [loadingMore, themeColors]);

  // --- Empty State ---
  const ListEmptyComponent = useMemo(() => {
    if (loading) {
      return (
        <View style={styles.skeletonContainer}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      );
    }
    if (loadError) {
      return (
        <FriendlyEmpty
          kind="offline"
          title="Couldn't load experiences"
          text="Check your connection and try again."
          actionLabel="Try again"
          onAction={() => fetchActivities(1, searchQuery, selectedCategory, sortBy, false)}
        />
      );
    }
    if (activeFilterCount(filters)) {
      return (
        <FriendlyEmpty
          kind="search"
          title="No matches for these filters"
          text="Try a wider budget, another date or a different city."
          actionLabel="Clear filters"
          onAction={() => handleApplyFilters(NO_FILTERS)}
        />
      );
    }
    return (
      <FriendlyEmpty
        kind="search"
        title={searchQuery ? `Nothing for “${searchQuery}” yet` : 'Nothing in this category yet'}
        text={searchQuery ? 'Try a different word, like “trek” or “rafting”.' : 'Try another category, or see everything.'}
        actionLabel="Show everything"
        onAction={() => {
          setSearchQuery('');
          setSelectedCategory('all');
          setSortBy('recommended');
          fetchActivities(1, '', 'all', 'recommended', false);
        }}
      />
    );
  }, [loading, loadError, searchQuery, selectedCategory, sortBy, themeColors, fetchActivities, filters, handleApplyFilters]);

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]} edges={['top']}>

      {/* Activity List */}
      <FlatList
        ref={flatListRef}
        data={loading ? [] : listData}
        renderItem={renderActivityCard}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={ListHeaderComponent}
        ListFooterComponent={ListFooterComponent}
        ListEmptyComponent={ListEmptyComponent}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary[500]}
            colors={[colors.primary[500]]}
          />
        }
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
      />

      <FiltersSheet
        visible={filtersOpen}
        value={filters}
        cities={cityOptions}
        onApply={handleApplyFilters}
        onClose={() => setFiltersOpen(false)}
      />

      {/* Sort Modal */}
      <Modal
        visible={sortModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSortModalVisible(false)}
        >
          <View style={[styles.sortModal, shadow.lg, { backgroundColor: themeColors.surface }]}>
            <View style={[styles.sortModalHeader, { borderBottomColor: themeColors.border }]}>
              <Text style={[styles.sortModalTitle, { color: themeColors.text }]}>Sort By</Text>
              <TouchableOpacity onPress={() => setSortModalVisible(false)}>
                <Ionicons name="close" size={24} color={themeColors.text} />
              </TouchableOpacity>
            </View>
            {SORT_OPTIONS.map((option) => {
              const isActive = sortBy === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[
                    styles.sortOption,
                    { borderBottomColor: themeColors.border },
                    isActive && styles.sortOptionActive,
                  ]}
                  onPress={() => handleSortSelect(option.key)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      { color: themeColors.text },
                      isActive && styles.sortOptionTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isActive && (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={colors.primary[500]}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

// ============================================================
// STYLES
// ============================================================
const styles = StyleSheet.create({
  hero: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, overflow: 'hidden' },
  heroPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: 'rgba(230,20,23,0.18)',
  },
  heroPillText: { color: '#EA580C', fontSize: 10.5, fontWeight: '900', letterSpacing: 1.4 },
  heroEyebrow: { fontSize: 13, fontWeight: '600' },
  heroTitle: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 35, marginTop: 4 },
  catIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  secIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  // Same as the home section header.
  secTitle: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.5)' },
  dotOn: { width: 18, backgroundColor: ORANGE },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // --- Header ---
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: fontSize['2xl'],
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  headerSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // --- Search Bar ---
  searchContainer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 52,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
    paddingVertical: 0,
  },

  // --- Category Pills ---
  categoryScroll: {
    marginBottom: spacing.md,
  },
  categoryList: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 8,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 5,
    paddingRight: 13,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
    backgroundColor: colors.gray[100],
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryPillActive: {
    backgroundColor: colors.primary[500],
    borderColor: colors.primary[500],
  },
  categoryPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  categoryPillTextActive: {
    color: '#ffffff',
    fontWeight: fontWeight.semibold,
  },

  // --- Sort Row ---
  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
  },
  resultsCount: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontWeight: fontWeight.medium,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.primary[50],
    borderWidth: 1,
    borderColor: colors.primary[200],
  },
  sortButtonText: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    color: colors.primary[500],
  },

  // --- List ---
  listContent: {
    paddingBottom: spacing['3xl'],
  },

  // --- Activity Card ---
  card: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardImage: {
    width: '100%',
    height: CARD_IMAGE_HEIGHT,
    backgroundColor: colors.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  instantBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary[500],
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    gap: 4,
  },
  instantBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
    color: '#ffffff',
  },
  cardContent: {
    padding: spacing.lg,
  },
  cardTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
    lineHeight: 22,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    gap: spacing.lg,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  metaText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  ratingText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontWeight: fontWeight.medium,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.md,
  },
  priceLabel: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
  },
  priceValue: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.primary[600],
  },

  // --- Skeleton ---
  skeleton: {
    backgroundColor: colors.gray[200],
  },
  skeletonLine: {
    backgroundColor: colors.gray[200],
    borderRadius: borderRadius.sm,
  },
  skeletonContainer: {
    paddingTop: spacing.sm,
  },

  // --- Footer Loader ---
  footerLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  footerLoaderText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },

  // --- Empty State ---
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['5xl'],
    paddingHorizontal: spacing['2xl'],
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
    marginTop: spacing.lg,
  },
  emptySubtitle: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 22,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary[500],
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.lg,
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  retryButtonText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
    color: '#ffffff',
  },

  // --- Sort Modal ---
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sortModal: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    paddingBottom: Platform.OS === 'ios' ? 34 : spacing.xl,
  },
  sortModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sortModalTitle: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.text,
  },
  sortOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sortOptionActive: {
    backgroundColor: colors.primary[50],
  },
  sortOptionText: {
    fontSize: fontSize.md,
    color: colors.text,
    fontWeight: fontWeight.normal,
  },
  sortOptionTextActive: {
    color: colors.primary[500],
    fontWeight: fontWeight.semibold,
  },
});

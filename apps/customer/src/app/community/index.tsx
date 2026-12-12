// app/community/index.tsx — Community Q&A feed: a plain header (back, title,
// visual feed), a search pill, topic chips, Latest / Top / Unanswered, then
// question cards that show the best answer so far. "Ask a question" floats at
// the bottom. Calm teal look to match home; the topic keeps its colour only
// on its icon.
import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, Pressable, ActivityIndicator, RefreshControl, TextInput, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, useTheme } from '@prayana/shared-ui';
import { communityAPI } from '@prayana/shared-services';
import { QuestionCard, Question } from '../../components/community/QuestionCard';
import { COMMUNITY_CATEGORIES } from '../../lib/communityCategories';
import { bookColors } from '../../lib/bookButton';

const INK = '#163A35';

type SortKey = 'newest' | 'top' | 'unanswered';
const SORTS: { key: SortKey; label: string; icon: keyof typeof Ionicons.glyphMap; title: string; note: string }[] = [
  { key: 'newest', label: 'Latest', icon: 'time-outline', title: 'Latest questions', note: 'newest first' },
  { key: 'top', label: 'Top', icon: 'flame-outline', title: 'Most upvoted', note: 'travelers found most useful' },
  { key: 'unanswered', label: 'Unanswered', icon: 'help-circle-outline', title: 'Awaiting answers', note: 'still looking for a reply — can you help?' },
];

export default function CommunityFeedScreen() {
  const router = useRouter();
  const { themeColors, isDarkMode } = useTheme();
  const [items, setItems] = useState<Question[]>([]);
  const [sort, setSort] = useState<SortKey>('newest');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Searches run on submit (as on the web), not on every keystroke.
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = query
        ? await communityAPI.searchQuestions(query, 30)
        : await communityAPI.listQuestions({ sort, category, limit: 30 } as any);
      setItems((res?.data as Question[]) || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [sort, category, query]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const sortMeta = SORTS.find((x) => x.key === sort)!;
  const catMeta = COMMUNITY_CATEGORIES.find((c) => c.value === category);
  const bg = isDarkMode ? themeColors.background : '#F6F7F5';
  const card = isDarkMode ? '#15191C' : '#FFFFFF';
  const line = isDarkMode ? 'rgba(255,255,255,0.09)' : '#E6ECE9';
  const onInk = isDarkMode ? INK : '#FFFFFF';
  const ink = isDarkMode ? '#E5F3EF' : INK;
  const accent = isDarkMode ? '#7FD1C1' : '#1F7A6C';
  // Black and white, like the other main buttons (lib/bookButton).
  const askColors = bookColors(isDarkMode);

  const header = (
    <View>
      {/* Title */}
      <View style={s.top}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))} hitSlop={10} style={[s.round, { backgroundColor: card }]} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={themeColors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[s.h1, { color: themeColors.text }]}>Community</Text>
          <Text style={[s.sub, { color: themeColors.textSecondary }]}>Answers from travellers and partners</Text>
        </View>
        <Pressable onPress={() => router.push('/community/visual' as any)} hitSlop={8} style={[s.round, { backgroundColor: card }]} accessibilityRole="button" accessibilityLabel="Photo feed">
          <Ionicons name="images-outline" size={19} color={themeColors.text} />
        </Pressable>
      </View>

      {/* Search */}
      <View style={[s.search, { backgroundColor: card }]}>
        <TextInput
          value={search}
          onChangeText={(t) => { setSearch(t); if (!t) setQuery(''); }}
          placeholder="Search questions — visas, eSIMs, stays…"
          placeholderTextColor={themeColors.textTertiary}
          style={[s.searchInput, { color: themeColors.text }]}
          returnKeyType="search"
          onSubmitEditing={() => setQuery(search.trim())}
        />
        <Pressable onPress={() => setQuery(search.trim())} style={[s.searchBtn, { backgroundColor: ink }]} accessibilityRole="button" accessibilityLabel="Search">
          <Ionicons name="search" size={18} color={onInk} />
        </Pressable>
      </View>

      {/* Topics */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.topics}>
        {[{ value: '', label: 'All', icon: 'apps' as const, color: ink }, ...COMMUNITY_CATEGORIES].map((c) => {
          const on = category === c.value && !query;
          return (
            <Pressable
              key={c.value || 'all'}
              onPress={() => { setCategory(c.value); setQuery(''); setSearch(''); }}
              style={[s.topic, { backgroundColor: on ? ink : card }]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              {c.value ? <Ionicons name={c.icon} size={14} color={on ? onInk : c.color} /> : null}
              <Text style={[s.topicText, { color: on ? onInk : themeColors.text }]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Latest / Top / Unanswered */}
      <View style={s.sortRow}>
        <Text style={[s.h2, { color: themeColors.text, flex: 1 }]} numberOfLines={1}>
          {query ? `Results for "${query}"` : catMeta ? catMeta.label : sortMeta.title}
        </Text>
        {catMeta && !query ? (
          <Pressable onPress={() => router.push(`/community/category/${catMeta.value}` as any)} hitSlop={8} accessibilityRole="link" accessibilityLabel={`Open ${catMeta.label} topic`}>
            <Text style={[s.seeAll, { color: accent }]}>See all</Text>
          </Pressable>
        ) : null}
      </View>
      {!query ? (
        <View style={[s.sorts, { backgroundColor: card, borderColor: line }]}>
          {SORTS.map((t) => {
            const on = sort === t.key;
            return (
              <Pressable key={t.key} onPress={() => setSort(t.key)} style={[s.sortItem, on && { backgroundColor: ink }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Ionicons name={t.icon} size={14} color={on ? onInk : themeColors.textSecondary} />
                <Text style={[s.sortText, { color: on ? onInk : themeColors.textSecondary }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={[s.container, { backgroundColor: bg }]} edges={['top']}>
      <FlatList
        data={loading ? [] : items}
        keyExtractor={(q) => q._id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 110 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 16 }}>
            <QuestionCard q={item} onPress={() => router.push(`/community/${item._id}` as any)} />
          </View>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={{ paddingHorizontal: 16, gap: 12 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[s.skel, { backgroundColor: themeColors.surface, borderColor: line }]}>
                  <View style={[s.skelLine, { width: 90, height: 18, borderRadius: 9 }]} />
                  <View style={[s.skelLine, { width: '85%' }]} />
                  <View style={[s.skelLine, { width: '100%', height: 12 }]} />
                  <View style={[s.skelLine, { width: '55%', height: 12 }]} />
                </View>
              ))}
            </View>
          ) : (
            <View style={[s.empty, { backgroundColor: card, borderColor: line }]}>
              <View style={[s.emptyIcon, { backgroundColor: isDarkMode ? 'rgba(127,209,193,0.12)' : '#E8F4F1' }]}>
                <Ionicons name="chatbubbles-outline" size={26} color={accent} />
              </View>
              <Text style={[s.emptyTitle, { color: themeColors.text }]}>
                {query ? 'No matching questions' : 'No questions here yet'}
              </Text>
              <Text style={[s.emptyText, { color: themeColors.textSecondary }]}>
                Be the first to ask. Answers come from travelers who've been there and verified partners on the ground.
              </Text>
              <Pressable onPress={() => router.push('/community/ask' as any)} accessibilityRole="button">
                <View style={[s.emptyBtn, { backgroundColor: ink }]}>
                  <Ionicons name="add" size={16} color={onInk} />
                  <Text style={[s.emptyBtnText, { color: onInk }]}>Ask the first question</Text>
                </View>
              </Pressable>
            </View>
          )
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accent} />}
      />

      {/* Ask, always in reach while reading the feed. */}
      <Pressable onPress={() => router.push('/community/ask' as any)} style={({ pressed }) => [s.fab, { backgroundColor: askColors.bg }, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityRole="button" accessibilityLabel="Ask a question">
        <Ionicons name="add" size={22} color={askColors.fg} />
        <Text style={[s.fabText, { color: askColors.fg }]}>Ask a question</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },

  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 10 },
  round: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  h1: { fontSize: 28, lineHeight: 34, fontFamily: fonts.extrabold, letterSpacing: -0.6 },
  sub: { fontSize: 13, fontFamily: fonts.medium },
  search: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 999, paddingLeft: 18, paddingRight: 6, height: 56, marginHorizontal: 16, marginTop: 16,
    shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: fonts.medium, paddingVertical: 8 },
  searchBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  topics: { gap: 8, paddingHorizontal: 16, paddingVertical: 16 },
  topic: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 16, height: 40 },
  topicText: { fontSize: 14, fontFamily: fonts.semibold },
  sortRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, marginBottom: 10 },
  h2: { fontSize: 19, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  seeAll: { fontSize: 13, fontFamily: fonts.bold },
  sorts: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 14, borderRadius: 999, borderWidth: 1, padding: 4 },
  sortItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 999, paddingVertical: 9 },
  sortText: { fontSize: 13, fontFamily: fonts.bold },

  skel: { borderWidth: 1, borderRadius: 24, padding: 16, gap: 10 },
  skelLine: { height: 16, borderRadius: 6, backgroundColor: 'rgba(148,163,184,0.18)' },

  empty: { marginHorizontal: 16, borderWidth: 1, borderRadius: 24, padding: 26, alignItems: 'center', gap: 12 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 20, fontFamily: fonts.extrabold, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  emptyBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 12 },
  emptyBtnText: { fontSize: 14, fontFamily: fonts.bold },

  fab: {
    position: 'absolute', right: 18, bottom: 26, flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 999, paddingLeft: 18, paddingRight: 22, height: 56,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6,
  },
  fabText: { fontSize: 16, fontFamily: fonts.extrabold },
});

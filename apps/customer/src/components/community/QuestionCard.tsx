// A question in the community feed: who asked and when, its topic, the title,
// then the best answer so far (accepted, else most upvoted) in a soft box with
// who gave it, and votes / answers / views underneath. The answer preview is
// fetched per card as it comes on screen and cached for the session; a card
// without answers invites one instead. A photo shows as a thumbnail.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { fonts, useTheme } from '@prayana/shared-ui';
import { communityAPI } from '@prayana/shared-services';
import { categoryMeta } from '../../lib/communityCategories';

export type Question = {
  _id: string;
  title: string;
  description?: string;
  category: string;
  tags?: string[];
  answerCount?: number;
  upvotes?: number;
  viewCount?: number;
  isResolved?: boolean;
  isAnonymous?: boolean;
  userName?: string;
  userAvatar?: string;
  acceptedAnswerId?: string | null;
  createdAt: string;
  images?: { url: string }[];
};

export function timeAgo(date: string) {
  const diff = Math.max(0, Date.now() - new Date(date).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} d ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "Meera Sharma" -> "Meera S." */
export function shortName(full?: string) {
  const parts = (full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Traveller';
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toUpperCase()}.` : first;
}

type Best = { who: string; kind: 'partner' | 'ai' | 'user'; text: string; accepted: boolean } | null;
const bestCache = new Map<string, Best>();

function pickBest(answers: any[], acceptedId?: string | null): Best {
  // An AI stub that failed to answer is not an answer.
  const live = (answers || []).filter(
    (a) => !a?.isHidden && a?.content && !(a.authorType === 'ai' && /couldn.t generate/i.test(a.content)),
  );
  if (!live.length) return null;
  const byVotes = (x: any, y: any) => (y.upvotes || 0) - (x.upvotes || 0);
  // A one-liner ("Nice", "hello") or a pasted link/ad is not worth showing as the answer.
  const useful = (x: any) => {
    const t = String(x.content).replace(/\s+/g, ' ').trim();
    return t.length >= 60 && !/https?:\/\/|www\./i.test(t);
  };
  // Accepted first, then a partner, then a real traveller answer, then AI.
  const a =
    live.find((x) => x.isAccepted || (acceptedId && x._id === acceptedId)) ||
    live.filter((x) => x.authorType === 'partner' && useful(x)).sort(byVotes)[0] ||
    live.filter((x) => x.authorType !== 'ai' && useful(x)).sort(byVotes)[0] ||
    live.filter((x) => x.authorType === 'ai').sort(byVotes)[0];
  if (!a) return null;
  const kind: 'partner' | 'ai' | 'user' = a.authorType === 'partner' ? 'partner' : a.authorType === 'ai' ? 'ai' : 'user';
  const who = kind === 'partner' ? a.partnerBadge?.partnerName || a.displayName || 'Partner' : kind === 'ai' ? 'Prayana AI' : a.isAnonymous ? 'a traveller' : shortName(a.displayName);
  // AI answers open with a fixed disclaimer line; the preview skips it.
  const text = String(a.content)
    .replace(/^\s*\**AI-generated suggestion[^\n]*\n+/i, '')
    .replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim();
  // The list sends only the start of each answer; show that it goes on.
  const shown = /[.!?…)]$/.test(text) ? text : `${text.replace(/\s+\S*$/, '')}…`;
  return { who, kind, text: shown, accepted: !!a.isAccepted };
}

function useBestAnswer(q: Question): Best | undefined {
  const [best, setBest] = useState<Best | undefined>(bestCache.get(q._id));
  useEffect(() => {
    if (!q.answerCount || bestCache.has(q._id)) return;
    let alive = true;
    communityAPI
      .getQuestion(q._id)
      .then((res: any) => {
        const b = pickBest(res?.data?.answers || [], q.acceptedAnswerId);
        bestCache.set(q._id, b);
        if (alive) setBest(b);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [q._id, q.answerCount, q.acceptedAnswerId]);
  return best;
}

export function QuestionCard({ q, onPress, currentCategory, currentTag }: {
  q: Question;
  onPress: () => void;
  currentCategory?: string;
  currentTag?: string;
}) {
  const { themeColors, isDarkMode } = useTheme();
  const router = useRouter();
  const [imgOk, setImgOk] = useState(true);
  const [avatarOk, setAvatarOk] = useState(true);
  const cat = categoryMeta(q.category);
  const answers = q.answerCount || 0;
  const anon = !!q.isAnonymous;
  const name = anon ? 'Anonymous' : shortName(q.userName);
  const image = q.images?.[0]?.url;
  const best = useBestAnswer(q);
  const accent = isDarkMode ? '#7FD1C1' : '#1F7A6C';
  const soft = isDarkMode ? 'rgba(255,255,255,0.05)' : '#F4F6F5';
  const pill = isDarkMode ? 'rgba(255,255,255,0.06)' : '#F1F4F2';
  void currentTag;

  const whoLabel = best
    ? best.kind === 'partner'
      ? `ANSWERED BY ${best.who.toUpperCase()} · PARTNER`
      : best.kind === 'ai'
        ? 'ANSWERED BY PRAYANA AI'
        : `${best.accepted ? 'BEST ANSWER' : 'TOP ANSWER'} · ${best.who.toUpperCase()}`
    : '';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={q.title}
      style={({ pressed }) => [
        s.card,
        { backgroundColor: isDarkMode ? '#15191C' : '#FFFFFF', borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#EDF1EF' },
        pressed && { transform: [{ scale: 0.99 }] },
      ]}
    >
      {/* Who asked */}
      <View style={s.head}>
        {!anon && q.userAvatar && avatarOk ? (
          <Image source={{ uri: q.userAvatar }} style={s.avatar} contentFit="cover" onError={() => setAvatarOk(false)} />
        ) : (
          <View style={[s.avatar, { backgroundColor: anon ? '#9CA3AF' : '#163A35' }]}>
            {anon ? <Ionicons name="person" size={18} color="#fff" /> : <Text style={s.avatarText}>{name.charAt(0)}</Text>}
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.name, { color: themeColors.text }]} numberOfLines={1}>{name}</Text>
          <Text style={[s.when, { color: themeColors.textSecondary }]}>{timeAgo(q.createdAt)}</Text>
        </View>
        <Pressable
          onPress={() => router.push(`/community/category/${encodeURIComponent(q.category)}` as any)}
          disabled={!q.category || currentCategory === q.category}
          hitSlop={6}
          accessibilityRole="link"
          accessibilityLabel={`${cat.label} questions`}
          style={({ pressed }) => [s.cat, { backgroundColor: pill }, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name={cat.icon} size={12} color={cat.color} />
          <Text style={[s.catText, { color: themeColors.text }]}>{cat.label}</Text>
        </Pressable>
      </View>

      {/* The question */}
      <View style={s.body}>
        <Text style={[s.title, { color: themeColors.text, flex: 1 }]} numberOfLines={3}>{q.title}</Text>
        {image && imgOk ? (
          <Image source={{ uri: image }} style={s.thumb} contentFit="cover" transition={200} cachePolicy="memory-disk" onError={() => setImgOk(false)} />
        ) : null}
      </View>

      {/* Best answer so far */}
      {answers > 0 ? (
        best ? (
          <View style={[s.answer, { backgroundColor: soft }]}>
            <View style={s.answerHead}>
              <Ionicons
                name={best.kind === 'partner' ? 'shield-checkmark' : best.kind === 'ai' ? 'sparkles' : best.accepted ? 'checkmark-circle' : 'chatbubble-ellipses'}
                size={13}
                color={accent}
              />
              <Text style={[s.answerWho, { color: accent }]} numberOfLines={1}>{whoLabel}</Text>
            </View>
            <Text style={[s.answerText, { color: themeColors.textSecondary }]} numberOfLines={3}>{best.text}</Text>
          </View>
        ) : best === undefined ? (
          <View style={[s.answer, { backgroundColor: soft, gap: 7 }]}>
            <View style={[s.skel, { width: '45%' }]} />
            <View style={[s.skel, { width: '95%' }]} />
            <View style={[s.skel, { width: '70%' }]} />
          </View>
        ) : null
      ) : (
        <View style={[s.answer, s.noAnswer, { borderColor: isDarkMode ? 'rgba(255,255,255,0.12)' : '#D9E3DF' }]}>
          <Ionicons name="hand-left-outline" size={14} color={accent} />
          <Text style={[s.noAnswerText, { color: themeColors.textSecondary }]}>No answers yet — been there? Help out</Text>
        </View>
      )}

      {/* Votes · answers · views */}
      <View style={s.foot}>
        <View style={[s.stat, { backgroundColor: pill }]}>
          <Ionicons name="arrow-up" size={14} color={themeColors.text} />
          <Text style={[s.statText, { color: themeColors.text }]}>{q.upvotes || 0}</Text>
        </View>
        <View style={[s.stat, { backgroundColor: pill }]}>
          <Ionicons name="chatbubble-outline" size={13} color={themeColors.text} />
          <Text style={[s.statText, { color: themeColors.text }]}>{answers} {answers === 1 ? 'answer' : 'answers'}</Text>
        </View>
        <View style={{ flex: 1 }} />
        {q.isResolved ? (
          <View style={[s.stat, { backgroundColor: isDarkMode ? 'rgba(16,185,129,0.14)' : '#E7F6EF' }]}>
            <Ionicons name="checkmark-circle" size={13} color="#059669" />
            <Text style={[s.statText, { color: '#059669' }]}>Solved</Text>
          </View>
        ) : (
          <View style={s.views}>
            <Ionicons name="eye-outline" size={13} color={themeColors.textSecondary} />
            <Text style={[s.when, { color: themeColors.textSecondary }]}>{q.viewCount || 0}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 24, borderWidth: 1, padding: 16,
    shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 17, fontFamily: fonts.extrabold },
  name: { fontSize: 15, fontFamily: fonts.bold },
  when: { fontSize: 12.5, fontFamily: fonts.medium },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  catText: { fontSize: 12, fontFamily: fonts.bold },
  body: { flexDirection: 'row', gap: 12, marginTop: 13 },
  title: { fontSize: 18, lineHeight: 24, fontFamily: fonts.extrabold, letterSpacing: -0.2 },
  thumb: { width: 70, height: 70, borderRadius: 14 },
  answer: { borderRadius: 16, padding: 12, marginTop: 12 },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  answerWho: { fontSize: 11, fontFamily: fonts.extrabold, letterSpacing: 0.6, flex: 1 },
  answerText: { fontSize: 13.5, lineHeight: 19.5, fontFamily: fonts.medium },
  noAnswer: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed' },
  noAnswerText: { fontSize: 13, fontFamily: fonts.semibold },
  skel: { height: 10, borderRadius: 5, backgroundColor: 'rgba(148,163,184,0.22)' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 13 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 7 },
  statText: { fontSize: 13, fontFamily: fonts.bold },
  views: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

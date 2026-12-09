// The top of a trek's page: portrait cards in a row that slides on its own,
// the middle card large and sharp, its neighbours peeking in smaller and dimmer
// (the layout District uses for events). The trek's own clip, when it has one,
// is the card in the middle when the page opens, and plays only while it is
// the centre card and the page allows it. Behind the row, a blurred copy of
// the centre picture, so the backdrop changes with the cards.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CardVideo } from '../home/HomeRails';

const { width: W } = Dimensions.get('window');
export const CAROUSEL_CARD_H = Math.round(Math.min(280, W * 0.66));
const CARD_W = Math.round(CAROUSEL_CARD_H * 0.74);
const GAP = 12;
const SNAP = CARD_W + GAP;
const SIDE = (W - CARD_W) / 2;
/** Room above the cards for the back and heart buttons. */
export const CAROUSEL_TOP = 76;
const DOTS_H = 26;
/** The hero's full height: buttons, cards, the dots, then room for the tags, a
 *  name of up to two lines and the place, laid over the foot. Kept short so the
 *  key facts below still show on the first screen. */
export const CAROUSEL_HERO_H = CAROUSEL_TOP + CAROUSEL_CARD_H + DOTS_H + 206;

const PHOTO_MS = 3500;
const VIDEO_MS = 9000;
const COPIES = 40; // the row is the media repeated, so it slides on forever

type Media =
  | { kind: 'video'; uri: string; poster: string }
  | { kind: 'photo'; uri: string; photoIndex: number };

export function HeroCarousel({
  images, clip, playVideo, autoplay, onOpenPhoto,
}: {
  images: string[];
  /** The trek's own clip, if it has one. */
  clip?: string | null;
  /** Whether the clip may play now (on screen, Wi-Fi, motion allowed). */
  playVideo: boolean;
  /** Whether the row may slide on its own (hero on screen). */
  autoplay: boolean;
  onOpenPhoto: (photoIndex: number) => void;
}) {
  const media: Media[] = useMemo(() => {
    const photos: Media[] = images.map((uri, i) => ({ kind: 'photo', uri, photoIndex: i }));
    return clip ? [{ kind: 'video', uri: clip, poster: images[0] }, ...photos] : photos;
  }, [images, clip]);
  const n = media.length;
  const loop = n > 1;
  const count = loop ? n * COPIES : n;
  const start = loop ? n * Math.floor(COPIES / 2) : 0; // media[0] (the clip) in the middle

  const listRef = useRef<any>(null);
  const scrollX = useRef(new Animated.Value(start * SNAP)).current;
  const centerRef = useRef(start);
  const [center, setCenter] = useState(start);
  const [ready, setReady] = useState(!loop);
  const [dragging, setDragging] = useState(false);

  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
      useNativeDriver: true,
      listener: (e: any) => {
        const i = Math.round(e.nativeEvent.contentOffset.x / SNAP);
        if (i !== centerRef.current) { centerRef.current = i; setCenter(i); }
      },
    }),
    [scrollX],
  );

  // Slide to the next card after a pause; the clip gets longer on screen. The
  // active dot fills over the same pause, so people see the next slide coming.
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
    if (!loop || !ready || !autoplay || dragging) return;
    const m = media[((center % n) + n) % n];
    const ms = m.kind === 'video' && playVideo ? VIDEO_MS : PHOTO_MS;
    const anim = Animated.timing(progress, { toValue: 1, duration: ms, useNativeDriver: false });
    anim.start();
    const t = setTimeout(
      () => listRef.current?.scrollToOffset({ offset: (center + 1) * SNAP, animated: true }),
      ms,
    );
    return () => { clearTimeout(t); anim.stop(); };
  }, [center, loop, ready, autoplay, dragging, playVideo, media, n, progress]);

  // Near either end of the repeated row, jump back to the middle copy unseen.
  const recentre = useCallback(() => {
    const i = centerRef.current;
    if (!loop || (i > n * 3 && i < count - n * 3)) return;
    const same = start + (((i % n) + n) % n);
    listRef.current?.scrollToOffset({ offset: same * SNAP, animated: false });
  }, [loop, n, count, start]);

  const current = media[((center % n) + n) % n];
  const backdrop = current ? (current.kind === 'video' ? current.poster : current.uri) : null;
  const label = current?.kind === 'video' ? 'Video' : current ? `${current.photoIndex + 1} / ${images.length}` : '';

  return (
    <View style={{ height: CAROUSEL_HERO_H, backgroundColor: '#0B1414' }}>
      {backdrop ? <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} blurRadius={28} resizeMode="cover" /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,15,15,0.45)' }]} />

      <Animated.FlatList
        ref={listRef}
        style={{ position: 'absolute', top: CAROUSEL_TOP, left: 0, right: 0, height: CAROUSEL_CARD_H, opacity: ready ? 1 : 0 }}
        data={Array.from({ length: count }, (_, k) => k)}
        keyExtractor={(k: number) => `m-${k}`}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={SNAP}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ paddingLeft: SIDE, paddingRight: SIDE - GAP }}
        getItemLayout={(_: any, i: number) => ({ length: SNAP, offset: SIDE + SNAP * i, index: i })}
        initialNumToRender={Math.min(count, 7)}
        windowSize={5}
        onLayout={() => {
          if (ready) return;
          listRef.current?.scrollToOffset({ offset: start * SNAP, animated: false });
          requestAnimationFrame(() => setReady(true));
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setDragging(true)}
        onMomentumScrollEnd={() => { setDragging(false); recentre(); }}
        renderItem={({ item: k }: { item: number }) => {
          const m = media[k % n];
          const inputRange = [(k - 1) * SNAP, k * SNAP, (k + 1) * SNAP];
          const scale = scrollX.interpolate({ inputRange, outputRange: [0.8, 1, 0.8], extrapolate: 'clamp' });
          const opacity = scrollX.interpolate({ inputRange, outputRange: [0.38, 1, 0.38], extrapolate: 'clamp' });
          const isCentre = k === center;
          return (
            <Animated.View style={[s.shadow, { width: CARD_W, height: CAROUSEL_CARD_H, marginRight: GAP, transform: [{ scale }], opacity }]}>
              <Pressable
                style={s.card}
                onPress={() => {
                  if (!isCentre) { listRef.current?.scrollToOffset({ offset: k * SNAP, animated: true }); return; }
                  onOpenPhoto(m.kind === 'photo' ? m.photoIndex : 0);
                }}
                accessibilityRole="button"
                accessibilityLabel={m.kind === 'video' ? 'Trek video' : `Photo ${m.photoIndex + 1} of ${images.length}`}
              >
                <Image source={{ uri: m.kind === 'video' ? m.poster : m.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                {m.kind === 'video' && isCentre && playVideo ? <CardVideo uri={m.uri} /> : null}
                {m.kind === 'video' ? (
                  <View style={s.videoTag} pointerEvents="none">
                    <Ionicons name="videocam" size={11} color="#fff" />
                    <Text style={s.videoTagText}>VIDEO</Text>
                  </View>
                ) : null}
              </Pressable>
            </Animated.View>
          );
        }}
      />

      {loop ? (
        <View style={s.dots} pointerEvents="none" accessibilityLabel={label}>
          {media.map((m, i) => {
            const on = i === ((center % n) + n) % n;
            return on ? (
              <View key={i} style={s.dotOn}>
                <Animated.View
                  style={[s.dotFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
                />
              </View>
            ) : (
              <View key={i} style={[s.dot, m.kind === 'video' && s.dotVideo]} />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1F2A2A',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  videoTag: {
    position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4,
  },
  videoTagText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  shadow: {
    borderRadius: 22, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 14,
  },
  dots: {
    position: 'absolute', top: CAROUSEL_TOP + CAROUSEL_CARD_H + 12, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotVideo: { backgroundColor: 'rgba(255,225,53,0.7)' },
  dotOn: { width: 22, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  dotFill: { height: 6, borderRadius: 3, backgroundColor: '#fff' },
});

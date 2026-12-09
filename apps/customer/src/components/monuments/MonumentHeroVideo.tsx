// A short silent loop behind a monument's ticket-page header, for the few
// monuments we have a clip for. Bundled (no data cost, starts at once); the
// photo stays underneath and the clip fades in over it once it can play.
// Plays only while the page is on top, the app is in the foreground, the
// header is on screen and Reduce Motion is off; otherwise it is unmounted, so
// nothing decodes.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useVideoPlayer, VideoView } from 'expo-video';

// Free stock footage from Pexels (Pexels licence: free to use, no credit needed).
const CLIPS: Record<string, number> = {
  // pexels.com/video/10507250: the Taj Mahal in morning mist above the
  // reflecting pool. 10–19 s at 960 px, played forward then back (18 s
  // seamless loop), ~0.35 MB.
  'Taj Mahal': require('../../../assets/video/taj-mahal.mp4'),
};

export const hasHeroVideo = (name?: string | null) => !!name && name in CLIPS;

export function MonumentHeroVideo({ name, onScreen = true }: { name?: string | null; onScreen?: boolean }) {
  const focused = useIsFocused();
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduceMotion(on));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub.remove(); };
  }, []);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setAppActive(st === 'active'));
    return () => sub.remove();
  }, []);

  const clip = name ? CLIPS[name] : undefined;
  if (!clip || !focused || !appActive || reduceMotion || !onScreen) return null;
  return <Clip source={clip} />;
}

function Clip({ source }: { source: number }) {
  const fade = useRef(new Animated.Value(0)).current;
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  useEffect(() => {
    const show = () => Animated.timing(fade, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    if (player.status === 'readyToPlay') show();
    const sub = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') show(); });
    return () => sub.remove();
  }, [player, fade]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} pointerEvents="none">
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />
    </Animated.View>
  );
}

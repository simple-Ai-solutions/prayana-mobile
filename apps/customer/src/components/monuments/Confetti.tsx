// A short burst of confetti over the screen once a ticket is booked (the web's
// components/monuments/Confetti.jsx). Plain Animated, no library. Skipped
// when the phone asks for less motion; touches pass straight through it.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

const COLORS = ['#F97316', '#FB923C', '#FDBA74', '#FDE047', '#E61417', '#22C55E', '#38BDF8', '#FFFFFF'];
const COUNT = 70;

export function Confetti({ onDone }: { onDone?: () => void }) {
  const { width, height } = useWindowDimensions();
  const [reduce, setReduce] = useState<boolean | null>(null);
  const t = useRef(new Animated.Value(0)).current;
  // Kept in a ref so the page re-rendering doesn't restart the burst
  const done = useRef(onDone);
  done.current = onDone;

  // Each piece: where it starts, how far it drifts, spins and falls
  const pieces = useMemo(
    () => Array.from({ length: COUNT }, (_, i) => ({
      x: Math.random() * width,
      drift: (Math.random() - 0.5) * 160,
      delay: Math.random() * 0.25,
      fall: height * (0.75 + Math.random() * 0.45),
      spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720),
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 9,
      round: i % 5 === 0,
      color: COLORS[i % COLORS.length],
    })),
    [width, height],
  );

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => setReduce(false));
  }, []);

  useEffect(() => {
    if (reduce === null) return;
    if (reduce) { done.current?.(); return; }
    Animated.timing(t, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true })
      .start(() => done.current?.());
  }, [reduce, t]);

  if (reduce !== false) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const start = p.delay;
        const local = t.interpolate({ inputRange: [0, start, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' });
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: p.x,
              top: -30,
              width: p.w,
              height: p.round ? p.w : p.h,
              borderRadius: p.round ? p.w / 2 : 2,
              backgroundColor: p.color,
              opacity: local.interpolate({ inputRange: [0, 0.05, 0.8, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: local.interpolate({ inputRange: [0, 1], outputRange: [0, p.fall] }) },
                { translateX: local.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
                { rotate: local.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

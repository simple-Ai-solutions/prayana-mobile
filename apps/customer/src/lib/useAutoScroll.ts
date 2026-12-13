// A sideways row (cards or photos) that moves on its own: one step every few
// seconds, back to the first after the last. It waits a while after the
// customer swipes, and holds still while `paused` (e.g. typing a search).
import { useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export const AUTO_SCROLL_EVERY_MS = 3500;
const HOLD_AFTER_SWIPE_MS = 8000;

type Scrollable = {
  scrollTo?: (o: { x: number; animated: boolean }) => void;
  scrollToOffset?: (o: { offset: number; animated: boolean }) => void;
};

export function useAutoScroll({ count, step, paused = false, everyMs = AUTO_SCROLL_EVERY_MS }: {
  count: number; step: number; paused?: boolean; everyMs?: number;
}) {
  const ref = useRef<any>(null);
  const idx = useRef(0);
  const heldUntil = useRef(0);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    if (count < 2 || step <= 0) return undefined;
    const t = setInterval(() => {
      if (pausedRef.current || Date.now() < heldUntil.current) return;
      idx.current = (idx.current + 1) % count;
      const x = idx.current * step;
      const el: Scrollable | null = ref.current;
      // ScrollView has scrollTo; FlatList has scrollToOffset.
      if (el?.scrollToOffset) el.scrollToOffset({ offset: x, animated: true });
      else el?.scrollTo?.({ x, animated: true });
    }, everyMs);
    return () => clearInterval(t);
  }, [count, step, everyMs]);

  return {
    ref,
    /** Spread onto the ScrollView / FlatList. */
    props: {
      onScrollBeginDrag: () => { heldUntil.current = Date.now() + HOLD_AFTER_SWIPE_MS; },
      onMomentumScrollEnd: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        idx.current = Math.round(e.nativeEvent.contentOffset.x / step);
      },
    },
  };
}

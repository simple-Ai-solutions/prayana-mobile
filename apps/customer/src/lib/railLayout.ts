// One size for every horizontal card rail: two whole cards and a slice of the
// third peeking in at the right edge. With exactly two whole cards a rail
// looked complete, and first-time users never found that it scrolls; the
// peeking card (Swiggy, Zomato, Airbnb, Netflix do the same) says "there's
// more". The rail snaps two cards at a time (TWO_UP_SNAP) so it always rests
// on a full pair with the next one peeking.
// Rails whose card cannot work at half width (the group-departure pass with
// its date chips) use FULL_W, one whole card.
import { useRef } from 'react';
import { Dimensions, ScrollView } from 'react-native';

export const RAIL_PAD = 16;
export const RAIL_GAP = 16;

const SCREEN_W = Dimensions.get('window').width;

/** How many cards a two-up rail shows: two whole, a quarter of the third. */
const TWO_UP_VISIBLE = 2.25;

/** Width of a card in a two-up rail. */
export const TWO_UP_W = Math.floor((SCREEN_W - RAIL_PAD - RAIL_GAP * 2) / TWO_UP_VISIBLE);

/** Scroll distance that moves a two-up rail on by one full pair. */
export const TWO_UP_SNAP = 2 * (TWO_UP_W + RAIL_GAP);

/** Width of the centre card in a spotlight carousel; neighbours peek either side. */
export const SPOTLIGHT_W = Math.round(SCREEN_W * 0.62);

/** Width of a card in a one-up rail. */
export const FULL_W = Math.floor(SCREEN_W - RAIL_PAD * 2);

/**
 * Snaps a horizontal rail to whole steps of `step` points once a swipe ends.
 *
 * Done by hand rather than with snapToInterval: on Android a horizontal
 * ScrollView with snapToInterval makes the vertical page around it jump down
 * on its own while content loads. Spread the returned props on the rail, and
 * pass `ref` to it (or call `setRef` from your own ref callback).
 *
 * A swipe moves one step in the direction of the finger, measured from where
 * the rail last rested. Rounding to the nearest step instead made a short
 * swipe spring back, so the rail felt stuck, most often going right to left.
 * The end of the rail is a resting place too: when the content does not
 * fill a whole last step, rounding used to pull the rail back from the end,
 * and the last cards could never be reached.
 */
const SWIPE_MIN = 24; // points of travel that count as a deliberate swipe
/** Finger speed (points per ms) above which a swipe is a fling: the rail glides
 *  on through as many cards as its momentum carries and rests on the nearest
 *  step. Forcing every fling to stop one step on made a long rail (the top 20)
 *  feel stuck: ten separate swipes to reach the end. */
const FLING_VELOCITY = 0.3;

export function usePairSnap(step: number) {
  const ref = useRef<ScrollView | null>(null);
  const rest = useRef(0); // where the rail last came to rest
  const pending = useRef<number | null>(null); // where it is heading now

  const settle = (e: any, fromDrag: boolean) => {
    const ne = e?.nativeEvent || {};
    const x: number = ne.contentOffset?.x ?? 0;
    const contentW: number = ne.contentSize?.width ?? 0;
    const viewW: number = ne.layoutMeasurement?.width ?? 0;
    const max = contentW > viewW ? contentW - viewW : Infinity;

    // A fling: let the native glide run; its momentum end settles the rail.
    if (fromDrag && Math.abs(ne.velocity?.x ?? 0) > FLING_VELOCITY) {
      pending.current = null;
      return;
    }

    let target: number;
    if (!fromDrag && pending.current !== null && Math.abs(x - pending.current) < step) {
      // A momentum end on the way to where we are heading: keep going. (Far
      // from it means something else scrolled the rail; settle afresh.)
      target = pending.current;
    } else {
      const dx = x - rest.current;
      if (fromDrag && dx > SWIPE_MIN) target = (Math.floor(rest.current / step + 1e-3) + 1) * step;
      else if (fromDrag && dx < -SWIPE_MIN) target = (Math.ceil(rest.current / step - 1e-3) - 1) * step;
      else target = Math.round(x / step) * step;
      // Nearer the end than the step before it: rest on the end.
      if (x > max - step / 2) target = Math.max(target, max);
    }
    target = Math.max(0, Math.min(target, max));

    rest.current = target;
    if (Math.abs(target - x) > 1) {
      pending.current = target;
      ref.current?.scrollTo({ x: target, animated: true });
    } else {
      pending.current = null;
    }
  };

  const props = {
    onScrollEndDrag: (e: any) => settle(e, true),
    onMomentumScrollEnd: (e: any) => settle(e, false),
  };
  return { ref, props, step, setRef: (n: ScrollView | null) => { ref.current = n; } };
}

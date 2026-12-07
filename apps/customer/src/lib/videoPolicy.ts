// When a hero clip may play. One video at a time, only in the big spots (the
// featured trek card, the trek page's top photo); every rail and grid card
// stays a still photo, so swiping never decodes video.
//
// Plays only when ALL hold:
// - the screen is the one on top (navigating away stops it);
// - the phone is on Wi-Fi (never spend someone's mobile data on a clip);
// - the system "reduce motion" setting is off.
// Callers add their own "is it on screen" check.
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useNetInfo } from '@react-native-community/netinfo';

/** Master switch for hero clips. Off: every screen shows its photo only. */
export const HERO_VIDEOS = true;

export function useHeroVideoAllowed(): boolean {
  const focused = useIsFocused();
  const net = useNetInfo();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduceMotion(on));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub.remove(); };
  }, []);

  const onWifi =
    (net.type === 'wifi' || net.type === 'ethernet') &&
    !(net.details as { isConnectionExpensive?: boolean } | null)?.isConnectionExpensive;

  return HERO_VIDEOS && focused && onWifi && !reduceMotion;
}

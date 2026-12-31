import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Durations of the few animations, in milliseconds. */
export const motion = {
  enter: 250,
  exit: 180,
  /** One way of the skeleton's opacity pulse. */
  pulse: 900,
} as const;

/** Web: the native driver does not exist there. */
export const useNativeDriver = Platform.OS !== 'web';

/**
 * True when the user asked the system to reduce motion (iOS, Android, or
 * `prefers-reduced-motion` on the web): animations are then skipped.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

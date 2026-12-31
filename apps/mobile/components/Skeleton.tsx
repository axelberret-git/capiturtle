import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import type { DimensionValue } from 'react-native';

import { motion, useNativeDriver, useReducedMotion } from './motion';
import { useTheme } from '../theme';

export interface SkeletonProps {
  width: DimensionValue;
  height: number;
  /** Defaults to 6; a card-sized block takes 12. */
  borderRadius?: number;
}

/**
 * A `border` block standing for content on its way, with a light opacity
 * pulse that stops when the user reduces motion. No spinner. Hidden from
 * screen readers: the loading area says "Chargement" once.
 */
export function Skeleton({ width, height, borderRadius }: SkeletonProps) {
  const { colors, radius } = useTheme();
  const reducedMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(1);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: motion.pulse, useNativeDriver }),
        Animated.timing(opacity, { toValue: 1, duration: motion.pulse, useNativeDriver }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [reducedMotion, opacity]);

  return (
    <Animated.View
      testID="skeleton"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: borderRadius ?? radius.sm,
        backgroundColor: colors.border,
        opacity,
      }}
    />
  );
}

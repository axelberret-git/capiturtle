import type { TextStyle } from 'react-native';

/**
 * One loaded family per weight. Never combined with `fontWeight`, which can
 * synthesise a fake weight on Android.
 */
export const interFamilies = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
} as const;

export type TextVariant =
  'display' | 'title' | 'heading' | 'section' | 'body' | 'label' | 'caption';

export type FontWeight = keyof typeof interFamilies;

interface VariantSpec {
  size: number;
  weight: FontWeight;
  /** Multiple of the size: React Native wants points, hence the conversion below. */
  lineHeight: number;
  letterSpacing?: number;
}

const variants: Record<TextVariant, VariantSpec> = {
  display: { size: 32, weight: 'semiBold', lineHeight: 1.2, letterSpacing: -0.32 },
  title: { size: 24, weight: 'semiBold', lineHeight: 1.2 },
  heading: { size: 20, weight: 'semiBold', lineHeight: 1.3 },
  section: { size: 16, weight: 'medium', lineHeight: 1.4 },
  body: { size: 16, weight: 'regular', lineHeight: 1.4 },
  label: { size: 14, weight: 'medium', lineHeight: 1.4 },
  caption: { size: 12, weight: 'regular', lineHeight: 1.4 },
};

/** System font weights, used only when Inter could not be loaded. */
const systemWeights: Record<FontWeight, TextStyle['fontWeight']> = {
  regular: '400',
  medium: '500',
  semiBold: '600',
};

export type Typography = Record<TextVariant, TextStyle>;

/**
 * Text styles of every role, with tabular figures everywhere. If Inter failed
 * to load, the app still starts with the system font and its own weights.
 */
export function createTypography(interLoaded: boolean): Typography {
  const entries = Object.entries(variants).map(([name, spec]) => {
    const style: TextStyle = {
      fontSize: spec.size,
      // 32 × 1.2 = 38.4: rounded to 1 decimal to avoid binary noise (38.400000000000006).
      lineHeight: Math.round(spec.size * spec.lineHeight * 10) / 10,
      fontVariant: ['tabular-nums'],
      ...(spec.letterSpacing === undefined ? {} : { letterSpacing: spec.letterSpacing }),
      ...(interLoaded
        ? { fontFamily: interFamilies[spec.weight] }
        : { fontWeight: systemWeights[spec.weight] }),
    };
    return [name, style] as const;
  });
  return Object.fromEntries(entries) as Typography;
}

/**
 * Another weight for a role that the scale does not list (12 / 500 for tags,
 * 14 / 400 for key-value labels): Inter's family of that weight, or the system
 * weight when Inter is not loaded.
 */
export function weightStyle(typography: Typography, weight: FontWeight): TextStyle {
  return typography.body.fontFamily === undefined
    ? { fontWeight: systemWeights[weight] }
    : { fontFamily: interFamilies[weight] };
}

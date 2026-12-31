import { Text as NativeText } from 'react-native';
import type { TextProps as NativeTextProps } from 'react-native';

import { useTheme, weightStyle } from '../theme';
import type { ColorTokens, FontWeight, TextVariant } from '../theme';

export interface TextProps extends NativeTextProps {
  variant?: TextVariant;
  /** Colour token; `textSecondary` for captions, `textPrimary` otherwise. */
  color?: keyof ColorTokens;
  /** Another weight than the role's, for the few styles the scale does not list. */
  weight?: FontWeight;
}

/**
 * Every text of the app: a typography role and a colour token, tabular figures.
 * The system text size is honoured (font scaling is never disabled).
 */
export function Text({ variant = 'body', color, weight, style, ...props }: TextProps) {
  const { typography, colors } = useTheme();
  const colorToken = color ?? (variant === 'caption' ? 'textSecondary' : 'textPrimary');
  return (
    <NativeText
      {...props}
      style={[
        typography[variant],
        weight ? weightStyle(typography, weight) : null,
        { color: colors[colorToken] },
        style,
      ]}
    />
  );
}

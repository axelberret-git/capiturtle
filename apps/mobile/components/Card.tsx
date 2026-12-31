import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import { breakpoints, useTheme } from '../theme';

export interface CardProps extends Omit<ViewProps, 'style'> {
  children: ReactNode;
  /** False for a card that holds a List: its rows carry their own margins. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** `surface`, border 1, radius 12; 16 inside, 20 on a wide screen. */
export function Card({ children, padded = true, style, ...props }: CardProps) {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const padding = width >= breakpoints.wide ? spacing.xl : spacing.lg;
  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.lg,
          padding: padded ? padding : 0,
          // Keeps the first and last rows' pressed background inside the corners.
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

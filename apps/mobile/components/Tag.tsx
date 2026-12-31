import { View } from 'react-native';

import { Text } from './Text';
import { useTheme } from '../theme';

/** 12 / 500 in `textSecondary`, border 1, radius 6, 2 × 8 inside. */
export function Tag({ label }: { label: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.sm,
        paddingVertical: 2,
        paddingHorizontal: spacing.sm,
      }}
    >
      <Text variant="caption" weight="medium" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

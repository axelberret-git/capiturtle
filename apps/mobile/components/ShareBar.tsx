import { View } from 'react-native';

import { shareWidth } from '../format';
import { useTheme } from '../theme';

/**
 * A share, drawn: 4 high, radius 2, `border` track, `accent` fill, clamped
 * between 0 and 100 %. Decorative: the share is always written next to it.
 */
export function ShareBar({ percent }: { percent: string }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' }}
    >
      <View
        testID="share-bar-fill"
        style={{ width: shareWidth(percent), height: '100%', backgroundColor: colors.accent }}
      />
    </View>
  );
}

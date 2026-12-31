import { Pressable, View } from 'react-native';

import { useFocusRing } from './focus';
import { Text } from './Text';
import { useTheme } from '../theme';

/**
 * The periods of the performance views. The app's own list until the
 * performance engine (CAP-7) shares its enum through packages/shared.
 */
export const PERIODS = ['1D', '5D', '1M', '3M', 'YTD', '1Y', '5Y', 'ALL'] as const;
export type Period = (typeof PERIODS)[number];

const PERIOD_LABELS: Record<Period, string> = {
  '1D': '1J',
  '5D': '5J',
  '1M': '1M',
  '3M': '3M',
  YTD: 'YTD',
  '1Y': '1A',
  '5Y': '5A',
  ALL: 'Tout',
};

/** What a screen reader says: "1J" alone means little. */
const PERIOD_NAMES: Record<Period, string> = {
  '1D': '1 jour',
  '5D': '5 jours',
  '1M': '1 mois',
  '3M': '3 mois',
  YTD: 'depuis le début de l’année',
  '1Y': '1 an',
  '5Y': '5 ans',
  ALL: 'depuis le début',
};

export interface PeriodSelectorProps {
  value: Period;
  onChange(period: Period): void;
  accessibilityLabel?: string;
}

/**
 * 1J … Tout: 44-high touch zones around 32-high pills, at least 38 wide,
 * radius 8. The active one is `primary` / `onPrimary`, never gold. Fits 358
 * points.
 */
export function PeriodSelector({
  value,
  onChange,
  accessibilityLabel = 'Période',
}: PeriodSelectorProps) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', justifyContent: 'space-between' }}
    >
      {PERIODS.map((period) => (
        <PeriodButton
          key={period}
          period={period}
          selected={period === value}
          onPress={() => onChange(period)}
        />
      ))}
    </View>
  );
}

function PeriodButton({
  period,
  selected,
  onPress,
}: {
  period: Period;
  selected: boolean;
  onPress(): void;
}) {
  const { colors, radius, touchTarget } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={PERIOD_NAMES[period]}
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={{ minHeight: touchTarget, justifyContent: 'center' }}
    >
      {(state) => {
        // `hovered` exists on the web only.
        const hovered = 'hovered' in state && state.hovered === true;
        return (
          <View
            style={[
              {
                minHeight: 32,
                minWidth: 38,
                paddingHorizontal: 6,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.md,
                backgroundColor: selected
                  ? colors.primary
                  : hovered || state.pressed
                    ? colors.surfaceSelected
                    : 'transparent',
              },
              focus.ringStyle,
            ]}
          >
            <Text variant="label" color={selected ? 'onPrimary' : 'textSecondary'}>
              {PERIOD_LABELS[period]}
            </Text>
          </View>
        );
      }}
    </Pressable>
  );
}

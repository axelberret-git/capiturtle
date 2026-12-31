import { Pressable, View } from 'react-native';

import { DISABLED_OPACITY, PRESSED_OPACITY } from './Button';
import { useFocusRing } from './focus';
import { Text } from './Text';
import { useTheme } from '../theme';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  segments: readonly Segment<T>[];
  /** The active segment; T comes from `segments` only. */
  value: NoInfer<T>;
  onChange(value: NoInfer<T>): void;
  /** What the control chooses ("Type d'ordre"), for screen readers. */
  accessibilityLabel: string;
  disabled?: boolean;
}

/**
 * Exclusive choice ("Achat" / "Vente"): `background`, border, radius 8, 3 inside,
 * gap 4. Active segment: `surface` with an `accent` border.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        gap: spacing.xs,
        padding: 3,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
        opacity: disabled ? DISABLED_OPACITY : 1,
      }}
    >
      {segments.map((segment) => (
        <SegmentButton
          key={segment.value}
          label={segment.label}
          selected={segment.value === value}
          disabled={disabled}
          onPress={() => onChange(segment.value)}
        />
      ))}
    </View>
  );
}

interface SegmentButtonProps {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress(): void;
}

function SegmentButton({ label, selected, disabled, onPress }: SegmentButtonProps) {
  const { colors, spacing, radius, touchTarget } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={({ pressed }) => [
        {
          flex: 1,
          minHeight: touchTarget,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: spacing.md,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: selected ? colors.accent : 'transparent',
          backgroundColor: selected ? colors.surface : 'transparent',
          opacity: pressed && !selected ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
    >
      <Text variant="label" color={selected ? 'textPrimary' : 'textSecondary'}>
        {label}
      </Text>
    </Pressable>
  );
}

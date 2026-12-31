import Check from 'lucide-react-native/icons/check';
import { Pressable, View } from 'react-native';

import { DISABLED_OPACITY, PRESSED_OPACITY } from './Button';
import { useFocusRing } from './focus';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from '../theme';

/** The box is 20; its check mark fits inside. */
const BOX_SIZE = 20;
const CHECK_SIZE = 14;

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
  disabled?: boolean;
}

/** A 20 box in a 44-high area; the label is pressable too. Checked: `primary` with an `onPrimary` mark. */
export function Checkbox({ label, checked, onChange, disabled = false }: CheckboxProps) {
  const { colors, spacing, radius, touchTarget } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={({ pressed }) => [
        {
          minHeight: touchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: spacing.md,
          borderRadius: radius.sm,
          opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
    >
      <View
        style={{
          width: BOX_SIZE,
          height: BOX_SIZE,
          borderRadius: radius.sm,
          borderWidth: 1,
          alignItems: 'center',
          justifyContent: 'center',
          borderColor: checked ? colors.primary : colors.fieldBorder,
          backgroundColor: checked ? colors.primary : colors.surface,
        }}
      >
        {checked ? <Icon icon={Check} size={CHECK_SIZE} color="onPrimary" /> : null}
      </View>
      <Text variant="body">{label}</Text>
    </Pressable>
  );
}

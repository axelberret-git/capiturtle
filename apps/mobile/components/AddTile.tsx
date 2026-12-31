import Plus from 'lucide-react-native/icons/plus';
import { Pressable } from 'react-native';

import { DISABLED_OPACITY, PRESSED_OPACITY } from './Button';
import { useFocusRing } from './focus';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from '../theme';

export interface AddTileProps {
  label: string;
  onPress?(): void;
  disabled?: boolean;
}

/** "Ajouter une enveloppe": at least 56 high, radius 12, dashed border 1.5, plus icon. */
export function AddTile({ label, onPress, disabled = false }: AddTileProps) {
  const { colors, spacing, radius, icon } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={(state) => [
        {
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.lg,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: colors.border,
          // `hovered` exists on the web only.
          backgroundColor:
            'hovered' in state && state.hovered === true && !disabled
              ? colors.surfaceSelected
              : 'transparent',
          opacity: disabled ? DISABLED_OPACITY : state.pressed ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
    >
      <Icon icon={Plus} size={icon.sizeSmall} />
      <Text variant="label">{label}</Text>
    </Pressable>
  );
}

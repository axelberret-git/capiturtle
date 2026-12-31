import { Pressable, StyleSheet, View } from 'react-native';
import type { Ref } from 'react';
import type { HostInstance, PressableProps } from 'react-native';

import { useFocusRing } from './focus';
import { Icon, type LucideIcon } from './Icon';
import { Text } from './Text';
import { useTheme } from '../theme';

/** Opacity of a disabled control. */
export const DISABLED_OPACITY = 0.45;
/** Opacity while pressed: a light feedback, the same everywhere. */
export const PRESSED_OPACITY = 0.8;

type BaseProps = Omit<PressableProps, 'children' | 'style' | 'disabled'> & {
  disabled?: boolean;
  /** React 19 passes refs as props: a menu opens from its button. */
  ref?: Ref<HostInstance>;
};

export interface ButtonProps extends BaseProps {
  label: string;
  variant?: 'primary' | 'secondary';
  /** Facultative icon, before the label. */
  icon?: LucideIcon;
}

/** Main or secondary button: at least 48 high, label 14 / 500. */
export function Button({
  label,
  variant = 'primary',
  icon,
  disabled = false,
  onFocus,
  onBlur,
  ...props
}: ButtonProps) {
  const { colors, spacing, radius, icon: iconSizes } = useTheme();
  const focus = useFocusRing();
  const primary = variant === 'primary';
  const textColor = primary ? 'onPrimary' : 'textPrimary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onFocus={(event) => {
        focus.onFocus();
        onFocus?.(event);
      }}
      onBlur={(event) => {
        focus.onBlur();
        onBlur?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: 48,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.md,
          gap: spacing.sm,
          backgroundColor: primary ? colors.primary : 'transparent',
          borderColor: primary ? colors.primary : colors.border,
          opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
      {...props}
    >
      {icon ? <Icon icon={icon} size={iconSizes.sizeSmall} color={textColor} /> : null}
      <Text variant="label" color={textColor}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface LinkButtonProps extends BaseProps {
  label: string;
}

/** A text action in gold ("Voir les 12 ordres"), in a 44-high touch area. */
export function LinkButton({
  label,
  disabled = false,
  onFocus,
  onBlur,
  ...props
}: LinkButtonProps) {
  const { touchTarget, radius } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onFocus={(event) => {
        focus.onFocus();
        onFocus?.(event);
      }}
      onBlur={(event) => {
        focus.onBlur();
        onBlur?.(event);
      }}
      style={({ pressed }) => [
        {
          minHeight: touchTarget,
          justifyContent: 'center',
          alignSelf: 'flex-start',
          borderRadius: radius.sm,
          opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
      {...props}
    >
      <Text variant="label" color="accentText">
        {label}
      </Text>
    </Pressable>
  );
}

export interface IconButtonProps extends BaseProps {
  icon: LucideIcon;
  /** Required: an icon alone says nothing to a screen reader. */
  accessibilityLabel: string;
  bordered?: boolean;
}

/** A 44 × 44 icon button, with or without a border. */
export function IconButton({
  icon,
  accessibilityLabel,
  bordered = false,
  disabled = false,
  onFocus,
  onBlur,
  ...props
}: IconButtonProps) {
  const { colors, radius, touchTarget, icon: iconSizes } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onFocus={(event) => {
        focus.onFocus();
        onFocus?.(event);
      }}
      onBlur={(event) => {
        focus.onBlur();
        onBlur?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          width: touchTarget,
          height: touchTarget,
          borderRadius: radius.md,
          borderColor: bordered ? colors.border : 'transparent',
          opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
      {...props}
    >
      <View pointerEvents="none">
        <Icon icon={icon} size={iconSizes.sizeSmall} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});

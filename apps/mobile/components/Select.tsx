import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { useRef, useState } from 'react';
import { Pressable } from 'react-native';
import type { HostInstance } from 'react-native';

import { FieldFrame, useFieldA11y } from './Field';
import type { FieldMessageProps } from './Field';
import { useFocusRing } from './focus';
import { Icon } from './Icon';
import { Popover, PopoverItem } from './Popover';
import { Text } from './Text';
import { useTheme } from '../theme';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string> extends FieldMessageProps {
  label: string;
  options: readonly SelectOption<T>[];
  /** The choice; T comes from `options` only. */
  value: NoInfer<T> | null;
  onChange(value: NoInfer<T>): void;
  placeholder?: string;
  disabled?: boolean;
}

/** A field that opens a list of choices; the open list follows the Menu rules. */
export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
  placeholder = 'Choisir',
  help,
  error,
  disabled = false,
}: SelectProps<T>) {
  const { colors, spacing, radius, icon } = useTheme();
  const focus = useFocusRing();
  const a11y = useFieldA11y({ help, error });
  const anchor = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <FieldFrame
      label={label}
      help={help}
      error={error}
      messageId={a11y.messageId}
      disabled={disabled}
    >
      <Pressable
        ref={anchor}
        accessibilityRole="combobox"
        accessibilityLabel={`${label}, ${selected?.label ?? placeholder}`}
        accessibilityHint={a11y.hint}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
        style={[
          {
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.warning : colors.fieldBorder,
            backgroundColor: colors.surface,
          },
          focus.ringStyle,
        ]}
        {...a11y.webProps}
      >
        <Text
          variant="body"
          color={selected ? 'textPrimary' : 'textSecondary'}
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {selected?.label ?? placeholder}
        </Text>
        <Icon icon={ChevronDown} size={icon.sizeSmall} color="textSecondary" />
      </Pressable>
      <Popover
        visible={open}
        anchorRef={anchor}
        onClose={() => setOpen(false)}
        accessibilityLabel={label}
      >
        {options.map((option, index) => (
          <PopoverItem
            key={option.value}
            label={option.label}
            accessibilityRole="radio"
            selected={option.value === value}
            autoFocus={selected ? option.value === value : index === 0}
            onPress={() => {
              setOpen(false);
              onChange(option.value);
            }}
          />
        ))}
      </Popover>
    </FieldFrame>
  );
}

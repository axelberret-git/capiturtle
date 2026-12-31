import { TextInput } from 'react-native';
import type { TextInputProps } from 'react-native';

import { FieldFrame, useFieldA11y } from './Field';
import type { FieldMessageProps } from './Field';
import { useFocusRing } from './focus';
import { useTheme } from '../theme';

export interface TextFieldProps
  extends FieldMessageProps, Omit<TextInputProps, 'style' | 'editable' | 'placeholderTextColor'> {
  label: string;
  disabled?: boolean;
}

/**
 * A text field: label above, at least 48 high, 12 inside, radius 8, `surface`
 * background, field border (`warning` on error), body text.
 */
export function TextField({
  label,
  help,
  error,
  disabled = false,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const { colors, typography, spacing, radius } = useTheme();
  const focus = useFocusRing({ always: true });
  const a11y = useFieldA11y({ help, error });
  // A line height on an iOS text input pushes the text down and clips its
  // descenders (g, y): the input keeps the body font without it.
  const { lineHeight: _lineHeight, ...inputText } = typography.body;

  return (
    <FieldFrame
      label={label}
      help={help}
      error={error}
      messageId={a11y.messageId}
      disabled={disabled}
    >
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={a11y.hint}
        accessibilityState={{ disabled }}
        editable={!disabled}
        placeholderTextColor={colors.textSecondary}
        onFocus={(event) => {
          focus.onFocus();
          onFocus?.(event);
        }}
        onBlur={(event) => {
          focus.onBlur();
          onBlur?.(event);
        }}
        style={[
          inputText,
          {
            minHeight: 48,
            textAlignVertical: 'center',
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.warning : colors.fieldBorder,
            backgroundColor: colors.surface,
            color: colors.textPrimary,
          },
          // Browsers draw their own outline on inputs: ours replaces it.
          focus.ringStyle ?? { outlineWidth: 0 },
        ]}
        {...a11y.webProps}
        {...props}
      />
    </FieldFrame>
  );
}

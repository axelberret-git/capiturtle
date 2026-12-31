import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { DISABLED_OPACITY } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from '../theme';

/** Size of the icon next to a 12-point message. */
const MESSAGE_ICON_SIZE = 16;

export interface FieldMessageProps {
  /** Help under the field. */
  help?: string | undefined;
  /** Error under the field: replaces the help, in `warning` (red is kept for falls). */
  error?: string | undefined;
}

/** What screen readers need to tie a field to its message. */
export interface FieldA11y {
  messageId: string;
  /** Read after the label on iOS and Android. */
  hint: string | undefined;
  /** Web: `aria-describedby` and `aria-invalid` on the input. */
  webProps: object;
}

export function useFieldA11y({ help, error }: FieldMessageProps): FieldA11y {
  const messageId = `field-message-${useId().replace(/:/g, '')}`;
  const message = error ?? help;
  return {
    messageId,
    hint: message,
    webProps: message
      ? { 'aria-describedby': messageId, ...(error ? { 'aria-invalid': true } : {}) }
      : {},
  };
}

interface FieldFrameProps extends FieldMessageProps {
  label: string;
  messageId: string;
  disabled?: boolean;
  children: ReactNode;
}

/** Label above (gap 4), the control, then the help or the error below. */
export function FieldFrame({ label, help, error, messageId, disabled, children }: FieldFrameProps) {
  const { spacing } = useTheme();
  const message = error ?? help;
  return (
    <View style={{ gap: spacing.xs, opacity: disabled ? DISABLED_OPACITY : 1 }}>
      {/* The input carries the label for screen readers: this one is visual only. */}
      <Text variant="label" importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Text>
      {children}
      {message ? (
        <View
          nativeID={messageId}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
        >
          {error ? <Icon icon={TriangleAlert} size={MESSAGE_ICON_SIZE} color="warning" /> : null}
          <Text
            variant="caption"
            color={error ? 'warning' : 'textSecondary'}
            style={{ flexShrink: 1 }}
          >
            {message}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

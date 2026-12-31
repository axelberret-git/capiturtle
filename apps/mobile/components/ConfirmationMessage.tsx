import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { Card } from './Card';
import { Text } from './Text';
import { useTheme } from '../theme';

/**
 * "Ordre enregistré.": a card, 12 × 16 inside, 14 / 500. Announced to screen
 * readers without taking the focus: a live region on Android and the web, an
 * announcement on iOS (which has no live regions).
 */
export function ConfirmationMessage({ message }: { message: string }) {
  const { spacing } = useTheme();
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  return (
    <Card
      accessibilityLiveRegion="polite"
      style={{ paddingVertical: spacing.md, paddingHorizontal: spacing.lg }}
    >
      <Text variant="label">{message}</Text>
    </Card>
  );
}

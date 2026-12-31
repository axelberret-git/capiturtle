import { View } from 'react-native';

import { Button } from './Button';
import { Icon } from './Icon';
import type { LucideIcon } from './Icon';
import { Text } from './Text';
import { useTheme } from '../theme';

export interface EmptyStateProps {
  /** A line icon, never the logo. */
  icon: LucideIcon;
  title: string;
  text: string;
  action?: { label: string; onPress(): void };
}

/** Centred: a 48 icon in `accent`, a `heading` title, a `textSecondary` text (360 wide at most), an optional button. */
export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl }}>
      <Icon icon={icon} size={48} color="accent" />
      <Text variant="heading" accessibilityRole="header" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      <Text color="textSecondary" style={{ textAlign: 'center', maxWidth: 360 }}>
        {text}
      </Text>
      {action ? (
        <View style={{ marginTop: spacing.sm }}>
          <Button label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

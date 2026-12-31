import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { View } from 'react-native';

import { LinkButton } from './Button';
import { Icon } from './Icon';
import type { LucideIcon } from './Icon';
import { Text } from './Text';
import { useTheme } from '../theme';

export interface AlertBannerProps {
  /** Required: the banner's point in a few words ("Symbole à vérifier."). */
  title: string;
  message?: string;
  /** Required in effect: a warning triangle unless another icon says more. */
  icon?: LucideIcon;
  action?: { label: string; onPress(): void };
  /** Quieter: `surface` and a border instead of `warningSurface`. */
  subtle?: boolean;
}

/**
 * "Symbole à vérifier. Le dernier cours…": `warningSurface`, text and icon in
 * `warning`, radius 8, 12 inside, 14-point text. Read as one sentence.
 */
export function AlertBanner({
  title,
  message,
  icon = TriangleAlert,
  action,
  subtle = false,
}: AlertBannerProps) {
  const { colors, spacing, radius, icon: iconSizes } = useTheme();
  const textColor = subtle ? 'textPrimary' : 'warning';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.md,
        backgroundColor: subtle ? colors.surface : colors.warningSurface,
        borderWidth: subtle ? 1 : 0,
        borderColor: colors.border,
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon icon={icon} size={iconSizes.sizeSmall} color="warning" />
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text accessible variant="label" weight="regular" color={textColor}>
          <Text variant="label" color={textColor}>
            {title}
          </Text>
          {message ? ` ${message}` : null}
        </Text>
        {action ? <LinkButton label={action.label} onPress={action.onPress} /> : null}
      </View>
    </View>
  );
}

/**
 * The quiet banner of a failed refresh. Never hides the data: it sits above
 * the last known figures.
 */
export function NetworkErrorBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <AlertBanner
      subtle
      icon={WifiOff}
      title="Connexion impossible."
      message="Dernières données connues affichées."
      {...(onRetry ? { action: { label: 'Réessayer', onPress: onRetry } } : {})}
    />
  );
}

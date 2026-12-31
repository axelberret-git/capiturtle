import type { LucideIcon } from 'lucide-react-native';

import { useTheme } from '../theme';
import type { ColorTokens } from '../theme';

export type { LucideIcon };

export interface IconProps {
  /**
   * The icon, imported by its own path so that only it is bundled:
   * `import Calendar from 'lucide-react-native/icons/calendar'`.
   */
  icon: LucideIcon;
  /** 24 by default; 20 in buttons and menus. */
  size?: number;
  color?: keyof ColorTokens;
}

/**
 * Every icon of the app: 1.75 stroke, scaled with the icon as in the mockups
 * (no non-scaling stroke), coloured by a theme token. Decorative: the
 * component that holds it carries the accessible label.
 */
export function Icon({ icon: LucideIconComponent, size, color = 'textPrimary' }: IconProps) {
  const { colors, icon } = useTheme();
  return (
    <LucideIconComponent
      size={size ?? icon.size}
      color={colors[color]}
      strokeWidth={icon.strokeWidth}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}

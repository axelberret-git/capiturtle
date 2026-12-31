import type { ViewStyle } from 'react-native';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  /** Segments, tags. */
  sm: 6,
  /** Buttons, fields. */
  md: 8,
  /** Cards, menus. */
  lg: 12,
  /** Sheets, dialogs. */
  xl: 16,
} as const;

/** The only shadow: open menus and lists. */
export const menuShadow: ViewStyle = {
  boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
};

/** Minimum touch target, in points. */
export const touchTarget = 44;

export const icon = {
  strokeWidth: 1.75,
  /** Default size. */
  size: 24,
  /** In buttons and menus. */
  sizeSmall: 20,
} as const;

/** Window widths, in points, where the layout changes (CAP-71). */
export const breakpoints = {
  /** From here, a sheet becomes a centred dialog. */
  dialog: 640,
  /** From here, cards get more room and the dashboard has 2 columns. */
  wide: 760,
} as const;

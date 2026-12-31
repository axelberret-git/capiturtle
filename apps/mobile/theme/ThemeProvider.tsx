import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

import {
  darkColors,
  darkDataPalettes,
  lightColors,
  lightDataPalettes,
  type ColorScheme,
  type ColorTokens,
  type DataPalettes,
} from './colors';
import { icon, menuShadow, radius, spacing, touchTarget } from './dimensions';
import { DEFAULT_THEME_PREFERENCE, parseThemePreference, resolveColorScheme } from './preference';
import type { ThemePreference } from './preference';
import { asyncPreferenceStorage, THEME_PREFERENCE_KEY } from './preference-storage';
import type { PreferenceStorage } from './preference-storage';
import { useSystemColorScheme } from './system-scheme';
import { createTypography, type Typography } from './typography';

export interface Theme {
  /** The scheme drawn now. */
  scheme: ColorScheme;
  /** The user's choice: `system` follows the device, live. */
  preference: ThemePreference;
  /** Applies at once, without restart, and is remembered on the device. */
  setPreference(preference: ThemePreference): void;
  /** False until the remembered preference is read (or its reading failed). */
  preferenceLoaded: boolean;
  colors: ColorTokens;
  dataPalettes: DataPalettes;
  typography: Typography;
  spacing: typeof spacing;
  radius: typeof radius;
  menuShadow: typeof menuShadow;
  touchTarget: typeof touchTarget;
  icon: typeof icon;
}

const ThemeContext = createContext<Theme | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
  /** Whether Inter is loaded; otherwise the system font is used. */
  interLoaded: boolean;
  storage?: PreferenceStorage;
}

export function ThemeProvider({
  children,
  interLoaded,
  storage = asyncPreferenceStorage,
}: ThemeProviderProps) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_THEME_PREFERENCE);
  const [preferenceLoaded, setPreferenceLoaded] = useState(false);
  // A choice made while the stored one is still being read wins over it.
  const chosenDuringLoad = useRef(false);

  useEffect(() => {
    let active = true;
    storage
      .getItem(THEME_PREFERENCE_KEY)
      .then((stored) => {
        if (active && !chosenDuringLoad.current) setPreferenceState(parseThemePreference(stored));
      })
      .catch((error: unknown) => {
        console.warn('Theme preference unreadable, using the system theme', error);
      })
      .finally(() => {
        if (active) setPreferenceLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [storage]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      chosenDuringLoad.current = true;
      setPreferenceState(next);
      storage.setItem(THEME_PREFERENCE_KEY, next).catch((error: unknown) => {
        console.warn('Theme preference not saved', error);
      });
    },
    [storage],
  );

  const scheme = resolveColorScheme(preference, systemScheme);
  const typography = useMemo(() => createTypography(interLoaded), [interLoaded]);

  const theme = useMemo<Theme>(
    () => ({
      scheme,
      preference,
      setPreference,
      preferenceLoaded,
      colors: scheme === 'dark' ? darkColors : lightColors,
      dataPalettes: scheme === 'dark' ? darkDataPalettes : lightDataPalettes,
      typography,
      spacing,
      radius,
      menuShadow,
      touchTarget,
      icon,
    }),
    [scheme, preference, setPreference, preferenceLoaded, typography],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside a ThemeProvider');
  return theme;
}

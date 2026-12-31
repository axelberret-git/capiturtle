import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '../theme';
import type { PreferenceStorage } from '../theme';

const memoryStorage: PreferenceStorage = {
  getItem: () => Promise.resolve(null),
  setItem: () => Promise.resolve(),
};

/** A phone without notch: Jest has no native safe area. */
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function Providers({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider interLoaded storage={memoryStorage}>
        {children}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Renders inside the theme, light, with Inter considered loaded; rerender keeps it. */
export function renderWithTheme(element: ReactElement) {
  return render(element, { wrapper: Providers });
}

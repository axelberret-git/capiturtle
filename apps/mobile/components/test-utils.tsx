import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { ThemeProvider } from '../theme';
import type { PreferenceStorage } from '../theme';

const memoryStorage: PreferenceStorage = {
  getItem: () => Promise.resolve(null),
  setItem: () => Promise.resolve(),
};

/** Renders inside the theme, light, with Inter considered loaded. */
export function renderWithTheme(element: ReactElement) {
  return render(
    <ThemeProvider interLoaded storage={memoryStorage}>
      {element}
    </ThemeProvider>,
  );
}

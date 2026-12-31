import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import DesignSystemRoute from '../app/design-system';
import { darkColors, ThemeProvider } from '../theme';

async function renderScreen() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider interLoaded>
        <DesignSystemRoute />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await screen.findByText('Design system');
}

describe('design system screen (development)', () => {
  it('shows every colour token and typography role', async () => {
    await renderScreen();

    for (const token of ['background', 'fieldBorder', 'accentText', 'scrim', 'focus']) {
      expect(screen.getByText(token)).toBeOnTheScreen();
    }
    expect(screen.getByText('display, 32, 600')).toBeOnTheScreen();
    expect(screen.getByText('caption, 12, 400')).toBeOnTheScreen();
  });

  it('switches between system, light and dark at once', async () => {
    await renderScreen();
    const dark = screen.getByRole('radio', { name: 'Sombre' });
    expect(dark).not.toBeSelected();

    await act(async () => {
      fireEvent.press(dark);
    });

    expect(screen.getByRole('radio', { name: 'Sombre' })).toBeSelected();
    expect(screen.getByText(/Thème affiché : sombre \(préférence : sombre\)/)).toBeOnTheScreen();
    expect(screen.getByText(darkColors.background)).toBeOnTheScreen();
  });
});

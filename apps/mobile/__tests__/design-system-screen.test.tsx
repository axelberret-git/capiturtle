import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import DesignSystemRoute from '../app/design-system';
import { darkColors, lightColors, ThemeProvider } from '../theme';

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

  it('shows the French formatting samples, coloured by direction', async () => {
    await renderScreen();

    expect(screen.getAllByText('07/12/2026 à 09:12').length).toBeGreaterThan(0);
    expect(screen.getByText('15/07/2026 à 09:12')).toBeOnTheScreen();
    expect(screen.getByText('01/01/2027 à 00:00')).toBeOnTheScreen();
    expect(screen.getAllByText('Clôture du 23/12').length).toBeGreaterThan(0);
    expect(screen.getByText('\u221224,00\u00A0€')).toHaveStyle({ color: lightColors.negative });
    expect(screen.getByText('+319,50\u00A0€')).toHaveStyle({ color: lightColors.positive });
    expect(screen.getByText('0,00\u00A0€')).toHaveStyle({ color: lightColors.textSecondary });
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

  it('shows the display components with the brief data', async () => {
    await renderScreen();

    expect(screen.getByText('+387,90\u00A0€ (+8,5\u00A0%)')).toHaveProp(
      'accessibilityLabel',
      'en hausse de 387,90 euros, soit 8,5 %',
    );
    expect(screen.getByLabelText('Prix de revient unitaire : 14,00\u00A0€')).toBeOnTheScreen();
    expect(screen.getAllByText('3\u202F181,50\u00A0€').length).toBeGreaterThan(1);

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /^PEA/ }));
    });
    expect(screen.getByText('Ligne ouverte : PEA')).toBeOnTheScreen();
  });

  it('never shows a raw escape sequence such as \\u2019', async () => {
    await renderScreen();

    expect(screen.queryAllByText(/\\u[0-9A-Fa-f]{4}/)).toHaveLength(0);
  });

  it('clears a field error once the field is valid', async () => {
    await renderScreen();
    expect(screen.getByText('Saisissez un montant, par exemple 140,00.')).toBeOnTheScreen();

    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Montant total'), '140,00');
    });
    expect(screen.queryByText('Saisissez un montant, par exemple 140,00.')).toBeNull();
  });

  it('turns a typed dot into a comma in amount fields', async () => {
    await renderScreen();

    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Montant total'), '140.00');
    });
    expect(screen.getByLabelText('Montant total')).toHaveProp('value', '140,00');
    expect(screen.queryByText('Saisissez un montant, par exemple 140,00.')).toBeNull();
  });

  it('opens the sheet and confirms the order once saved', async () => {
    await renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Ouvrir la feuille' }));
    });
    expect(screen.getByRole('header', { name: 'Nouvel ordre' })).toBeOnTheScreen();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Enregistrer' }));
    });
    expect(await screen.findByText('Ordre enregistré.')).toBeOnTheScreen();
  });
});

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { darkColors, lightColors } from './colors';
import type { PreferenceStorage } from './preference-storage';
import { THEME_PREFERENCE_KEY } from './preference-storage';
import { useSystemColorScheme } from './system-scheme';
import { ThemeProvider, useTheme } from './ThemeProvider';

jest.mock('./system-scheme', () => ({ useSystemColorScheme: jest.fn(() => 'light') }));
const systemScheme = jest.mocked(useSystemColorScheme);

function memoryStorage(stored: string | null = null) {
  const values = new Map<string, string>();
  if (stored !== null) values.set(THEME_PREFERENCE_KEY, stored);
  const storage: PreferenceStorage = {
    getItem: jest.fn((key: string) => Promise.resolve(values.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      values.set(key, value);
      return Promise.resolve();
    }),
  };
  return { storage, values };
}

function Probe() {
  const { scheme, preference, preferenceLoaded, colors, setPreference } = useTheme();
  return (
    <>
      <Text testID="state">{`${preference}/${scheme}/${preferenceLoaded ? 'loaded' : 'loading'}`}</Text>
      <Text testID="background">{colors.background}</Text>
      <Pressable testID="dark" onPress={() => setPreference('dark')} />
      <Pressable testID="system" onPress={() => setPreference('system')} />
    </>
  );
}

async function renderTheme(storage: PreferenceStorage) {
  const view = await render(
    <ThemeProvider interLoaded storage={storage}>
      <Probe />
    </ThemeProvider>,
  );
  await screen.findByText(/loaded$/);
  return view;
}

beforeEach(() => {
  systemScheme.mockReturnValue('light');
});

describe('ThemeProvider', () => {
  it('follows the system by default', async () => {
    systemScheme.mockReturnValue('dark');
    const { storage } = memoryStorage();
    await renderTheme(storage);

    expect(screen.getByTestId('state')).toHaveTextContent('system/dark/loaded');
    expect(screen.getByTestId('background')).toHaveTextContent(darkColors.background);
  });

  it('draws light when the system gives no scheme', async () => {
    systemScheme.mockReturnValue(null);
    const { storage } = memoryStorage();
    await renderTheme(storage);

    expect(screen.getByTestId('state')).toHaveTextContent('system/light/loaded');
  });

  it('applies a new preference at once and remembers it on the device', async () => {
    const { storage, values } = memoryStorage();
    await renderTheme(storage);

    await act(async () => {
      fireEvent.press(screen.getByTestId('dark'));
    });

    expect(screen.getByTestId('state')).toHaveTextContent('dark/dark/loaded');
    expect(screen.getByTestId('background')).toHaveTextContent(darkColors.background);
    expect(values.get(THEME_PREFERENCE_KEY)).toBe('dark');
  });

  it('starts with the remembered preference', async () => {
    const { storage } = memoryStorage('dark');
    await renderTheme(storage);

    expect(screen.getByTestId('state')).toHaveTextContent('dark/dark/loaded');
  });

  it('ignores an unknown remembered value and falls back to system', async () => {
    const { storage } = memoryStorage('sepia');
    await renderTheme(storage);

    expect(screen.getByTestId('state')).toHaveTextContent('system/light/loaded');
  });

  it('follows a system change made while the app is open, in system mode only', async () => {
    const { storage } = memoryStorage();
    const view = await renderTheme(storage);
    const tree = (
      <ThemeProvider interLoaded storage={storage}>
        <Probe />
      </ThemeProvider>
    );

    systemScheme.mockReturnValue('dark');
    await view.rerender(tree);
    expect(screen.getByTestId('state')).toHaveTextContent('system/dark/loaded');

    await act(async () => {
      fireEvent.press(screen.getByTestId('dark'));
    });
    systemScheme.mockReturnValue('light');
    await view.rerender(tree);
    expect(screen.getByTestId('state')).toHaveTextContent('dark/dark/loaded');
    expect(screen.getByTestId('background')).toHaveTextContent(darkColors.background);
  });

  it('starts with the system theme when the preference cannot be read', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const storage: PreferenceStorage = {
      getItem: () => Promise.reject(new Error('storage unavailable')),
      setItem: () => Promise.resolve(),
    };
    await renderTheme(storage);

    expect(screen.getByTestId('state')).toHaveTextContent('system/light/loaded');
    expect(screen.getByTestId('background')).toHaveTextContent(lightColors.background);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('keeps a choice made while the remembered one is still being read', async () => {
    let resolveRead: (value: string | null) => void = () => undefined;
    const storage: PreferenceStorage = {
      getItem: () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
      setItem: jest.fn(() => Promise.resolve()),
    };
    await render(
      <ThemeProvider interLoaded storage={storage}>
        <Probe />
      </ThemeProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('dark'));
    });
    await act(async () => {
      resolveRead('light');
    });

    expect(screen.getByTestId('state')).toHaveTextContent('dark/dark/loaded');
  });

  it('refuses to be used outside its provider', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Probe />)).rejects.toThrow('useTheme must be used inside a ThemeProvider');
    error.mockRestore();
  });
});

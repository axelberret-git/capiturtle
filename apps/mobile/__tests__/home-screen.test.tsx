import { APP_NAME, APP_SLOGAN } from '@capiturtle/shared';
import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../app/index';
import { ThemeProvider } from '../theme';

describe('HomeScreen', () => {
  it('shows the app name and slogan from the shared package', async () => {
    await render(
      <ThemeProvider interLoaded>
        <HomeScreen />
      </ThemeProvider>,
    );

    expect(await screen.findByText(APP_NAME)).toBeOnTheScreen();
    expect(screen.getByText(APP_SLOGAN)).toBeOnTheScreen();
  });

  it('links to the design system screen in development', async () => {
    await render(
      <ThemeProvider interLoaded>
        <HomeScreen />
      </ThemeProvider>,
    );

    expect(await screen.findByText('Design system (développement)')).toBeOnTheScreen();
  });
});

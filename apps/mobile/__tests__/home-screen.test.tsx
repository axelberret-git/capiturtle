import { APP_NAME, APP_SLOGAN } from '@capiturtle/shared';
import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../app/index';

describe('HomeScreen', () => {
  it('shows the app name and slogan from the shared package', async () => {
    await render(<HomeScreen />);

    expect(screen.getByText(APP_NAME)).toBeOnTheScreen();
    expect(screen.getByText(APP_SLOGAN)).toBeOnTheScreen();
  });
});

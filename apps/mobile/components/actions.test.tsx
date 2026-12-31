import { fireEvent, screen } from '@testing-library/react-native';
import Plus from 'lucide-react-native/icons/plus';
import X from 'lucide-react-native/icons/x';

import { Button, DISABLED_OPACITY, IconButton, LinkButton } from './Button';
import { renderWithTheme } from './test-utils';
import { lightColors } from '../theme';

describe('Button', () => {
  it('is announced as a button and calls onPress', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<Button label="Ajouter un ordre" onPress={onPress} />);

    fireEvent.press(screen.getByRole('button', { name: 'Ajouter un ordre' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws the primary button in primary / onPrimary, the secondary one with a border', async () => {
    await renderWithTheme(
      <>
        <Button label="Principal" icon={Plus} />
        <Button label="Secondaire" variant="secondary" />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Principal' })).toHaveStyle({
      backgroundColor: lightColors.primary,
      minHeight: 48,
      paddingHorizontal: 20,
      borderRadius: 8,
    });
    expect(screen.getByText('Principal')).toHaveStyle({ color: lightColors.onPrimary });
    expect(screen.getByRole('button', { name: 'Secondaire' })).toHaveStyle({
      backgroundColor: 'transparent',
      borderColor: lightColors.border,
    });
    expect(screen.getByText('Secondaire')).toHaveStyle({ color: lightColors.textPrimary });
  });

  it('cannot be pressed when disabled, and says so', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<Button label="Ajouter un ordre" disabled onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Ajouter un ordre' });

    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(button).toHaveStyle({ opacity: DISABLED_OPACITY });
  });
});

describe('LinkButton', () => {
  it('shows gold text in a 44-high area and calls onPress', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<LinkButton label="Voir les 12 ordres" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Voir les 12 ordres' });

    expect(button).toHaveStyle({ minHeight: 44 });
    expect(screen.getByText('Voir les 12 ordres')).toHaveStyle({ color: lightColors.accentText });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('cannot be pressed when disabled', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<LinkButton label="Voir les 12 ordres" disabled onPress={onPress} />);

    fireEvent.press(screen.getByRole('button', { name: 'Voir les 12 ordres' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Voir les 12 ordres' })).toBeDisabled();
  });
});

describe('IconButton', () => {
  it('is 44 × 44 and named by its accessibility label', async () => {
    const onPress = jest.fn();
    await renderWithTheme(
      <IconButton icon={X} accessibilityLabel="Fermer" bordered onPress={onPress} />,
    );
    const button = screen.getByRole('button', { name: 'Fermer' });

    expect(button).toHaveStyle({ width: 44, height: 44, borderColor: lightColors.border });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('requires an accessibility label in its type', async () => {
    // @ts-expect-error -- an icon alone says nothing to a screen reader
    await renderWithTheme(<IconButton icon={X} />);
    expect(screen.getByRole('button')).toBeOnTheScreen();
  });

  it('cannot be pressed when disabled', async () => {
    const onPress = jest.fn();
    await renderWithTheme(
      <IconButton icon={X} accessibilityLabel="Fermer" disabled onPress={onPress} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Fermer' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeDisabled();
  });
});

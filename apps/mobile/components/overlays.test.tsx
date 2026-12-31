import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import Inbox from 'lucide-react-native/icons/inbox';
import Pencil from 'lucide-react-native/icons/pencil';
import { createRef } from 'react';
import * as ReactNative from 'react-native';
import type { HostInstance } from 'react-native';

import { AlertBanner, NetworkErrorBanner } from './AlertBanner';
import { ConfirmationMessage } from './ConfirmationMessage';
import { EmptyState } from './EmptyState';
import type { Frame } from './measure';
import { Menu } from './Menu';
import { PeriodSelector } from './PeriodSelector';
import { Sheet } from './Sheet';
import { Skeleton } from './Skeleton';
import { renderWithTheme } from './test-utils';
import { Text } from './Text';
import { lightColors } from '../theme';

// No layout under Jest: every anchor sits at the top of a phone screen.
jest.mock('./measure', () => ({
  measureInWindow: (_element: unknown, onFrame: (frame: Frame) => void) =>
    onFrame({ x: 16, y: 100, width: 44, height: 44 }),
}));

function windowOf(width: number) {
  jest
    .spyOn(ReactNative.Dimensions, 'get')
    .mockReturnValue({ width, height: 844, scale: 3, fontScale: 1 });
}

afterEach(() => jest.restoreAllMocks());

interface HostNode {
  type: unknown;
  props: object;
  children: readonly (HostNode | string)[];
}

/** RNTL 14 has no UNSAFE_getByType: the first host element of that type. */
function findHost(node: HostNode, type: string): HostNode | null {
  if (node.type === type) return node;
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    const found = findHost(child, type);
    if (found) return found;
  }
  return null;
}

describe('PeriodSelector', () => {
  it('offers the 8 periods, the active one in primary, never gold', async () => {
    await renderWithTheme(<PeriodSelector value="1Y" onChange={jest.fn()} />);

    expect(screen.getAllByRole('radio')).toHaveLength(8);
    for (const label of ['1J', '5J', '1M', '3M', 'YTD', '1A', '5A', 'Tout']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    const active = screen.getByRole('radio', { name: '1 an' });
    expect(active).toBeSelected();
    expect(screen.getByText('1A')).toHaveStyle({ color: lightColors.onPrimary });
    expect(screen.getByText('1A').parent).toHaveStyle({
      backgroundColor: lightColors.primary,
      minHeight: 32,
      minWidth: 38,
      borderRadius: 8,
    });
    expect(screen.getByText('5A')).toHaveStyle({ color: lightColors.textSecondary });
  });

  it('keeps a 44-high touch zone and returns the chosen period', async () => {
    const onChange = jest.fn();
    await renderWithTheme(<PeriodSelector value="1Y" onChange={onChange} />);
    const ytd = screen.getByRole('radio', { name: 'depuis le début de l’année' });

    expect(ytd).toHaveStyle({ minHeight: 44 });
    fireEvent.press(ytd);
    expect(onChange).toHaveBeenCalledWith('YTD');
  });
});

describe('Menu', () => {
  it('runs the chosen action and closes', async () => {
    const onClose = jest.fn();
    const onEdit = jest.fn();
    const anchorRef = createRef<HostInstance>();
    await renderWithTheme(
      <Menu
        visible
        anchorRef={anchorRef}
        onClose={onClose}
        accessibilityLabel="Actions de l’ordre"
        items={[
          { label: 'Modifier', icon: Pencil, onPress: onEdit },
          { label: 'Supprimer', onPress: jest.fn() },
        ]}
      />,
    );

    expect(await screen.findByLabelText('Actions de l’ordre')).toHaveProp(
      'accessibilityRole',
      'menu',
    );
    fireEvent.press(screen.getByRole('menuitem', { name: 'Modifier' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('closes on a press outside without running anything', async () => {
    const onClose = jest.fn();
    const onEdit = jest.fn();
    await renderWithTheme(
      <Menu
        visible
        anchorRef={createRef<HostInstance>()}
        onClose={onClose}
        accessibilityLabel="Actions"
        items={[{ label: 'Modifier', onPress: onEdit }]}
      />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Fermer la liste' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
  });
});

describe('Sheet', () => {
  function renderSheet(onClose = jest.fn(), visible = true) {
    return renderWithTheme(
      <Sheet visible={visible} onClose={onClose} title="Nouvel ordre">
        <Text>Contenu</Text>
      </Sheet>,
    );
  }

  it('is a modal window named by its title, closed by its button', async () => {
    windowOf(390);
    const onClose = jest.fn();
    await renderSheet(onClose);

    expect(screen.getByRole('header', { name: 'Nouvel ordre' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Nouvel ordre')).toHaveProp('accessibilityViewIsModal', true);
    fireEvent.press(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on the scrim and on the Android back button or Escape', async () => {
    windowOf(390);
    const onClose = jest.fn();
    await renderSheet(onClose);

    // The scrim starts transparent (its fade-in): hidden for the queries.
    fireEvent.press(screen.getByTestId('sheet-scrim', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    // React Native's Modal reports both as onRequestClose.
    expect(findHost(screen.container, 'Modal')?.props).toMatchObject({ onRequestClose: onClose });
  });

  it('is a bottom sheet under 640, with top corners of 16', async () => {
    windowOf(390);
    await renderSheet();

    expect(screen.getByLabelText('Nouvel ordre')).toHaveStyle({
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      backgroundColor: lightColors.background,
    });
  });

  it('is a centred window of 480 to 520 from 640', async () => {
    windowOf(640);
    await renderSheet();
    expect(screen.getByLabelText('Nouvel ordre')).toHaveStyle({ width: 480, borderRadius: 16 });
  });

  it('is 520 wide on a large screen', async () => {
    windowOf(1440);
    await renderSheet();
    expect(screen.getByLabelText('Nouvel ordre')).toHaveStyle({ width: 520 });
  });

  it('leaves after its closing animation', async () => {
    windowOf(390);
    const result = await renderSheet();

    await result.rerender(
      <Sheet visible={false} onClose={jest.fn()} title="Nouvel ordre">
        <Text>Contenu</Text>
      </Sheet>,
    );
    await waitFor(() => expect(screen.queryByText('Contenu')).toBeNull());
  });
});

describe('EmptyState', () => {
  it('shows a title, a text and an optional button, never a logo', async () => {
    const onPress = jest.fn();
    await renderWithTheme(
      <EmptyState
        icon={Inbox}
        title="Aucun ordre"
        text="Ajoutez votre premier ordre pour suivre votre enveloppe."
        action={{ label: 'Ajouter un ordre', onPress }}
      />,
    );

    expect(screen.getByRole('header', { name: 'Aucun ordre' })).toBeOnTheScreen();
    expect(screen.getByText(/Ajoutez votre premier ordre/)).toHaveStyle({
      color: lightColors.textSecondary,
      maxWidth: 360,
    });
    fireEvent.press(screen.getByRole('button', { name: 'Ajouter un ordre' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('image')).toBeNull();
  });
});

describe('AlertBanner', () => {
  it('reads its title and message as one text, in warning on warningSurface', async () => {
    await renderWithTheme(
      <AlertBanner
        title="Symbole à vérifier."
        message="Le dernier cours de cet actif n’a pas pu être rattaché."
      />,
    );
    const text = screen.getByText(
      'Symbole à vérifier. Le dernier cours de cet actif n’a pas pu être rattaché.',
    );

    expect(text).toHaveStyle({ color: lightColors.warning, fontSize: 14 });
    expect(text.parent?.parent).toHaveStyle({
      backgroundColor: lightColors.warningSurface,
      borderRadius: 8,
      padding: 12,
    });
  });
});

describe('NetworkErrorBanner', () => {
  it('says the data shown is the last known, and offers a retry', async () => {
    const onRetry = jest.fn();
    await renderWithTheme(<NetworkErrorBanner onRetry={onRetry} />);

    expect(
      screen.getByText('Connexion impossible. Dernières données connues affichées.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Réessayer' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('has no retry button when none is given', async () => {
    await renderWithTheme(<NetworkErrorBanner />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('ConfirmationMessage', () => {
  it('is announced without taking the focus', async () => {
    const announce = jest
      .spyOn(ReactNative.AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    await renderWithTheme(<ConfirmationMessage message="Ordre enregistré." />);

    expect(screen.getByText('Ordre enregistré.')).toHaveStyle({ fontSize: 14 });
    expect(screen.getByText('Ordre enregistré.').parent).toHaveProp(
      'accessibilityLiveRegion',
      'polite',
    );
    // jest-expo runs as iOS, which has no live regions.
    expect(announce).toHaveBeenCalledWith('Ordre enregistré.');
  });
});

describe('Skeleton', () => {
  it('is a border block hidden from screen readers', async () => {
    await renderWithTheme(<Skeleton width={120} height={16} />);

    expect(screen.getByTestId('skeleton', { includeHiddenElements: true })).toHaveStyle({
      width: 120,
      height: 16,
      backgroundColor: lightColors.border,
    });
    expect(screen.queryByTestId('skeleton')).toBeNull();
  });

  it('pulses, and stops once the user is known to reduce motion', async () => {
    const pulse = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
    const loop = jest
      .spyOn(ReactNative.Animated, 'loop')
      .mockReturnValue(pulse as unknown as ReturnType<typeof ReactNative.Animated.loop>);
    jest.spyOn(ReactNative.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await renderWithTheme(<Skeleton width={120} height={16} />);

    await waitFor(() => expect(pulse.stop).toHaveBeenCalled());
    expect(loop).toHaveBeenCalledTimes(1);
  });

  it('keeps pulsing when motion is allowed', async () => {
    const pulse = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
    jest
      .spyOn(ReactNative.Animated, 'loop')
      .mockReturnValue(pulse as unknown as ReturnType<typeof ReactNative.Animated.loop>);
    jest.spyOn(ReactNative.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await renderWithTheme(<Skeleton width={120} height={16} />);

    expect(pulse.start).toHaveBeenCalledTimes(1);
    expect(pulse.stop).not.toHaveBeenCalled();
  });
});

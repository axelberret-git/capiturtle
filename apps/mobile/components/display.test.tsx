import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { AddTile } from './AddTile';
import { Card } from './Card';
import { ChangeIndicator } from './ChangeIndicator';
import { FreshnessIndicator } from './FreshnessIndicator';
import { KeyValueList, List, ListItem } from './List';
import { ShareBar } from './ShareBar';
import { Tag } from './Tag';
import { renderWithTheme } from './test-utils';
import { Text } from './Text';
import { interFamilies, lightColors } from '../theme';

const MINUS = '\u2212';
const NBSP = '\u00A0';

describe('ChangeIndicator', () => {
  it('shows a rise in euros and percent, signed, in positive, read as one sentence', async () => {
    await renderWithTheme(<ChangeIndicator amount="387.9" percent="8.4749" />);
    const change = screen.getByText(`+387,90${NBSP}€ (+8,5${NBSP}%)`);

    expect(change).toHaveStyle({ color: lightColors.positive });
    expect(change).toHaveProp('accessibilityLabel', 'en hausse de 387,90 euros, soit 8,5 %');
  });

  it('shows a fall with the true minus sign, in negative', async () => {
    await renderWithTheme(<ChangeIndicator amount="-24" percent="-6.4" />);
    const change = screen.getByText(`${MINUS}24,00${NBSP}€ (${MINUS}6,4${NBSP}%)`);

    expect(change).toHaveStyle({ color: lightColors.negative });
    expect(change).toHaveProp('accessibilityLabel', 'en baisse de 24,00 euros, soit 6,4 %');
  });

  it('shows zero without a sign, in textSecondary', async () => {
    await renderWithTheme(<ChangeIndicator amount="-0.001" />);

    expect(screen.getByText(`0,00${NBSP}€`)).toHaveStyle({ color: lightColors.textSecondary });
  });

  it('signs each part on its own rounded value; the colour follows the euros', async () => {
    await renderWithTheme(<ChangeIndicator amount="0.5" percent="0.01" />);

    expect(screen.getByText(`+0,50${NBSP}€ (0,0${NBSP}%)`)).toHaveStyle({
      color: lightColors.positive,
    });
  });

  it('shows a percentage alone, coloured by it', async () => {
    await renderWithTheme(<ChangeIndicator percent="-6.4" />);

    expect(screen.getByText(`${MINUS}6,4${NBSP}%`)).toHaveStyle({ color: lightColors.negative });
  });

  it('never shows NaN', async () => {
    await renderWithTheme(<ChangeIndicator amount="abc" />);

    expect(screen.getByText('—')).toHaveProp('accessibilityLabel', 'Variation indisponible');
  });
});

describe('Card', () => {
  it('is a surface with a border, radius 12, 16 inside on a phone', async () => {
    await renderWithTheme(
      <Card testID="card">
        <Text>PEA</Text>
      </Card>,
    );

    expect(screen.getByTestId('card')).toHaveStyle({
      backgroundColor: lightColors.surface,
      borderColor: lightColors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 16,
    });
  });
});

describe('List', () => {
  it('separates rows, with no line above the first', async () => {
    await renderWithTheme(
      <List>
        <ListItem title="PEA" value="3 181,50 €" />
        <ListItem title="CTO" value="1 161,40 €" />
      </List>,
    );
    const first = StyleSheet.flatten(screen.getByText('PEA').parent?.parent?.parent?.props.style);
    const second = StyleSheet.flatten(screen.getByText('CTO').parent?.parent?.parent?.props.style);

    expect(first?.borderTopWidth).toBeUndefined();
    expect(second).toMatchObject({ borderTopWidth: 1, borderTopColor: lightColors.border });
  });

  it('shows title, subtitle, value and change in a 12 × 16 row', async () => {
    await renderWithTheme(
      <ListItem
        title="ETF Marchés émergents"
        subtitle="12,5 parts"
        value="351,00 €"
        change={<ChangeIndicator amount="-24" percent="-6.4" variant="label" />}
      />,
    );

    expect(screen.getByText('12,5 parts')).toHaveStyle({ color: lightColors.textSecondary });
    expect(screen.getByText('351,00 €')).toBeOnTheScreen();
    expect(screen.getByText(`${MINUS}24,00${NBSP}€ (${MINUS}6,4${NBSP}%)`)).toBeOnTheScreen();
    expect(screen.getByText('ETF Marchés émergents').parent?.parent).toHaveStyle({
      paddingVertical: 12,
      paddingHorizontal: 16,
    });
  });

  it('is a button when it opens something', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<ListItem title="PEA" value="3 181,50 €" onPress={onPress} />);

    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('KeyValueList', () => {
  it('shows labels in textSecondary 14 / 400 and values 14 / 500, read as pairs', async () => {
    await renderWithTheme(
      <KeyValueList
        items={[
          { label: 'Quantité', value: '12,5' },
          { label: 'Prix de revient unitaire', value: '14,00 €' },
        ]}
      />,
    );

    expect(screen.getByText('Quantité')).toHaveStyle({
      color: lightColors.textSecondary,
      fontSize: 14,
      fontFamily: interFamilies.regular,
    });
    expect(screen.getByText('12,5')).toHaveStyle({
      fontSize: 14,
      fontFamily: interFamilies.medium,
    });
    expect(screen.getByLabelText('Prix de revient unitaire : 14,00 €')).toHaveStyle({
      borderTopWidth: 1,
    });
  });
});

describe('Tag', () => {
  it('is 12 / 500 in textSecondary with a border, radius 6', async () => {
    await renderWithTheme(<Tag label="ETF" />);

    expect(screen.getByText('ETF')).toHaveStyle({
      fontSize: 12,
      fontFamily: interFamilies.medium,
      color: lightColors.textSecondary,
    });
    expect(screen.getByText('ETF').parent).toHaveStyle({ borderRadius: 6, borderWidth: 1 });
  });
});

describe('FreshnessIndicator', () => {
  it('shows the close date in caption', async () => {
    await renderWithTheme(<FreshnessIndicator closeDate="2026-12-23" />);

    expect(screen.getByText('Clôture du 23/12')).toHaveStyle({
      fontSize: 12,
      color: lightColors.textSecondary,
    });
  });
});

describe('ShareBar', () => {
  it('fills in accent, clamped to 100 %', async () => {
    await renderWithTheme(<ShareBar percent="135" />);

    expect(screen.getByTestId('share-bar-fill', { includeHiddenElements: true })).toHaveStyle({
      width: '100%',
      backgroundColor: lightColors.accent,
    });
  });

  it('draws the share given', async () => {
    await renderWithTheme(<ShareBar percent="35.9" />);

    expect(screen.getByTestId('share-bar-fill', { includeHiddenElements: true })).toHaveStyle({
      width: '35.9%',
    });
  });
});

describe('AddTile', () => {
  it('is a button, at least 56 high, with a dashed border', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<AddTile label="Ajouter une enveloppe" onPress={onPress} />);
    const tile = screen.getByRole('button', { name: 'Ajouter une enveloppe' });

    expect(tile).toHaveStyle({
      minHeight: 56,
      borderRadius: 12,
      borderWidth: 1.5,
      borderStyle: 'dashed',
    });
    fireEvent.press(tile);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('cannot be pressed when disabled', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<AddTile label="Ajouter une enveloppe" onPress={onPress} disabled />);

    fireEvent.press(screen.getByRole('button', { name: 'Ajouter une enveloppe' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Ajouter une enveloppe' })).toBeDisabled();
  });
});

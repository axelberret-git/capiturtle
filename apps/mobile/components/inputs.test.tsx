import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Checkbox } from './Checkbox';
import type { Frame } from './measure';
import { SegmentedControl } from './SegmentedControl';
import { Select } from './Select';
import { renderWithTheme } from './test-utils';
import { TextField } from './TextField';
import { lightColors } from '../theme';

// No layout under Jest: every field sits at the top of a phone screen.
jest.mock('./measure', () => ({
  measureInWindow: (_element: unknown, onFrame: (frame: Frame) => void) =>
    onFrame({ x: 16, y: 100, width: 358, height: 48 }),
}));

describe('TextField', () => {
  it('is named by its label and passes the typed text', async () => {
    const onChangeText = jest.fn();
    await renderWithTheme(<TextField label="Quantité" value="" onChangeText={onChangeText} />);

    fireEvent.changeText(screen.getByLabelText('Quantité'), '12,5');
    expect(onChangeText).toHaveBeenCalledWith('12,5');
    expect(screen.getByLabelText('Quantité')).toHaveStyle({
      minHeight: 48,
      borderColor: lightColors.fieldBorder,
      backgroundColor: lightColors.surface,
    });
  });

  it('sets no line height on the input, which would clip descenders on iOS', async () => {
    await renderWithTheme(<TextField label="Note" />);
    const style = StyleSheet.flatten(screen.getByLabelText('Note').props.style);

    expect(style.lineHeight).toBeUndefined();
    expect(style.fontSize).toBe(16);
  });

  it('shows the help under the field and ties it to the field', async () => {
    await renderWithTheme(<TextField label="Quantité" help="Décimales acceptées." />);

    expect(screen.getByText('Décimales acceptées.')).toHaveStyle({
      color: lightColors.textSecondary,
    });
    expect(screen.getByLabelText('Quantité')).toHaveProp(
      'accessibilityHint',
      'Décimales acceptées.',
    );
  });

  it('shows an error in warning, never in red, and ties it to the field', async () => {
    await renderWithTheme(
      <TextField label="Montant total" help="Aide" error="Saisissez un montant." />,
    );
    const input = screen.getByLabelText('Montant total');

    expect(screen.getByText('Saisissez un montant.')).toHaveStyle({ color: lightColors.warning });
    expect(screen.queryByText('Aide')).toBeNull();
    expect(input).toHaveStyle({ borderColor: lightColors.warning });
    expect(input).toHaveProp('accessibilityHint', 'Saisissez un montant.');
  });

  it('cannot be edited when disabled', async () => {
    await renderWithTheme(<TextField label="Frais" value="0,00" disabled />);

    expect(screen.getByLabelText('Frais')).toHaveProp('editable', false);
    expect(screen.getByLabelText('Frais')).toBeDisabled();
  });
});

const OPTIONS = [
  { value: 'pea', label: 'PEA' },
  { value: 'cto', label: 'CTO' },
] as const;

function ControlledSelect({ onChange }: { onChange: (value: 'pea' | 'cto') => void }) {
  const [value, setValue] = useState<'pea' | 'cto' | null>(null);
  return (
    <Select
      label="Enveloppe"
      options={OPTIONS}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('Select', () => {
  it('opens its list, announces it expanded, and returns the chosen value', async () => {
    const onChange = jest.fn();
    await renderWithTheme(<ControlledSelect onChange={onChange} />);
    const field = screen.getByRole('combobox', { name: 'Enveloppe, Choisir' });
    expect(field).toBeCollapsed();

    await act(async () => {
      fireEvent.press(field);
    });
    expect(screen.getByRole('combobox')).toBeExpanded();

    await act(async () => {
      fireEvent.press(await screen.findByRole('radio', { name: 'CTO' }));
    });
    expect(onChange).toHaveBeenCalledWith('cto');
    expect(screen.getByRole('combobox', { name: 'Enveloppe, CTO' })).toBeCollapsed();
    expect(screen.queryByRole('radio', { name: 'PEA' })).toBeNull();
  });

  it('closes on a press outside the list, without choosing', async () => {
    const onChange = jest.fn();
    await renderWithTheme(<ControlledSelect onChange={onChange} />);

    await act(async () => {
      fireEvent.press(screen.getByRole('combobox'));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Fermer la liste' }));
    });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox')).toBeCollapsed();
  });

  it('does not open when disabled', async () => {
    await renderWithTheme(
      <Select label="Enveloppe" options={OPTIONS} value="pea" onChange={jest.fn()} disabled />,
    );
    const field = screen.getByRole('combobox', { name: 'Enveloppe, PEA' });

    fireEvent.press(field);
    expect(field).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Fermer la liste' })).toBeNull();
  });
});

describe('Checkbox', () => {
  it('is announced checked or not, and toggles', async () => {
    const onChange = jest.fn();
    await renderWithTheme(
      <Checkbox label="Inclure les frais" checked={false} onChange={onChange} />,
    );
    const box = screen.getByRole('checkbox', { name: 'Inclure les frais' });

    expect(box).not.toBeChecked();
    fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('announces a checked box and unchecks it', async () => {
    const onChange = jest.fn();
    await renderWithTheme(<Checkbox label="Inclure les frais" checked onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'Inclure les frais' });

    expect(box).toBeChecked();
    expect(box).toHaveStyle({ minHeight: 44 });
    fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('cannot be toggled when disabled', async () => {
    const onChange = jest.fn();
    await renderWithTheme(
      <Checkbox label="Inclure les frais" checked={false} onChange={onChange} disabled />,
    );

    fireEvent.press(screen.getByRole('checkbox', { name: 'Inclure les frais' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: 'Inclure les frais' })).toBeDisabled();
  });
});

describe('SegmentedControl', () => {
  const segments = [
    { value: 'buy', label: 'Achat' },
    { value: 'sell', label: 'Vente' },
  ] as const;

  it('announces the selected segment and draws it on surface with an accent border', async () => {
    await renderWithTheme(
      <SegmentedControl
        accessibilityLabel="Type d'ordre"
        segments={segments}
        value="buy"
        onChange={jest.fn()}
      />,
    );

    expect(screen.getByLabelText("Type d'ordre")).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.getByRole('radio', { name: 'Achat' })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'Achat' })).toHaveStyle({
      backgroundColor: lightColors.surface,
      borderColor: lightColors.accent,
      minHeight: 44,
    });
    expect(screen.getByRole('radio', { name: 'Vente' })).not.toBeSelected();
    expect(screen.getByText('Vente')).toHaveStyle({ color: lightColors.textSecondary });
  });

  it('chooses another segment', async () => {
    const onChange = jest.fn();
    await renderWithTheme(
      <SegmentedControl
        accessibilityLabel="Type d'ordre"
        segments={segments}
        value="buy"
        onChange={onChange}
      />,
    );

    fireEvent.press(screen.getByRole('radio', { name: 'Vente' }));
    expect(onChange).toHaveBeenCalledWith('sell');
  });

  it('cannot change when disabled', async () => {
    const onChange = jest.fn();
    await renderWithTheme(
      <SegmentedControl
        accessibilityLabel="Type d'ordre"
        segments={segments}
        value="buy"
        onChange={onChange}
        disabled
      />,
    );

    fireEvent.press(screen.getByRole('radio', { name: 'Vente' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

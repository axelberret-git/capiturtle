import { Big } from 'big.js';

import {
  formatAmount,
  formatAmountChange,
  formatPercentChange,
  formatQuantity,
  INVALID,
  MINUS,
  NBSP,
  NNBSP,
  shareWidth,
} from './number';

/** Writes the expected text readably: "_" is a narrow no-break space, "~" a no-break space, "−" U+2212. */
const t = (text: string) => text.replaceAll('_', NNBSP).replaceAll('~', NBSP);

describe('formatAmount', () => {
  it.each([
    ['4964.9', '4_964,90~€'],
    ['1234567.891', '1_234_567,89~€'],
    ['0', '0,00~€'],
    ['3181.5', '3_181,50~€'],
    ['999.995', '1_000,00~€'],
    ['2.675', '2,68~€'], // 2.675 is 2.67499… as a float: exact decimals round it up
    ['-24', `${MINUS}24,00~€`],
    ['-0.001', '0,00~€'],
    ['123', '123,00~€'],
    ['1234', '1_234,00~€'],
  ])('%s → %s', (input, expected) => {
    expect(formatAmount(input)).toBe(t(expected));
  });

  it('keeps every digit of an amount beyond 16 significant digits', () => {
    // A float would print 12345678901234568 here.
    expect(formatAmount('12345678901234567.891')).toBe(t('12_345_678_901_234_567,89~€'));
  });

  it('rounds half away from zero, both ways', () => {
    expect(formatAmount('0.005')).toBe(t('0,01~€'));
    expect(formatAmount('-0.005')).toBe(t(`${MINUS}0,01~€`));
    expect(formatAmount('0.0049')).toBe(t('0,00~€'));
  });
});

describe('formatAmountChange', () => {
  it.each([
    ['387.9', '+387,90~€', 'up'],
    ['-24', `${MINUS}24,00~€`, 'down'],
    ['0', '0,00~€', 'flat'],
    ['0.5', '+0,50~€', 'up'],
    ['1234.5', '+1_234,50~€', 'up'],
  ] as const)('%s → %s (%s)', (input, text, direction) => {
    expect(formatAmountChange(input)).toEqual({ text: t(text), direction });
  });

  it('shows a near-zero change without sign: the sign is decided after rounding', () => {
    // big.js alone keeps the sign on a rounded zero.
    expect(new Big('-0.001').toFixed(2)).toBe('-0.00');
    expect(formatAmountChange('-0.001')).toEqual({ text: t('0,00~€'), direction: 'flat' });
    expect(formatAmountChange('0.004')).toEqual({ text: t('0,00~€'), direction: 'flat' });
    expect(formatAmountChange('-0.005')).toEqual({ text: t(`${MINUS}0,01~€`), direction: 'down' });
  });
});

describe('formatPercentChange', () => {
  it.each([
    ['8.4749', '+8,5~%', 'up'],
    ['-6.4', `${MINUS}6,4~%`, 'down'],
    ['11.2', '+11,2~%', 'up'],
    ['0.6286', '+0,6~%', 'up'], // changePct from the API, already in percent (ADR 0009)
    ['0.05', '+0,1~%', 'up'],
    ['-0.04', '0,0~%', 'flat'],
    ['0', '0,0~%', 'flat'],
    ['1234.56', '+1_234,6~%', 'up'],
  ] as const)('%s → %s (%s)', (input, text, direction) => {
    expect(formatPercentChange(input)).toEqual({ text: t(text), direction });
  });

  it('signs each part of an "€ and %" change on its own rounded value', () => {
    // +0,50 € (0,0 %): the colour follows the euro part, which is up.
    expect(formatAmountChange('0.5')).toEqual({ text: t('+0,50~€'), direction: 'up' });
    expect(formatPercentChange('0.0142')).toEqual({ text: t('0,0~%'), direction: 'flat' });
  });
});

describe('formatQuantity', () => {
  it.each([
    ['120', '120'],
    ['12.50', '12,5'],
    ['0.123456', '0,123456'],
    ['1500.000', '1_500'],
    ['-3.5', `${MINUS}3,5`],
    ['0.000', '0'],
  ])('%s → %s', (input, expected) => {
    expect(formatQuantity(input)).toBe(t(expected));
  });
});

describe('invalid input', () => {
  const invalid = ['', 'abc', 'NaN', 'Infinity', '1e3', '1,5', ' 12', '12 ', '1.', '.5', '--1'];

  it.each(invalid)('never shows NaN for %j', (input) => {
    expect(formatAmount(input)).toBe(INVALID);
    expect(formatAmountChange(input)).toEqual({ text: INVALID, direction: 'flat' });
    expect(formatPercentChange(input)).toEqual({ text: INVALID, direction: 'flat' });
    expect(formatQuantity(input)).toBe(INVALID);
  });

  it('refuses a number, even one slipped past the types', () => {
    const amount = 12.5 as unknown as string;
    expect(() => formatAmount(amount)).toThrow();
  });
});

describe('shareWidth', () => {
  it('gives a CSS percentage, exact to 2 decimals', () => {
    expect(shareWidth('35.9')).toBe('35.9%');
    expect(shareWidth('12.345')).toBe('12.35%');
    expect(shareWidth('0')).toBe('0%');
  });

  it('clamps between 0 and 100 %', () => {
    expect(shareWidth('-3')).toBe('0%');
    expect(shareWidth('100')).toBe('100%');
    expect(shareWidth('120.5')).toBe('100%');
  });

  it('draws an empty bar for an invalid share', () => {
    expect(shareWidth('abc')).toBe('0%');
    expect(shareWidth('')).toBe('0%');
  });
});

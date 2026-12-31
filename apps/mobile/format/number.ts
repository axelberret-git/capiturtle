// French number formatting (ADR 0010). The only module of the app that uses
// big.js: amounts arrive as exact decimal strings and never go through a
// floating-point number. No Intl.NumberFormat: under Hermes, `signDisplay` is
// missing on iOS, and the output must be identical on iOS, Android and web.
import { Big } from 'big.js';

/** U+00A0, before € and %. */
export const NBSP = '\u00A0';
/** U+202F, thousands separator. */
export const NNBSP = '\u202F';
/** U+2212, the true minus sign. */
export const MINUS = '\u2212';
/** Shown instead of an invalid value: never "NaN". */
export const INVALID = '—';

// A private constructor: strict (a `number` is refused, even by accident) and
// half away from zero, without touching the global Big settings.
const Decimal = Big();
Decimal.strict = true;
Decimal.RM = Big.roundHalfUp;

/** Plain decimal strings only, as the API sends them ("4964.9", "-24"). */
const DECIMAL_PATTERN = /^[-+]?\d+(\.\d+)?$/;

export type ChangeDirection = 'up' | 'down' | 'flat';

export interface FormattedChange {
  text: string;
  /** Read on the rounded value: "-0.001" in € is flat, not down. */
  direction: ChangeDirection;
}

type Rounded = { negative: boolean; digits: string } | null;

function parse(input: string): Big | null {
  return DECIMAL_PATTERN.test(input) ? new Decimal(input) : null;
}

/**
 * Rounds half away from zero, then decides the sign: big.js keeps it on a
 * rounded zero (`new Big("-0.001").toFixed(2)` is "-0.00").
 */
function round(input: string, decimals: number): Rounded {
  const value = parse(input);
  if (!value) return null;
  const digits = value.abs().toFixed(decimals, Big.roundHalfUp);
  return { negative: value.lt('0') && !isZeroDigits(digits), digits };
}

function isZeroDigits(digits: string): boolean {
  return /^0(\.0+)?$/.test(digits);
}

/** "1234567.89" → "1 234 567,89", with a narrow no-break space between groups. */
function frenchDigits(digits: string): string {
  const [integer = '', fraction] = digits.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

function change(input: string, decimals: number, unit: string): FormattedChange {
  const rounded = round(input, decimals);
  if (!rounded) return { text: INVALID, direction: 'flat' };
  const body = `${frenchDigits(rounded.digits)}${NBSP}${unit}`;
  if (isZeroDigits(rounded.digits)) return { text: body, direction: 'flat' };
  return rounded.negative
    ? { text: `${MINUS}${body}`, direction: 'down' }
    : { text: `+${body}`, direction: 'up' };
}

/** An amount: "4964.9" → "4 964,90 €". A negative amount gets "−", never "+". */
export function formatAmount(input: string): string {
  const rounded = round(input, 2);
  if (!rounded) return INVALID;
  return `${rounded.negative ? MINUS : ''}${frenchDigits(rounded.digits)}${NBSP}€`;
}

/** A change in euros, always signed: "+387,90 €", "−24,00 €"; "0,00 €" when it rounds to zero. */
export function formatAmountChange(input: string): FormattedChange {
  return change(input, 2, '€');
}

/**
 * A change in percent, 1 decimal: "+8,5 %". The input is already a percentage
 * ("8.4749" means 8.4749 %), as the API's `changePct` (ADR 0009), not a ratio.
 */
export function formatPercentChange(input: string): FormattedChange {
  return change(input, 1, '%');
}

/** A quantity, exact (never rounded), without trailing zeros: "12.50" → "12,5". */
export function formatQuantity(input: string): string {
  const value = parse(input);
  if (!value) return INVALID;
  // toFixed() without decimals keeps every significant digit and drops trailing zeros.
  const digits = value.abs().toFixed();
  const negative = value.lt('0') && !isZeroDigits(digits);
  return `${negative ? MINUS : ''}${frenchDigits(digits)}`;
}

/**
 * The width of a share bar, as a CSS percentage clamped to 0–100 %: "35.9" →
 * "35.9%", "-3" → "0%", "120" → "100%". An invalid share draws an empty bar.
 */
export function shareWidth(input: string): `${string}%` {
  const value = parse(input);
  if (!value || value.lt('0')) return '0%';
  if (value.gt('100')) return '100%';
  return `${value.round(2, Big.roundHalfUp).toFixed()}%`;
}

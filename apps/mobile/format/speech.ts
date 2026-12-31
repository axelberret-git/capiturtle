// What a screen reader says for a change: one sentence, built from the
// formatted texts so that it always matches what is shown (ADR 0010).
import { INVALID, MINUS, NBSP, NNBSP } from './number';
import type { FormattedChange } from './number';

const DIRECTION_WORDS = {
  up: 'en hausse de',
  down: 'en baisse de',
} as const;

/** "+387,90 €" → "387,90 euros"; "+1,50 €" → "1,50 euro" (singular below 2). */
function spokenAmount(text: string): string {
  const unsigned = stripSign(text).replace(`${NBSP}€`, '');
  const integer = (unsigned.split(',')[0] ?? '').replaceAll(NNBSP, '');
  const unit = integer === '0' || integer === '1' ? 'euro' : 'euros';
  return `${unsigned} ${unit}`;
}

/** "+8,5 %" → "8,5 %": the reader says "pour cent" on its own. */
function spokenPercent(text: string): string {
  return stripSign(text).replace(NBSP, ' ');
}

function stripSign(text: string): string {
  return text.startsWith('+') || text.startsWith(MINUS) ? text.slice(1) : text;
}

function phrase(change: FormattedChange, spoken: string): string {
  return change.direction === 'flat'
    ? `sans variation, ${spoken}`
    : `${DIRECTION_WORDS[change.direction]} ${spoken}`;
}

/**
 * "en hausse de 387,90 euros, soit 8,5 %". The direction is the amount's (it
 * drives the colour); the percentage gets its own words only when it points
 * the other way after rounding. Never reads a sign symbol.
 */
export function speakChange(amount?: FormattedChange, percent?: FormattedChange): string {
  if (amount?.text === INVALID || percent?.text === INVALID) return 'Variation indisponible';
  if (amount && percent) {
    const percentPart =
      percent.direction === 'flat' || percent.direction === amount.direction
        ? spokenPercent(percent.text)
        : phrase(percent, spokenPercent(percent.text));
    return `${phrase(amount, spokenAmount(amount.text))}, soit ${percentPart}`;
  }
  if (amount) return phrase(amount, spokenAmount(amount.text));
  if (percent) return phrase(percent, spokenPercent(percent.text));
  return 'Variation indisponible';
}

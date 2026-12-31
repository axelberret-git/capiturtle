// French date formatting (ADR 0010). Identical output on iOS, Android and web.
import { INVALID } from './number';

const CLOSE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * "2026-12-23" → "Clôture du 23/12". A close date is a day, not an instant:
 * it is never converted to a time zone.
 */
export function formatCloseDate(isoDate: string): string {
  const match = CLOSE_DATE_PATTERN.exec(isoDate);
  if (!match) return INVALID;
  const [, year = '', month = '', day = ''] = match;
  // Rejects 2026-02-30 and the like; UTC so that no local zone is involved.
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const valid =
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day);
  return valid ? `Clôture du ${day}/${month}` : INVALID;
}

/** An instant with its offset: "2026-12-07T08:12:00Z" or "...+01:00". */
const INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

// format() with numeric 2-digit fields and a 24-hour cycle: Hermes does not
// list formatToParts for DateTimeFormat, so the numbers are read from the text.
// Built on first use, so that an engine without time zone support cannot break
// the app's start: the order date then shows INVALID.
let parisFormat: Intl.DateTimeFormat | null = null;

function parisFormatter(): Intl.DateTimeFormat {
  parisFormat ??= new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return parisFormat;
}

/** An order's execution time, in Paris time: "07/12/2026 à 09:12". */
export function formatOrderDateTime(isoInstant: string): string {
  if (!INSTANT_PATTERN.test(isoInstant)) return INVALID;
  const date = new Date(isoInstant);
  if (Number.isNaN(date.getTime())) return INVALID;
  let text: string;
  try {
    text = parisFormatter().format(date);
  } catch (error: unknown) {
    console.warn('Paris time zone unavailable', error);
    return INVALID;
  }
  // fr-FR gives day, month, year, hour, minute in this order.
  const numbers = text.match(/\d+/g);
  if (numbers?.length !== 5) return INVALID;
  const [day = '', month = '', year = '', hour = '', minute = ''] = numbers;
  return `${day}/${month}/${year} à ${hour}:${minute}`;
}

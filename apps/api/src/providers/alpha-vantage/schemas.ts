import { z } from 'zod';
import { isDecimalString, type DecimalString } from '../market-data-provider.js';

/**
 * Zod schemas of the raw Alpha Vantage responses. Only the fields we use are
 * declared; unknown keys are stripped. Prices stay strings from end to end.
 */

const tradingDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a YYYY-MM-DD date');

const decimalString = z
  .string()
  .refine(isDecimalString, 'Expected an unsigned decimal string')
  .transform((value) => value as DecimalString);

const seriesEntry = z.object({ '4. close': decimalString });

const series = z.record(tradingDate, seriesEntry);

export const dailySeriesResponse = z.object({ 'Time Series (Daily)': series });

export const weeklySeriesResponse = z.object({ 'Weekly Time Series': series });

export const symbolSearchResponse = z.object({
  bestMatches: z.array(
    z.object({
      '1. symbol': z.string(),
      '2. name': z.string(),
      '3. type': z.string(),
      '4. region': z.string(),
      '8. currency': z.string(),
    }),
  ),
});

/**
 * Root-level notices. Alpha Vantage reports most errors with HTTP 200 and one
 * of these keys at the root. `Meta Data` also holds an "Information" field,
 * which is normal and never read here.
 */
export const rootNotice = z
  .object({
    'Error Message': z.string().optional(),
    Information: z.string().optional(),
    Note: z.string().optional(),
  })
  .loose();

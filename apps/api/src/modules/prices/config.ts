import { z } from 'zod';
import { isDecimalString, type DecimalString } from '../../providers/market-data-provider.js';

export interface PriceHistoryConfig {
  /**
   * Relative jump between two consecutive closes that is reported, as an exact
   * decimal: "0.30" reports a move of more than 30 %, up or down.
   */
  jumpThreshold: DecimalString;
}

const decimalThreshold = z
  .string()
  .trim()
  .refine(isDecimalString, 'must be a decimal such as 0.30')
  .refine((value) => /[1-9]/.test(value), 'must be greater than 0')
  .transform((value) => value as DecimalString);

const schema = z.object({
  // An empty variable means "not set", as in .env.example.
  MARKET_DATA_PRICE_JUMP_THRESHOLD: z.preprocess(
    (value) => (value === '' ? undefined : value),
    decimalThreshold.default('0.30' as DecimalString),
  ),
});

export function loadPriceHistoryConfig(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): PriceHistoryConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(
      `Invalid price history configuration: ${issue?.path.join('.') ?? '?'} ${issue?.message ?? ''}`.trim(),
    );
  }
  return { jumpThreshold: result.data.MARKET_DATA_PRICE_JUMP_THRESHOLD };
}

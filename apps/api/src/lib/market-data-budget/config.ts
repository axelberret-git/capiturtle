import { z } from 'zod';

/** Empty variables (`KEY=` in .env) count as unset. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const positiveInt = (fallback: number) =>
  z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().positive().default(fallback),
  );

const nonNegativeInt = (fallback: number) =>
  z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().nonnegative().default(fallback),
  );

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const envSchema = z.object({
  VALKEY_URL: z.string().min(1).default('redis://localhost:6379'),
  MARKET_DATA_DAILY_REQUESTS: positiveInt(25),
  MARKET_DATA_MINUTE_REQUESTS: positiveInt(5),
  /**
   * Gap between two provider requests. The free plan announces "1 request per
   * second" but refused a request sent more than 1 s after the previous one
   * (CAP-28 real import): 13 s also spreads 5 requests over a minute (ADR 0008).
   */
  MARKET_DATA_MIN_INTERVAL_MS: nonNegativeInt(13_000),
  /**
   * When the provider resets its daily quota. Not documented by Alpha Vantage:
   * midnight in New York (the time zone its responses report) is the latest
   * plausible time, hence the most cautious default.
   */
  MARKET_DATA_QUOTA_RESET_TIME: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM')
    .default('00:00'),
  MARKET_DATA_QUOTA_RESET_TIMEZONE: z
    .string()
    .refine(isTimeZone, 'Expected an IANA time zone, e.g. America/New_York')
    .default('America/New_York'),
  /** Bearer token of the admin endpoints. Unset: those endpoints answer 404. */
  ADMIN_API_TOKEN: optional(z.string().min(32, 'ADMIN_API_TOKEN must be at least 32 characters')),
});

export interface MarketDataBudgetConfig {
  valkeyUrl: string;
  dailyLimit: number;
  minuteCapacity: number;
  minIntervalMs: number;
  resetTime: string;
  timeZone: string;
  adminApiToken: string | undefined;
}

export function loadMarketDataBudgetConfig(
  env: Record<string, string | undefined> = process.env,
): MarketDataBudgetConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid market data budget configuration: ${details}`);
  }
  const parsed = result.data;
  return {
    valkeyUrl: parsed.VALKEY_URL,
    dailyLimit: parsed.MARKET_DATA_DAILY_REQUESTS,
    minuteCapacity: parsed.MARKET_DATA_MINUTE_REQUESTS,
    minIntervalMs: parsed.MARKET_DATA_MIN_INTERVAL_MS,
    resetTime: parsed.MARKET_DATA_QUOTA_RESET_TIME,
    timeZone: parsed.MARKET_DATA_QUOTA_RESET_TIMEZONE,
    adminApiToken: parsed.ADMIN_API_TOKEN,
  };
}

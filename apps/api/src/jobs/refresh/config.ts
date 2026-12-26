import { z } from 'zod';

export interface WorkerConfig {
  alphaVantageApiKey: string;
  /** Daily refresh time, HH:MM, Paris time. */
  refreshTime: string;
  /** Wait after a provider "minute" refusal before one more try. */
  providerRetryDelayMs: number;
}

const unsetIfEmpty = (value: unknown) => (value === '' ? undefined : value);

const schema = z.object({
  ALPHA_VANTAGE_API_KEY: z.string().trim().min(1, 'is required by the worker'),
  // 22:00: the free plan publishes Euronext closes late in the evening (ADR 0008).
  MARKET_DATA_REFRESH_TIME: z.preprocess(
    unsetIfEmpty,
    z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM')
      .default('22:00'),
  ),
  MARKET_DATA_PROVIDER_RETRY_DELAY_MS: z.preprocess(
    unsetIfEmpty,
    z.coerce.number().int().nonnegative().default(60_000),
  ),
});

export function loadWorkerConfig(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): WorkerConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    const issue = result.error.issues[0];
    // Never echo a value: the API key may be part of the input.
    throw new Error(
      `Invalid worker configuration: ${issue?.path.join('.') ?? '?'} ${issue?.message ?? ''}`.trim(),
    );
  }
  return {
    alphaVantageApiKey: result.data.ALPHA_VANTAGE_API_KEY,
    refreshTime: result.data.MARKET_DATA_REFRESH_TIME,
    providerRetryDelayMs: result.data.MARKET_DATA_PROVIDER_RETRY_DELAY_MS,
  };
}

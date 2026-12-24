import type { QuotaScope } from './budget-tracker.js';

/**
 * Typed errors of a market data provider. The worker switches on `code`:
 * only `PROVIDER_UNAVAILABLE` is worth trying again later the same day,
 * `QUOTA_EXCEEDED` with the "day" scope postpones the request to the next day.
 *
 * Messages never contain the API key nor the request URL.
 */
export type MarketDataErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'UNKNOWN_SYMBOL'
  | 'PROVIDER_RESTRICTED'
  | 'INVALID_PROVIDER_RESPONSE'
  | 'PROVIDER_UNAVAILABLE';

export abstract class MarketDataError extends Error {
  abstract readonly code: MarketDataErrorCode;
}

/** Who refused the request: our own budget, or the provider itself. */
export type QuotaSource = 'budget' | 'provider';

/** Budget refused, provider quota message, or HTTP 429. Never retried. */
export class QuotaExceededError extends MarketDataError {
  readonly code = 'QUOTA_EXCEEDED';
  override readonly name = 'QuotaExceededError';

  /** Set when our minute budget knows how long to wait. */
  readonly retryAfterMs: number | undefined;

  constructor(
    readonly scope: QuotaScope,
    readonly source: QuotaSource,
    detail?: string,
    retryAfterMs?: number,
  ) {
    super(`Market data quota exceeded (${scope}, ${source})${detail ? `: ${detail}` : ''}`);
    this.retryAfterMs = retryAfterMs;
  }
}

/** The provider does not know the symbol. Never retried. */
export class UnknownSymbolError extends MarketDataError {
  readonly code = 'UNKNOWN_SYMBOL';
  override readonly name = 'UnknownSymbolError';

  constructor(readonly symbol: string) {
    super(`Unknown market data symbol: ${symbol}`);
  }
}

/** Premium feature, invalid API key, or an unrecognised notice. Never retried. */
export class ProviderRestrictedError extends MarketDataError {
  readonly code = 'PROVIDER_RESTRICTED';
  override readonly name = 'ProviderRestrictedError';

  constructor(detail: string) {
    super(`Market data request restricted by the provider: ${detail}`);
  }
}

/** Unreadable JSON, unexpected shape, or a 4xx other than 429. Never retried. */
export class InvalidProviderResponseError extends MarketDataError {
  readonly code = 'INVALID_PROVIDER_RESPONSE';
  override readonly name = 'InvalidProviderResponseError';

  constructor(detail: string) {
    super(`Invalid market data provider response: ${detail}`);
  }
}

/** Timeout, network error or 5xx, raised once every attempt has failed. */
export class ProviderUnavailableError extends MarketDataError {
  readonly code = 'PROVIDER_UNAVAILABLE';
  override readonly name = 'ProviderUnavailableError';

  constructor(
    readonly attempts: number,
    lastFailure: string,
  ) {
    super(`Market data provider unavailable after ${attempts} attempt(s): ${lastFailure}`);
  }
}

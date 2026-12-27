/** Valkey keys of the market data budget. Every value here can be rebuilt (ADR 0001). */
export interface MarketDataKeys {
  /** Hash: token bucket of the minute limit. */
  minuteBucket: string;
  /** Counter of the requests consumed during one quota day. */
  dailyCounter(day: string): string;
  /** Hash: requests waiting to be sent, by request id. */
  pendingRequests: string;
  /** JSON: last over-budget alert, cleared once demand fits again. */
  overload: string;
  /**
   * JSON: latest effective close of an asset and its change (CAP-27, read by
   * CAP-29). Versioned: `quote:` entries of CAP-27 compared with weekly closes.
   */
  quote(assetId: string): string;
}

export const DEFAULT_KEY_PREFIX = 'capiturtle:market-data:';

export function marketDataKeys(prefix: string = DEFAULT_KEY_PREFIX): MarketDataKeys {
  return {
    minuteBucket: `${prefix}budget:minute`,
    dailyCounter: (day) => `${prefix}budget:day:${day}`,
    pendingRequests: `${prefix}requests:pending`,
    overload: `${prefix}budget:overload`,
    quote: (assetId) => `${prefix}quotes:v2:${assetId}`,
  };
}

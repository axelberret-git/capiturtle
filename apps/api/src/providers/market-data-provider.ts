/**
 * Market data provider contract.
 *
 * Only the worker may use an implementation of this interface: the API never
 * calls the provider to answer a user (ADR 0002).
 */

/**
 * Exact decimal kept as a string, e.g. "253.4400". Never convert it to a
 * number: the decimal library is chosen by the performance engine (CAP-7).
 */
export type DecimalString = string & { readonly __brand: 'DecimalString' };

const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

export function isDecimalString(value: string): value is DecimalString {
  return DECIMAL_PATTERN.test(value);
}

export interface ClosingPrice {
  /** Trading date of the exchange, YYYY-MM-DD. Never converted to a Date. */
  date: string;
  close: DecimalString;
}

export interface SymbolMatch {
  symbol: string;
  name: string;
  type: string;
  region: string;
  currency: string;
}

export interface MarketDataProvider {
  /** Closes of the last 100 trading sessions, sorted by ascending date. */
  getDailyHistory(symbol: string): Promise<ClosingPrice[]>;
  /**
   * Weekly closes since the listing, sorted by ascending date. The last entry
   * may belong to the current, unfinished week.
   */
  getWeeklyHistory(symbol: string): Promise<ClosingPrice[]>;
  /**
   * Last-resort check of a provider symbol (CAP-35). Never triggered by a
   * user request. Returns an empty list when nothing matches.
   */
  searchSymbols(query: string): Promise<SymbolMatch[]>;
}

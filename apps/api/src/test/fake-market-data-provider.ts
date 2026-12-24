import {
  isDecimalString,
  type ClosingPrice,
  type MarketDataProvider,
  type SymbolMatch,
} from '../providers/market-data-provider.js';

/** A close for tests: the decimal is checked, never converted to a number. */
export function close(date: string, value: string): ClosingPrice {
  if (!isDecimalString(value)) throw new Error(`Not a decimal string: ${value}`);
  return { date, close: value };
}

/** In-memory provider: never calls Alpha Vantage. */
export class FakeMarketDataProvider implements MarketDataProvider {
  daily: ClosingPrice[] = [];
  weekly: ClosingPrice[] = [];
  /** Thrown by the next calls instead of answering, e.g. a QuotaExceededError. */
  error: Error | undefined;
  readonly calls: string[] = [];

  async getDailyHistory(symbol: string): Promise<ClosingPrice[]> {
    this.calls.push(`daily:${symbol}`);
    if (this.error) throw this.error;
    return [...this.daily];
  }

  async getWeeklyHistory(symbol: string): Promise<ClosingPrice[]> {
    this.calls.push(`weekly:${symbol}`);
    if (this.error) throw this.error;
    return [...this.weekly];
  }

  async searchSymbols(query: string): Promise<SymbolMatch[]> {
    this.calls.push(`search:${query}`);
    return [];
  }
}

export interface LoggedWarning {
  details: Record<string, unknown>;
  message: string;
}

/** Records warnings so tests can assert on their `event`. */
export class RecordingLogger {
  readonly warnings: LoggedWarning[] = [];

  warn(details: Record<string, unknown>, message: string): void {
    this.warnings.push({ details, message });
  }

  events(): unknown[] {
    return this.warnings.map((warning) => warning.details.event);
  }
}

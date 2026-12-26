import type { BudgetTracker } from '../providers/budget-tracker.js';
import { QuotaExceededError } from '../providers/market-data-errors.js';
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
  /** Per symbol, overriding `daily` / `weekly`. */
  readonly dailyBySymbol = new Map<string, ClosingPrice[]>();
  readonly weeklyBySymbol = new Map<string, ClosingPrice[]>();
  /** Thrown by the next calls instead of answering, e.g. a QuotaExceededError. */
  error: Error | undefined;
  /** Thrown once each, in order, by the next calls (after the budget, as the adapter does). */
  readonly failures: Error[] = [];
  /** Per symbol, thrown by every call for that symbol. */
  readonly errorsBySymbol = new Map<string, Error>();
  readonly calls: string[] = [];

  /** With a budget, every call consumes one request first, as AlphaVantageProvider does. */
  constructor(private readonly budget?: BudgetTracker) {}

  async getDailyHistory(symbol: string): Promise<ClosingPrice[]> {
    await this.#before(`daily:${symbol}`, symbol);
    return [...(this.dailyBySymbol.get(symbol) ?? this.daily)];
  }

  async getWeeklyHistory(symbol: string): Promise<ClosingPrice[]> {
    await this.#before(`weekly:${symbol}`, symbol);
    return [...(this.weeklyBySymbol.get(symbol) ?? this.weekly)];
  }

  async #before(call: string, symbol: string): Promise<void> {
    if (this.budget) {
      const decision = await this.budget.tryConsume(1);
      if (!decision.allowed) {
        throw new QuotaExceededError(
          decision.scope,
          'budget',
          undefined,
          decision.scope === 'minute' ? decision.retryAfterMs : undefined,
        );
      }
    }
    this.calls.push(call);
    const failure = this.failures.shift();
    if (failure) throw failure;
    const symbolError = this.errorsBySymbol.get(symbol);
    if (symbolError) throw symbolError;
    if (this.error) throw this.error;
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

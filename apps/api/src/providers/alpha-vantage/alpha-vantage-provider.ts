import type { z } from 'zod';
import type { BudgetTracker } from '../budget-tracker.js';
import {
  InvalidProviderResponseError,
  ProviderRestrictedError,
  ProviderUnavailableError,
  QuotaExceededError,
  UnknownSymbolError,
} from '../market-data-errors.js';
import type { ClosingPrice, MarketDataProvider, SymbolMatch } from '../market-data-provider.js';
import { classifyNotice, isApiKeyError, sanitizeProviderText } from './notices.js';
import {
  dailySeriesResponse,
  rootNotice,
  symbolSearchResponse,
  weeklySeriesResponse,
} from './schemas.js';

export type FetchFn = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

export interface AlphaVantageProviderOptions {
  apiKey: string;
  budget: BudgetTracker;
  /** Defaults to the global `fetch`. */
  fetch?: FetchFn;
  /** Defaults to a `setTimeout` promise. */
  sleep?: (ms: number) => Promise<void>;
  /** Source of jitter in [0, 1). Defaults to `Math.random`. */
  random?: () => number;
  baseUrl?: string;
  /** Per-attempt timeout. Defaults to 10 s. */
  timeoutMs?: number;
  /** Extra attempts after a transient failure. Defaults to 2 (3 requests at most). */
  maxRetries?: number;
  /** First retry delay, doubled at each retry. Defaults to 1 s. */
  retryBaseDelayMs?: number;
  /** Upper bound of the random delay added to each retry. Defaults to 250 ms. */
  retryJitterMs?: number;
}

const DEFAULT_BASE_URL = 'https://www.alphavantage.co/query';

type QueryParams = Record<string, string>;

/** A failure worth another attempt: timeout, network error or 5xx. */
class TransientFailure {
  constructor(readonly description: string) {}
}

/**
 * Alpha Vantage adapter, free plan (ADR 0002): one request per asset, no
 * batching, daily series in compact size only, unadjusted prices.
 *
 * Every HTTP attempt, retries included, consumes one request from the budget.
 * The request URL carries the API key: it is never logged nor put in an error.
 */
export class AlphaVantageProvider implements MarketDataProvider {
  readonly #apiKey: string;
  readonly #budget: BudgetTracker;
  readonly #fetch: FetchFn;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #random: () => number;
  readonly #baseUrl: string;
  readonly #timeoutMs: number;
  readonly #maxRetries: number;
  readonly #retryBaseDelayMs: number;
  readonly #retryJitterMs: number;

  constructor(options: AlphaVantageProviderOptions) {
    if (options.apiKey.trim() === '') {
      throw new Error('AlphaVantageProvider requires a non-empty API key');
    }
    this.#apiKey = options.apiKey;
    this.#budget = options.budget;
    this.#fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.#random = options.random ?? Math.random;
    this.#baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    this.#timeoutMs = options.timeoutMs ?? 10_000;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#retryBaseDelayMs = options.retryBaseDelayMs ?? 1_000;
    this.#retryJitterMs = options.retryJitterMs ?? 250;
  }

  async getDailyHistory(symbol: string): Promise<ClosingPrice[]> {
    const body = await this.#request({
      function: 'TIME_SERIES_DAILY',
      symbol,
      outputsize: 'compact',
    });
    this.#throwOnNotice(body, symbol);
    const parsed = this.#parse(dailySeriesResponse, body);
    return toClosingPrices(parsed['Time Series (Daily)']);
  }

  async getWeeklyHistory(symbol: string): Promise<ClosingPrice[]> {
    const body = await this.#request({ function: 'TIME_SERIES_WEEKLY', symbol });
    this.#throwOnNotice(body, symbol);
    const parsed = this.#parse(weeklySeriesResponse, body);
    return toClosingPrices(parsed['Weekly Time Series']);
  }

  async searchSymbols(query: string): Promise<SymbolMatch[]> {
    const body = await this.#request({ function: 'SYMBOL_SEARCH', keywords: query });
    this.#throwOnNotice(body, null);
    const parsed = this.#parse(symbolSearchResponse, body);
    return parsed.bestMatches.map((match) => ({
      symbol: match['1. symbol'],
      name: match['2. name'],
      type: match['3. type'],
      region: match['4. region'],
      currency: match['8. currency'],
    }));
  }

  /** Sends the request with retries; returns the parsed JSON body. */
  async #request(params: QueryParams): Promise<unknown> {
    const url = new URL(this.#baseUrl);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    url.searchParams.set('apikey', this.#apiKey);

    const totalAttempts = this.#maxRetries + 1;
    let lastFailure = 'no attempt';

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      const decision = await this.#budget.tryConsume(1);
      if (!decision.allowed) {
        throw new QuotaExceededError(
          decision.scope,
          'budget',
          undefined,
          decision.scope === 'minute' ? decision.retryAfterMs : undefined,
        );
      }

      const outcome = await this.#attempt(url.toString());
      if (!(outcome instanceof TransientFailure)) {
        return outcome;
      }

      lastFailure = outcome.description;
      if (attempt < totalAttempts) {
        await this.#sleep(this.#retryDelay(attempt));
      }
    }

    throw new ProviderUnavailableError(totalAttempts, lastFailure);
  }

  /** One HTTP attempt. Returns the JSON body, a transient failure, or throws a final error. */
  async #attempt(url: string): Promise<unknown> {
    let response: Response;
    let text: string;
    try {
      response = await this.#fetch(url, { signal: AbortSignal.timeout(this.#timeoutMs) });
      if (response.status >= 500) {
        return new TransientFailure(`HTTP ${response.status}`);
      }
      text = await response.text();
    } catch (error) {
      // Only the error name is kept: messages and causes may quote the URL.
      return new TransientFailure(isTimeout(error) ? 'timeout' : 'network error');
    }

    if (response.status === 429) {
      throw new QuotaExceededError('minute', 'provider', 'HTTP 429');
    }
    if (!response.ok) {
      throw new InvalidProviderResponseError(`HTTP ${response.status}`);
    }

    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new InvalidProviderResponseError('body is not valid JSON');
    }
  }

  /** Delay before the retry that follows `attempt`: 1 s, then 2 s, plus jitter. */
  #retryDelay(attempt: number): number {
    const exponential = this.#retryBaseDelayMs * 2 ** (attempt - 1);
    return exponential + Math.floor(this.#random() * this.#retryJitterMs);
  }

  /**
   * Root-level "Error Message", "Information" or "Note" are errors, even with
   * HTTP 200. `symbol` is null for SYMBOL_SEARCH, which has no symbol to blame.
   */
  #throwOnNotice(body: unknown, symbol: string | null): void {
    const notice = rootNotice.safeParse(body);
    if (!notice.success) return;

    const errorMessage = notice.data['Error Message'];
    if (errorMessage !== undefined) {
      const detail = sanitizeProviderText(errorMessage, this.#apiKey);
      if (isApiKeyError(errorMessage)) throw new ProviderRestrictedError(detail);
      if (symbol === null) throw new InvalidProviderResponseError(detail);
      throw new UnknownSymbolError(symbol);
    }

    const information = notice.data.Information ?? notice.data.Note;
    if (information === undefined) return;

    const detail = sanitizeProviderText(information, this.#apiKey);
    const classification = classifyNotice(information);
    if (classification.kind === 'quota') {
      throw new QuotaExceededError(classification.scope, 'provider', detail);
    }
    throw new ProviderRestrictedError(detail);
  }

  #parse<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
    const result = schema.safeParse(body);
    if (!result.success) {
      const issue = result.error.issues[0];
      const where = issue ? issue.path.join('.') || '(root)' : '(root)';
      throw new InvalidProviderResponseError(
        `unexpected shape at ${where}: ${issue?.message ?? 'unknown'}`,
      );
    }
    return result.data;
  }
}

function toClosingPrices(
  series: Record<string, { '4. close': ClosingPrice['close'] }>,
): ClosingPrice[] {
  return Object.entries(series)
    .map(([date, entry]) => ({ date, close: entry['4. close'] }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

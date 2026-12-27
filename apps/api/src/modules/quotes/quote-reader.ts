import type { Quote } from '@capiturtle/shared';
import type { Database } from '../../db/client.js';
import { isCoveredByDailyJob } from '../../jobs/refresh/refresh-targets.js';
import type { PendingRequestStore } from '../../lib/market-data-budget/pending-request-store.js';
import { readLatestQuotes, type LatestQuote } from './latest-quotes.js';
import { toCachedQuote, type CachedQuote, type QuoteCache } from './quote-cache.js';

const OUTAGE_LOG_INTERVAL_MS = 60_000;

/** Pino-compatible. */
export interface QuoteReaderLogger {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
}

export interface QuoteReaderOptions {
  db: Database;
  cache: Pick<QuoteCache, 'readMany' | 'fillMissing'>;
  store: Pick<PendingRequestStore, 'addIfAbsent'>;
  logger: QuoteReaderLogger;
  now?: () => Date;
}

/**
 * Latest closes for the API (ADR 0009). Reads Valkey, falls back on the
 * database, never calls the market data provider: it has none. A missing
 * asset is only queued for the worker's next pass.
 */
export class QuoteReader {
  readonly #options: QuoteReaderOptions;
  readonly #now: () => Date;
  #lastOutageLogAt: number | null = null;
  #suppressedOutageLogs = 0;

  constructor(options: QuoteReaderOptions) {
    this.#options = options;
    this.#now = options.now ?? (() => new Date());
  }

  /** In the order of `assetIds`; unknown ids are absent. */
  async read(assetIds: readonly string[]): Promise<Quote[]> {
    const { db } = this.#options;
    const found = new Map<string, Quote>();

    let cacheAvailable = true;
    let cached: (CachedQuote | null)[] = [];
    try {
      cached = await this.#options.cache.readMany(assetIds);
    } catch (error) {
      cacheAvailable = false;
      this.#cacheUnavailable('read', error);
    }
    const missing: string[] = [];
    assetIds.forEach((assetId, index) => {
      const quote = cached[index];
      if (quote) found.set(assetId, fromCached(quote));
      else missing.push(assetId);
    });

    if (missing.length > 0) {
      const latest = await readLatestQuotes(db, missing);
      for (const quote of latest.values()) found.set(quote.assetId, fromLatest(quote));
      if (cacheAvailable) await this.#refill([...latest.values()]);
    }

    return assetIds.flatMap((assetId) => found.get(assetId) ?? []);
  }

  /**
   * After a database fallback: writes the missing Valkey entries (never over
   * the worker's), and queues the history of an asset without any close.
   */
  async #refill(latest: LatestQuote[]): Promise<void> {
    const now = this.#now();
    const entries = latest.flatMap((quote) => toCachedQuote(quote, now) ?? []);
    const toQueue = latest.filter(
      // Its daily close is the daily job's business; a symbol to verify has nothing to ask.
      (quote) => quote.close === null && quote.symbol !== null && isCoveredByDailyJob(quote),
    );
    try {
      await this.#options.cache.fillMissing(entries);
      for (const quote of toQueue) {
        if (quote.symbol === null) continue;
        const added = await this.#options.store.addIfAbsent({
          kind: 'weekly-history',
          symbol: quote.symbol,
          priority: 'new-asset-history',
          firstQueuedAt: now.toISOString(),
        });
        if (added) {
          this.#options.logger.info(
            {
              event: 'market_data.quotes.history_queued',
              assetId: quote.assetId,
              symbol: quote.symbol,
            },
            'Asset without any close: history queued for the next pass',
          );
        }
      }
    } catch (error) {
      // The quotes are served anyway; the daily job covers these assets.
      this.#cacheUnavailable('write', error);
    }
  }

  /** At most one log a minute: an outage must not flood the logs, one line per request. */
  #cacheUnavailable(operation: 'read' | 'write', error: unknown): void {
    const now = this.#now().getTime();
    if (this.#lastOutageLogAt !== null && now - this.#lastOutageLogAt < OUTAGE_LOG_INTERVAL_MS) {
      this.#suppressedOutageLogs += 1;
      return;
    }
    this.#options.logger.warn(
      {
        event: 'market_data.quotes.cache_unavailable',
        operation,
        message: error instanceof Error ? error.message : String(error),
        suppressedSinceLastLog: this.#suppressedOutageLogs,
      },
      'Valkey unavailable: quotes served from the database',
    );
    this.#lastOutageLogAt = now;
    this.#suppressedOutageLogs = 0;
  }
}

function fromCached(quote: CachedQuote): Quote {
  return {
    assetId: quote.assetId,
    price: quote.close,
    change: quote.change,
    changePct: quote.changePct,
    asOf: quote.asOf,
  };
}

function fromLatest(quote: LatestQuote): Quote {
  return {
    assetId: quote.assetId,
    price: quote.close,
    change: quote.change,
    changePct: quote.changePct,
    asOf: quote.asOf,
  };
}

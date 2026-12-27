import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { Database } from '../../db/client.js';
import type { MarketDataKeys } from '../../lib/market-data-budget/keys.js';
import { readLatestQuotes, type LatestQuote } from './latest-quotes.js';

const decimal = z.string().regex(/^-?\d+(\.\d+)?$/);
const isoDate = z.iso.date();

/**
 * The latest effective close of an asset, as the worker writes it in Valkey
 * and CAP-29 serves it. Decimals are exact strings, never floats. Always read
 * from the database (corrections applied), never from a provider response.
 */
export const cachedQuoteSchema = z.object({
  assetId: z.uuid(),
  /** Null only for an asset whose provider symbol is to verify. */
  symbol: z.string().nullable(),
  currency: z.string(),
  close: decimal,
  /** Date of the close, as the provider dated it: never the day of the job. */
  asOf: isoDate,
  /** Daily close of the previous session: never a weekly close (CAP-29). */
  previousClose: decimal.nullable(),
  previousDate: isoDate.nullable(),
  /** close − previousClose, exact. */
  change: decimal.nullable(),
  /**
   * change ÷ previousClose × 100, rounded to 4 decimals (ADR 0008): for
   * display only (1 decimal), never reused in a calculation.
   */
  changePct: decimal.nullable(),
  refreshedAt: z.iso.datetime(),
});
export type CachedQuote = z.infer<typeof cachedQuoteSchema>;

export interface QuoteCacheOptions {
  db: Database;
  redis: Redis;
  keys: MarketDataKeys;
  now?: () => Date;
}

/** Latest effective close of each asset in Valkey, shared by every user (ADR 0002). */
export class QuoteCache {
  readonly #db: Database;
  readonly #redis: Redis;
  readonly #keys: MarketDataKeys;
  readonly #now: () => Date;

  constructor(options: QuoteCacheOptions) {
    this.#db = options.db;
    this.#redis = options.redis;
    this.#keys = options.keys;
    this.#now = options.now ?? (() => new Date());
  }

  /**
   * Rewrites the entry of one asset from its latest effective closes (the
   * worker, after an import or a correction: always the newest value).
   * Removes it when the asset has no close. Returns what was written.
   */
  async refresh(assetId: string): Promise<CachedQuote | null> {
    const latest = (await readLatestQuotes(this.#db, [assetId])).get(assetId);
    const key = this.#keys.quote(assetId);
    const quote = latest ? toCachedQuote(latest, this.#now()) : null;
    if (!quote) {
      await this.#redis.del(key);
      return null;
    }
    await this.#redis.set(key, JSON.stringify(quote));
    return quote;
  }

  /**
   * Writes the entries that are still missing (the API, after a fallback on
   * the database). SET NX per key, in one pipeline: never overwrites a value
   * the worker wrote meanwhile, and one key never depends on another. No
   * expiry, as the worker's entries. Returns the asset ids written.
   */
  async fillMissing(quotes: readonly CachedQuote[]): Promise<string[]> {
    if (quotes.length === 0) return [];
    const pipeline = this.#redis.pipeline();
    for (const quote of quotes) {
      pipeline.set(this.#keys.quote(quote.assetId), JSON.stringify(quote), 'NX');
    }
    const results = (await pipeline.exec()) ?? [];
    return quotes
      .filter((_, index) => {
        const [error, reply] = results[index] ?? [null, null];
        return error === null && reply === 'OK';
      })
      .map((quote) => quote.assetId);
  }

  /** Entries of several assets in one round trip: null when missing or unreadable. */
  async readMany(assetIds: readonly string[]): Promise<(CachedQuote | null)[]> {
    if (assetIds.length === 0) return [];
    const raws = await this.#redis.mget(assetIds.map((id) => this.#keys.quote(id)));
    return raws.map(parseCachedQuote);
  }

  /** The entry of one asset, or null when missing or unreadable. */
  async read(assetId: string): Promise<CachedQuote | null> {
    return parseCachedQuote(await this.#redis.get(this.#keys.quote(assetId)));
  }
}

/** The Valkey entry of a latest quote, or null for an asset without any close. */
export function toCachedQuote(latest: LatestQuote, now: Date): CachedQuote | null {
  if (latest.close === null || latest.asOf === null) return null;
  return cachedQuoteSchema.parse({
    assetId: latest.assetId,
    symbol: latest.symbol,
    currency: latest.currency,
    close: latest.close,
    asOf: latest.asOf,
    previousClose: latest.previousClose,
    previousDate: latest.previousDate,
    change: latest.change,
    changePct: latest.changePct,
    refreshedAt: now.toISOString(),
  });
}

function parseCachedQuote(raw: string | null): CachedQuote | null {
  if (raw === null) return null;
  try {
    const parsed = cachedQuoteSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

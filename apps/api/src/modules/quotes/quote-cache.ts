import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { Database } from '../../db/client.js';
import type { MarketDataKeys } from '../../lib/market-data-budget/keys.js';

const decimal = z.string().regex(/^-?\d+(\.\d+)?$/);
const isoDate = z.iso.date();

/**
 * The latest effective close of an asset, as the worker writes it in Valkey
 * and CAP-29 serves it. Decimals are exact strings, never floats. Always read
 * from the database (corrections applied), never from a provider response.
 */
export const cachedQuoteSchema = z.object({
  assetId: z.uuid(),
  symbol: z.string(),
  currency: z.string(),
  close: decimal,
  /** Date of the close, as the provider dated it: never the day of the job. */
  asOf: isoDate,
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

interface QuoteRow extends Record<string, unknown> {
  symbol: string;
  currency: string;
  close: string;
  as_of: string;
  previous_close: string | null;
  previous_date: string | null;
  change: string | null;
  change_pct: string | null;
}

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
   * Rewrites the entry of one asset from its two latest effective closes.
   * Removes it when the asset has no close. Returns what was written.
   */
  async refresh(assetId: string): Promise<CachedQuote | null> {
    const result = await this.#db.execute<QuoteRow>(sql`
      with effective as (
        select p.date, coalesce(c.close, p.close) as close
        from asset_prices p
        left join asset_price_corrections c on c.asset_id = p.asset_id and c.date = p.date
        where p.asset_id = ${assetId}
        order by p.date desc
        limit 2
      ),
      latest as (
        select date, close,
               lead(date) over (order by date desc) as previous_date,
               lead(close) over (order by date desc) as previous_close
        from effective
      )
      select a.provider_symbol as symbol, a.currency,
             l.close::text as close, l.date::text as as_of,
             l.previous_close::text as previous_close, l.previous_date::text as previous_date,
             (l.close - l.previous_close)::text as change,
             round((l.close - l.previous_close) * 100 / l.previous_close, 4)::text as change_pct
      from latest l
      join assets a on a.id = ${assetId}
      order by l.date desc
      limit 1
    `);
    const row = result.rows[0];
    const key = this.#keys.quote(assetId);
    if (!row) {
      await this.#redis.del(key);
      return null;
    }
    const quote = cachedQuoteSchema.parse({
      assetId,
      symbol: row.symbol,
      currency: row.currency,
      close: row.close,
      asOf: row.as_of,
      previousClose: row.previous_close,
      previousDate: row.previous_date,
      change: row.change,
      changePct: row.change_pct,
      refreshedAt: this.#now().toISOString(),
    });
    await this.#redis.set(key, JSON.stringify(quote));
    return quote;
  }

  /** The entry of one asset, or null when missing or unreadable. */
  async read(assetId: string): Promise<CachedQuote | null> {
    const raw = await this.#redis.get(this.#keys.quote(assetId));
    if (raw === null) return null;
    try {
      const parsed = cachedQuoteSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}

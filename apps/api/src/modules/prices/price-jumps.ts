import { sql } from 'drizzle-orm';
import type { DecimalString } from '../../providers/market-data-provider.js';
import type { Executor, PriceLogger } from './types.js';

/** Two consecutive effective closes too far apart: maybe a share split. */
export interface PriceJump {
  date: string;
  close: string;
  previousDate: string;
  previousClose: string;
}

export interface DetectPriceJumpsOptions {
  threshold: DecimalString;
  /** Only the pairs whose later close is on or after this date. Omit: the whole history. */
  from?: string | null;
}

/**
 * Finds the jumps `abs(close - previous) > threshold * previous` between
 * consecutive effective closes, weekly and daily alike. Exact `numeric`
 * arithmetic in PostgreSQL, no division, no float. Reports only: a jump is
 * never corrected automatically.
 */
export async function detectPriceJumps(
  db: Executor,
  assetId: string,
  options: DetectPriceJumpsOptions,
): Promise<PriceJump[]> {
  const result = await db.execute<{
    date: string;
    close: string;
    previous_date: string;
    previous_close: string;
  }>(sql`
    with effective as (
      select p.date, coalesce(c.close, p.close) as close
      from asset_prices p
      left join asset_price_corrections c on c.asset_id = p.asset_id and c.date = p.date
      where p.asset_id = ${assetId}
    ),
    pairs as (
      select date, close,
             lag(date) over (order by date) as previous_date,
             lag(close) over (order by date) as previous_close
      from effective
    )
    select date::text as date, close::text as close,
           previous_date::text as previous_date, previous_close::text as previous_close
    from pairs
    where previous_close is not null
      and abs(close - previous_close) > ${options.threshold}::numeric * previous_close
      and (${options.from ?? null}::date is null or date >= ${options.from ?? null}::date)
    order by date
  `);
  return result.rows.map((row) => ({
    date: row.date,
    close: row.close,
    previousDate: row.previous_date,
    previousClose: row.previous_close,
  }));
}

export function logPriceJumps(
  logger: PriceLogger,
  assetId: string,
  threshold: DecimalString,
  jumps: readonly PriceJump[],
): void {
  for (const jump of jumps) {
    logger.warn(
      { event: 'market_data.price.anomaly', assetId, threshold, ...jump },
      'Abnormal jump between two consecutive closes (share split or wrong price?)',
    );
  }
}

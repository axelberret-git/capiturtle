import { sql } from 'drizzle-orm';
import type { PriceGranularity } from '../../db/schema.js';
import type { Executor } from './types.js';

export interface EffectiveClose {
  date: string;
  /** The correction when there is one, the raw close otherwise. */
  close: string;
  rawClose: string;
  granularity: PriceGranularity;
  corrected: boolean;
}

/**
 * The closes valuations read (CAP-29, CAP-44), sorted by ascending date.
 * A correction whose raw close no longer exists is ignored.
 */
export async function readEffectiveHistory(
  db: Executor,
  assetId: string,
): Promise<EffectiveClose[]> {
  const result = await db.execute<{
    date: string;
    close: string;
    raw_close: string;
    granularity: PriceGranularity;
    corrected: boolean;
  }>(sql`
    select p.date::text as date,
           coalesce(c.close, p.close)::text as close,
           p.close::text as raw_close,
           p.granularity,
           c.close is not null as corrected
    from asset_prices p
    left join asset_price_corrections c on c.asset_id = p.asset_id and c.date = p.date
    where p.asset_id = ${assetId}
    order by p.date
  `);
  return result.rows.map((row) => ({
    date: row.date,
    close: row.close,
    rawClose: row.raw_close,
    granularity: row.granularity,
    corrected: row.corrected,
  }));
}

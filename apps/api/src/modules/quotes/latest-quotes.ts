import { sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';

/**
 * The latest effective close of an asset and its change: THE computation,
 * shared by the worker (Valkey entry) and the API (fallback on the database).
 * Exact decimals, computed by PostgreSQL, read as strings.
 */
export interface LatestQuote {
  assetId: string;
  symbol: string | null;
  currency: string;
  providerSymbolStatus: string;
  /** Latest effective close (correction applied), daily or weekly; null without any close. */
  close: string | null;
  asOf: string | null;
  /** Daily close of the session before `asOf`; null unless the latest close is daily too. */
  previousClose: string | null;
  previousDate: string | null;
  /** close − previousClose, exact. */
  change: string | null;
  /** change ÷ previousClose × 100: a percentage ("0.8147" is 0.8147 %), 4 decimals (ADR 0008). */
  changePct: string | null;
}

type LatestQuoteRow = {
  asset_id: string;
  symbol: string | null;
  currency: string;
  status: string;
  close: string | null;
  as_of: string | null;
  previous_close: string | null;
  previous_date: string | null;
  change: string | null;
  change_pct: string | null;
};

/**
 * One query for any number of assets. Reads two rows per asset at most, from
 * the end of its history (primary key on asset and date): the latest close,
 * then the daily close before it. The change is never computed against a
 * weekly close: without two daily closes, it is null.
 * Unknown ids are simply absent from the result.
 */
export async function readLatestQuotes(
  db: Database,
  assetIds: readonly string[],
): Promise<Map<string, LatestQuote>> {
  const quotes = new Map<string, LatestQuote>();
  if (assetIds.length === 0) return quotes;

  const ids = sql.join(
    assetIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const result = await db.execute<LatestQuoteRow>(sql`
    select a.id::text as asset_id, a.provider_symbol as symbol, a.currency,
           a.provider_symbol_status as status,
           l.close::text as close, l.date::text as as_of,
           d.close::text as previous_close, d.date::text as previous_date,
           (l.close - d.close)::text as change,
           round((l.close - d.close) * 100 / d.close, 4)::text as change_pct
    from assets a
    left join lateral (
      select p.date, p.granularity, coalesce(c.close, p.close) as close
      from asset_prices p
      left join asset_price_corrections c on c.asset_id = p.asset_id and c.date = p.date
      where p.asset_id = a.id
      order by p.date desc
      limit 1
    ) l on true
    left join lateral (
      select p.date, coalesce(c.close, p.close) as close
      from asset_prices p
      left join asset_price_corrections c on c.asset_id = p.asset_id and c.date = p.date
      where p.asset_id = a.id
        and p.granularity = 'daily'
        and l.granularity = 'daily'
        and p.date < l.date
      order by p.date desc
      limit 1
    ) d on true
    where a.id in (${ids})
  `);

  for (const row of result.rows) {
    quotes.set(row.asset_id, {
      assetId: row.asset_id,
      symbol: row.symbol,
      currency: row.currency,
      providerSymbolStatus: row.status,
      close: row.close,
      asOf: row.as_of,
      previousClose: row.previous_close,
      previousDate: row.previous_date,
      change: row.change,
      changePct: row.change_pct,
    });
  }
  return quotes;
}

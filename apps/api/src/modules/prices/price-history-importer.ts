import { sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import type { PriceGranularity } from '../../db/schema.js';
import type {
  ClosingPrice,
  DecimalString,
  MarketDataProvider,
} from '../../providers/market-data-provider.js';
import { lockAssetHistory } from './asset-lock.js';
import { AssetNotFoundError, UnresolvedProviderSymbolError } from './errors.js';
import { detectPriceJumps, logPriceJumps, type PriceJump } from './price-jumps.js';
import {
  earliestDate,
  type Executor,
  type HistoryChangeListener,
  type PriceLogger,
} from './types.js';

export interface ImportResult {
  /** Closes sent by the provider. */
  received: number;
  inserted: number;
  /** Existing rows whose raw close changed. */
  updated: number;
  /** Weekly rows turned into daily rows (their close may also have changed). */
  convertedToDaily: number;
  /** Received closes that changed nothing, or were ignored (weekly in a week covered by daily). */
  unchanged: number;
  /** Weekly rows removed: a later close of the same ISO week exists. */
  removedWeekly: number;
  /** Null when no close changed: no recalculation needed. */
  earliestChangedDate: string | null;
  /** Abnormal jumps around the changed closes, already logged. */
  jumps: PriceJump[];
}

/**
 * The received sessions do not reach the last daily close already stored:
 * more than 100 sessions were missed. Replaying `importWeeklyHistory` fills
 * the weeks in between (CAP-27 decides when).
 */
export interface DailyGap {
  lastKnownDailyDate: string;
  firstReceivedDate: string;
}

export interface DailyImportResult extends ImportResult {
  gap: DailyGap | null;
}

export interface PriceHistoryImporterOptions {
  db: Database;
  /** Must consult the request budget: only the worker builds this importer. */
  provider: MarketDataProvider;
  logger: PriceLogger;
  jumpThreshold: DecimalString;
  /** Called after the commit, when at least one effective close may have changed. */
  onHistoryChanged?: HistoryChangeListener;
}

// A type alias, not an interface: db.execute rows must be Record-compatible.
type UpsertedRow = {
  date: string;
  inserted: boolean;
  close_changed: boolean;
  previous_granularity: PriceGranularity | null;
};

/**
 * Loads an asset's closes into `asset_prices` (ADR 0007). The provider is
 * called before any write: a refused request (quota, unknown symbol…) leaves
 * the history untouched and its error reaches the caller as it is. Each import
 * is one transaction, and replaying it changes nothing.
 */
export class PriceHistoryImporter {
  readonly #db: Database;
  readonly #provider: MarketDataProvider;
  readonly #logger: PriceLogger;
  readonly #jumpThreshold: DecimalString;
  readonly #onHistoryChanged: HistoryChangeListener | undefined;

  constructor(options: PriceHistoryImporterOptions) {
    this.#db = options.db;
    this.#provider = options.provider;
    this.#logger = options.logger;
    this.#jumpThreshold = options.jumpThreshold;
    this.#onHistoryChanged = options.onHistoryChanged;
  }

  /**
   * One TIME_SERIES_WEEKLY request: every week since the listing. Never
   * overwrites a daily close, ignores the weeks already covered by daily
   * closes on or after the weekly date. Safe to replay, e.g. after a gap.
   */
  async importWeeklyHistory(assetId: string): Promise<ImportResult> {
    const symbol = await this.#resolveSymbol(assetId);
    const closes = await this.#provider.getWeeklyHistory(symbol);

    const result = await this.#db.transaction(async (tx) => {
      await lockAssetHistory(tx, assetId);
      const upserted = await upsertWeekly(tx, assetId, closes);
      return this.#finish(tx, assetId, closes, upserted);
    });
    await this.#afterCommit(assetId, result);
    return result;
  }

  /**
   * One TIME_SERIES_DAILY (compact) request: the last 100 sessions. Inserts
   * missing sessions, updates changed raw closes, turns a weekly row of the
   * same date into a daily one. Reports a gap when the sessions received do
   * not reach the last daily close known.
   */
  async importDailyHistory(assetId: string): Promise<DailyImportResult> {
    const symbol = await this.#resolveSymbol(assetId);
    const closes = await this.#provider.getDailyHistory(symbol);

    const result = await this.#db.transaction(async (tx) => {
      await lockAssetHistory(tx, assetId);
      const gap = await findGap(tx, assetId, closes);
      const upserted = await upsertDaily(tx, assetId, closes);
      return { ...(await this.#finish(tx, assetId, closes, upserted)), gap };
    });
    await this.#afterCommit(assetId, result);
    if (result.gap) {
      this.#logger.warn(
        { event: 'market_data.history.daily_gap', assetId, ...result.gap },
        'Daily closes do not reach the last known daily close: replay the weekly history',
      );
    }
    return result;
  }

  async #resolveSymbol(assetId: string): Promise<string> {
    const result = await this.#db.execute<{
      provider_symbol: string | null;
      provider_symbol_status: string;
    }>(sql`select provider_symbol, provider_symbol_status from assets where id = ${assetId}`);
    const asset = result.rows[0];
    if (!asset) throw new AssetNotFoundError(assetId);
    if (asset.provider_symbol_status !== 'resolved' || asset.provider_symbol === null) {
      throw new UnresolvedProviderSymbolError(assetId);
    }
    return asset.provider_symbol;
  }

  async #finish(
    tx: Executor,
    assetId: string,
    closes: readonly ClosingPrice[],
    upserted: readonly UpsertedRow[],
  ): Promise<ImportResult> {
    const removed = await removeSupersededWeekly(tx, assetId);
    for (const row of removed.filter((row) => row.corrected)) {
      this.#logger.warn(
        { event: 'market_data.price.correction_orphaned', assetId, date: row.date },
        'A corrected weekly close was superseded: its correction is now ignored',
      );
    }

    // A change of granularity alone is not a change of price.
    const changedDates = [
      ...upserted.filter((row) => row.inserted || row.close_changed).map((row) => row.date),
      ...removed.map((row) => row.date),
    ];
    const earliestChangedDate = earliestDate(changedDates);
    const jumps =
      earliestChangedDate === null
        ? []
        : await detectPriceJumps(tx, assetId, {
            threshold: this.#jumpThreshold,
            from: earliestChangedDate,
          });

    return {
      received: closes.length,
      inserted: upserted.filter((row) => row.inserted).length,
      updated: upserted.filter((row) => row.close_changed).length,
      convertedToDaily: upserted.filter((row) => row.previous_granularity === 'weekly').length,
      unchanged: closes.length - upserted.length,
      removedWeekly: removed.length,
      earliestChangedDate,
      jumps,
    };
  }

  async #afterCommit(assetId: string, result: ImportResult): Promise<void> {
    logPriceJumps(this.#logger, assetId, this.#jumpThreshold, result.jumps);
    if (result.earliestChangedDate !== null && this.#onHistoryChanged) {
      // Lost if the process stops right here: see the limits of ADR 0007.
      await this.#onHistoryChanged({ assetId, earliestChangedDate: result.earliestChangedDate });
    }
  }
}

/** The closes as a JSON array of { date, close }: decimals stay strings. */
function receivedRows(closes: readonly ClosingPrice[]) {
  const json = JSON.stringify(closes.map(({ date, close }) => ({ date, close })));
  return sql`select * from jsonb_to_recordset(${json}::jsonb) as r(date date, close numeric)`;
}

// Same ISO week (Monday to Sunday): PostgreSQL's date_trunc('week') starts on Monday.
const sameIsoWeek = (a: SQL, b: SQL) =>
  sql`date_trunc('week', ${a}::timestamp) = date_trunc('week', ${b}::timestamp)`;

async function upsertDaily(
  tx: Executor,
  assetId: string,
  closes: readonly ClosingPrice[],
): Promise<UpsertedRow[]> {
  if (closes.length === 0) return [];
  // RETURNING old/new (PostgreSQL 18+) tells an insert, a new raw close and
  // a change of granularity apart, in the same atomic statement.
  const result = await tx.execute<UpsertedRow>(sql`
    with received as (${receivedRows(closes)})
    insert into asset_prices (asset_id, date, close, granularity)
    select ${assetId}::uuid, date, close, 'daily'::price_granularity from received
    on conflict (asset_id, date) do update
      set close = case when asset_prices.close = excluded.close
                       then asset_prices.close else excluded.close end,
          granularity = 'daily',
          fetched_at = now()
      where asset_prices.close <> excluded.close or asset_prices.granularity <> 'daily'
    returning new.date::text as date,
              old.date is null as inserted,
              coalesce(old.close <> new.close, false) as close_changed,
              old.granularity as previous_granularity
  `);
  return result.rows;
}

async function upsertWeekly(
  tx: Executor,
  assetId: string,
  closes: readonly ClosingPrice[],
): Promise<UpsertedRow[]> {
  if (closes.length === 0) return [];
  // A weekly close is ignored when its ISO week already has a daily close on
  // or after its date, or a later weekly close. It never overwrites a daily.
  const result = await tx.execute<UpsertedRow>(sql`
    with received as (${receivedRows(closes)}),
    eligible as (
      select r.date, r.close from received r
      where not exists (
        select 1 from asset_prices p
        where p.asset_id = ${assetId}
          and p.date >= r.date
          and ${sameIsoWeek(sql.raw('p.date'), sql.raw('r.date'))}
          and (p.granularity = 'daily' or p.date > r.date)
      )
    )
    insert into asset_prices (asset_id, date, close, granularity)
    select ${assetId}::uuid, date, close, 'weekly'::price_granularity from eligible
    on conflict (asset_id, date) do update
      set close = excluded.close, fetched_at = now()
      where asset_prices.granularity = 'weekly' and asset_prices.close <> excluded.close
    returning new.date::text as date,
              old.date is null as inserted,
              coalesce(old.close <> new.close, false) as close_changed,
              old.granularity as previous_granularity
  `);
  return result.rows;
}

/**
 * A weekly row survives only as the latest row of its ISO week: removed when
 * a later close of the same week exists, daily or weekly.
 */
async function removeSupersededWeekly(
  tx: Executor,
  assetId: string,
): Promise<{ date: string; corrected: boolean }[]> {
  const result = await tx.execute<{ date: string; corrected: boolean }>(sql`
    delete from asset_prices w
    where w.asset_id = ${assetId}
      and w.granularity = 'weekly'
      and exists (
        select 1 from asset_prices o
        where o.asset_id = w.asset_id
          and o.date > w.date
          and ${sameIsoWeek(sql.raw('o.date'), sql.raw('w.date'))}
      )
    returning w.date::text as date,
              exists (
                select 1 from asset_price_corrections c
                where c.asset_id = w.asset_id and c.date = w.date
              ) as corrected
  `);
  return result.rows;
}

async function findGap(
  tx: Executor,
  assetId: string,
  closes: readonly ClosingPrice[],
): Promise<DailyGap | null> {
  const firstReceivedDate = earliestDate(closes.map((close) => close.date));
  if (firstReceivedDate === null) return null;
  const result = await tx.execute<{ last: string | null }>(sql`
    select max(date)::text as last from asset_prices
    where asset_id = ${assetId} and granularity = 'daily'
  `);
  const lastKnownDailyDate = result.rows[0]?.last ?? null;
  if (lastKnownDailyDate === null || lastKnownDailyDate >= firstReceivedDate) return null;
  return { lastKnownDailyDate, firstReceivedDate };
}

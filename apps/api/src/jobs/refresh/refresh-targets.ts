import { sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import type { MarketDataRequest } from '../../lib/market-data-budget/request-plan.js';
import type { SessionDay } from '../../modules/market-calendar/calendar.js';

/** An asset the worker may refresh, with what the database already holds. */
export interface RefreshTarget {
  assetId: string;
  symbol: string;
  mic: string;
  /** Latest daily close stored, or null. */
  lastDailyDate: string | null;
  /** At least one close stored, daily or weekly. */
  hasPrices: boolean;
}

export interface RefreshSelection {
  targets: RefreshTarget[];
  /** Ignored: their provider symbol is to verify (CAP-35), no request is spent on them. */
  toVerify: { assetId: string; isin: string; mic: string }[];
}

type SelectionRow = {
  id: string;
  isin: string;
  mic: string;
  provider_symbol: string | null;
  provider_symbol_status: string;
  last_daily: string | null;
  has_prices: boolean;
};

/**
 * Which assets the daily job refreshes. THE function to replace once CAP-37
 * (watchlist) and CAP-38 (orders) are delivered: only the assets held or
 * followed by at least one user, held ones in priority 1, watchlist-only ones
 * in priority 3.
 *
 * Provisional rule: every asset of the referential (about 20 at most), all
 * treated as held.
 */
export async function selectRefreshTargets(db: Database): Promise<RefreshSelection> {
  const result = await db.execute<SelectionRow>(sql`
    select a.id, a.isin, a.mic, a.provider_symbol, a.provider_symbol_status,
           (select max(p.date)::text from asset_prices p
             where p.asset_id = a.id and p.granularity = 'daily') as last_daily,
           exists (select 1 from asset_prices p where p.asset_id = a.id) as has_prices
    from assets a
    order by a.created_at, a.id
  `);
  const selection: RefreshSelection = { targets: [], toVerify: [] };
  for (const row of result.rows) {
    if (
      row.provider_symbol === null ||
      !isCoveredByDailyJob({
        providerSymbolStatus: row.provider_symbol_status,
        symbol: row.provider_symbol,
      })
    ) {
      selection.toVerify.push({ assetId: row.id, isin: row.isin, mic: row.mic });
      continue;
    }
    selection.targets.push({
      assetId: row.id,
      symbol: row.provider_symbol,
      mic: row.mic,
      lastDailyDate: row.last_daily,
      hasPrices: row.has_prices,
    });
  }
  return selection;
}

/**
 * Whether the daily job requests this asset on its own: then nothing needs
 * queuing for it. Follows the rule of `selectRefreshTargets` and is replaced
 * with it after CAP-37 and CAP-38 (held or followed assets only).
 *
 * Provisional rule: every asset whose provider symbol is resolved.
 */
export function isCoveredByDailyJob(asset: {
  providerSymbolStatus: string;
  symbol: string | null;
}): boolean {
  return asset.providerSymbolStatus === 'resolved' && asset.symbol !== null;
}

/**
 * Up to date: the latest daily close stored dates from the last closed
 * session the provider should have published, or later. The single rule
 * behind "skip", "retry after an unpublished close" and "replay the same day".
 */
export function isUpToDate(target: RefreshTarget, expected: SessionDay): boolean {
  return target.lastDailyDate !== null && target.lastDailyDate >= expected.date;
}

/**
 * Today's requests: a daily history for each asset not up to date (priority
 * 1, provisional), plus the weekly history of each asset without any close
 * (priority 2). `expectedFor` returns null for a place without calendar.
 */
export function buildRefreshRequests(
  targets: readonly RefreshTarget[],
  expectedFor: (mic: string) => SessionDay | null,
  firstQueuedAt: string,
): MarketDataRequest[] {
  const requests: MarketDataRequest[] = [];
  for (const target of targets) {
    const expected = expectedFor(target.mic);
    if (expected === null) continue;
    if (!isUpToDate(target, expected)) {
      requests.push({
        kind: 'daily-history',
        symbol: target.symbol,
        priority: 'held-close',
        firstQueuedAt,
      });
    }
    if (!target.hasPrices) {
      requests.push({
        kind: 'weekly-history',
        symbol: target.symbol,
        priority: 'new-asset-history',
        firstQueuedAt,
      });
    }
  }
  return requests;
}

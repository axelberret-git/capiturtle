import { sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import type { PendingRequestStore } from '../../lib/market-data-budget/pending-request-store.js';
import { requestId, type MarketDataRequest } from '../../lib/market-data-budget/request-plan.js';
import type { RequestScheduler } from '../../lib/market-data-budget/request-scheduler.js';
import type { BudgetUsage } from '../../lib/market-data-budget/valkey-budget-tracker.js';
import {
  calendarFor,
  EURONEXT,
  isTradingDay,
  lastClosedSession,
  localDateTime,
  type SessionDay,
} from '../../modules/market-calendar/calendar.js';
import type { PriceHistoryImporter } from '../../modules/prices/price-history-importer.js';
import type { QuoteCache } from '../../modules/quotes/quote-cache.js';
import {
  MarketDataError,
  ProviderRestrictedError,
  QuotaExceededError,
  UnknownSymbolError,
} from '../../providers/market-data-errors.js';
import {
  buildRefreshRequests,
  isUpToDate,
  selectRefreshTargets,
  type RefreshTarget,
} from './refresh-targets.js';

export type RefreshTrigger = 'schedule' | 'manual';

/** Pino-compatible. */
export interface RefreshLogger {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
}

export interface RefreshReport {
  trigger: RefreshTrigger;
  startedAt: string;
  /** Last closed Euronext session aimed at. */
  session: string;
  /** Set when the scheduled run had nothing to do: not a trading day. */
  skipped: 'not-a-trading-day' | null;
  demand: number;
  overBudget: boolean;
  /** Request ids answered by the provider. */
  succeeded: string[];
  /** Pending requests whose asset was already up to date: removed without a call. */
  alreadyUpToDate: string[];
  /** Over today's budget: still pending, sent on a later quota day. */
  deferred: string[];
  /** Kept pending (or dropped for an unknown symbol), with the error code. */
  failed: { request: string; code: string }[];
  /** Closes older than the session aimed at: the provider had not published yet. */
  stale: { symbol: string; asOf: string | null; expected: string }[];
  /** Assets switched to "to verify": unknown symbol and no close stored. */
  markedToVerify: string[];
  stoppedBy: 'day-quota' | 'provider-restricted' | null;
}

export interface QuoteRefreshOptions {
  db: Database;
  scheduler: Pick<RequestScheduler, 'prepare' | 'complete'>;
  store: Pick<PendingRequestStore, 'save' | 'remove'>;
  budget: { markDayExhausted(): Promise<void>; getUsage(): Promise<BudgetUsage> };
  importer: Pick<PriceHistoryImporter, 'importDailyHistory' | 'importWeeklyHistory'>;
  quotes: Pick<QuoteCache, 'refresh'>;
  logger: RefreshLogger;
  /** Wait after a provider "minute" refusal, which says nothing about how long. */
  providerRetryDelayMs: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

// Our own budget spaces the requests: a few waits per request at most.
const MAX_BUDGET_WAITS = 10;

type Outcome = 'done' | 'failed' | 'stop-day-quota' | 'stop-provider-restricted';

/**
 * One pass of the daily job (ADR 0008). The only caller of the provider, and
 * never its budget's bookkeeper: the adapter consumes a request before each
 * HTTP attempt. One asset's failure never stops the others; only the daily
 * quota and a refused API key stop the pass, leaving the rest pending.
 */
export class QuoteRefresh {
  readonly #options: QuoteRefreshOptions;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #now: () => Date;

  constructor(options: QuoteRefreshOptions) {
    this.#options = options;
    this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.#now = options.now ?? (() => new Date());
  }

  async run(trigger: RefreshTrigger): Promise<RefreshReport> {
    const { db, scheduler, logger } = this.#options;
    const now = this.#now();
    const expectedFor = memoizedExpectedSession(now, logger);
    const report: RefreshReport = {
      trigger,
      startedAt: now.toISOString(),
      session: lastClosedSession(now, EURONEXT).date,
      skipped: null,
      demand: 0,
      overBudget: false,
      succeeded: [],
      alreadyUpToDate: [],
      deferred: [],
      failed: [],
      stale: [],
      markedToVerify: [],
      stoppedBy: null,
    };

    // The schedule fires on weekdays; a holiday is a weekday without session.
    // A manual run works every day and aims at the last closed session.
    const today = isTradingDay(localDateTime(now, EURONEXT.timeZone).date, EURONEXT);
    if (trigger === 'schedule' && !today.open) {
      report.skipped = 'not-a-trading-day';
      logger.info(
        { event: 'market_data.refresh.skipped', date: today.date },
        'No Euronext session today: nothing to refresh',
      );
      return report;
    }

    const selection = await selectRefreshTargets(db);
    for (const asset of selection.toVerify) {
      logger.info(
        { event: 'market_data.refresh.symbol_to_verify', ...asset },
        'Asset skipped: its provider symbol is to verify (CAP-35)',
      );
    }
    const targets = new Map(selection.targets.map((target) => [target.symbol, target]));

    const plan = await scheduler.prepare(
      buildRefreshRequests(selection.targets, expectedFor, now.toISOString()),
    );
    report.demand = plan.demand;
    report.overBudget = plan.overBudget;
    report.deferred = plan.deferred.map(requestId);

    const followUps: MarketDataRequest[] = [];
    let outcome: Outcome = 'done';
    for (const [index, request] of plan.scheduled.entries()) {
      outcome = await this.#process(request, targets, expectedFor, report, followUps);
      if (outcome.startsWith('stop')) {
        // Never sent: still pending, as the deferred ones.
        report.deferred.push(...plan.scheduled.slice(index + 1).map(requestId));
        break;
      }
    }

    // Weekly replays after a gap of more than 100 sessions: today if budget remains.
    if (!outcome.startsWith('stop') && followUps.length > 0) {
      await this.#options.store.save(followUps);
      const { daily } = await this.#options.budget.getUsage();
      for (const [index, request] of followUps.entries()) {
        if (index >= daily.remaining) {
          report.deferred.push(requestId(request));
          continue;
        }
        outcome = await this.#process(request, targets, expectedFor, report, []);
        if (outcome.startsWith('stop')) {
          report.deferred.push(...followUps.slice(index + 1).map(requestId));
          break;
        }
      }
    }

    if (outcome === 'stop-day-quota') report.stoppedBy = 'day-quota';
    if (outcome === 'stop-provider-restricted') report.stoppedBy = 'provider-restricted';
    logger.info(
      {
        event: 'market_data.refresh.completed',
        ...report,
        succeeded: report.succeeded.length,
        alreadyUpToDate: report.alreadyUpToDate.length,
        deferred: report.deferred.length,
      },
      'Quote refresh pass completed',
    );
    return report;
  }

  async #process(
    request: MarketDataRequest,
    targets: Map<string, RefreshTarget>,
    expectedFor: (mic: string) => SessionDay | null,
    report: RefreshReport,
    followUps: MarketDataRequest[],
  ): Promise<Outcome> {
    const { scheduler, importer, quotes, logger, db } = this.#options;
    const id = requestId(request);
    const target = targets.get(request.symbol);

    // Queued on an earlier day for an asset that left the referential or is now to verify.
    if (!target) {
      await scheduler.complete(request);
      logger.warn(
        { event: 'market_data.refresh.orphan_request', request: id },
        'Pending request without a refreshable asset: dropped',
      );
      return 'done';
    }

    const expected = expectedFor(target.mic);
    if (request.kind === 'daily-history' && expected && isUpToDate(target, expected)) {
      await scheduler.complete(request);
      report.alreadyUpToDate.push(id);
      return 'done';
    }

    let budgetWaits = 0;
    let providerRetried = false;
    for (;;) {
      try {
        if (request.kind === 'daily-history') {
          const result = await importer.importDailyHistory(target.assetId);
          if (result.gap) {
            followUps.push({
              kind: 'weekly-history',
              symbol: target.symbol,
              priority: 'new-asset-history',
              firstQueuedAt: this.#now().toISOString(),
            });
          }
          target.lastDailyDate = await latestDailyDate(db, target.assetId);
        } else {
          await importer.importWeeklyHistory(target.assetId);
        }
        target.hasPrices = true;
        await scheduler.complete(request);
        const quote = await quotes.refresh(target.assetId);
        report.succeeded.push(id);

        if (request.kind === 'daily-history' && expected && !isUpToDate(target, expected)) {
          report.stale.push({
            symbol: target.symbol,
            asOf: quote?.asOf ?? null,
            expected: expected.date,
          });
          logger.warn(
            {
              event: 'market_data.quote.stale',
              symbol: target.symbol,
              asOf: quote?.asOf ?? null,
              expected: expected.date,
            },
            'The provider has not published the expected close yet: asked again on the next pass',
          );
        }
        return 'done';
      } catch (error) {
        if (error instanceof QuotaExceededError) {
          if (error.scope === 'day') {
            // Our budget already knows; the provider's own refusal must close the day too.
            if (error.source === 'provider') await this.#options.budget.markDayExhausted();
            report.deferred.push(id);
            logger.warn(
              { event: 'market_data.refresh.day_quota', request: id, source: error.source },
              'Daily quota reached: the remaining requests wait for the next quota day',
            );
            return 'stop-day-quota';
          }
          if (error.retryAfterMs !== undefined && budgetWaits < MAX_BUDGET_WAITS) {
            budgetWaits += 1;
            await this.#sleep(error.retryAfterMs);
            continue;
          }
          if (!providerRetried) {
            providerRetried = true;
            logger.warn(
              {
                event: 'market_data.refresh.minute_refusal',
                request: id,
                source: error.source,
                waitMs: this.#options.providerRetryDelayMs,
              },
              'Request refused for the minute: waiting before one more try',
            );
            await this.#sleep(this.#options.providerRetryDelayMs);
            continue;
          }
          return this.#fail(request, error.code, error, report);
        }

        if (error instanceof UnknownSymbolError) {
          // Only an asset without any close is suspect: one with history keeps its status.
          if (!target.hasPrices && (await markToVerifyIfNoPrice(db, target.assetId))) {
            await this.#options.store.remove({ kind: 'daily-history', symbol: target.symbol });
            await this.#options.store.remove({ kind: 'weekly-history', symbol: target.symbol });
            targets.delete(target.symbol);
            report.markedToVerify.push(target.symbol);
          }
          return this.#fail(request, error.code, error, report);
        }

        if (error instanceof ProviderRestrictedError) {
          this.#fail(request, error.code, error, report);
          return 'stop-provider-restricted';
        }

        const code = error instanceof MarketDataError ? error.code : 'UNEXPECTED';
        return this.#fail(request, code, error, report);
      }
    }
  }

  #fail(request: MarketDataRequest, code: string, error: unknown, report: RefreshReport): Outcome {
    report.failed.push({ request: requestId(request), code });
    this.#options.logger.error(
      {
        event: 'market_data.refresh.request_failed',
        request: requestId(request),
        code,
        // Provider errors never carry the API key nor the request URL (CAP-25).
        message: error instanceof Error ? error.message : String(error),
      },
      'Market data request failed',
    );
    return 'failed';
  }
}

function memoizedExpectedSession(
  now: Date,
  logger: RefreshLogger,
): (mic: string) => SessionDay | null {
  const cache = new Map<string, SessionDay | null>();
  return (mic) => {
    if (cache.has(mic)) return cache.get(mic) ?? null;
    const calendar = calendarFor(mic);
    let session: SessionDay | null = null;
    if (calendar === null) {
      logger.warn(
        { event: 'market_data.refresh.no_calendar', mic },
        'No trading calendar for this place: its assets are not refreshed',
      );
    } else {
      session = lastClosedSession(now, calendar);
      if (!session.covered) {
        logger.warn(
          {
            event: 'market_data.calendar.year_missing',
            calendar: calendar.name,
            date: session.date,
          },
          'No closure list for this year: only weekends are excluded. Add the year to the calendar.',
        );
      }
    }
    cache.set(mic, session);
    return session;
  };
}

async function latestDailyDate(db: Database, assetId: string): Promise<string | null> {
  const result = await db.execute<{ last: string | null }>(sql`
    select max(date)::text as last from asset_prices
    where asset_id = ${assetId} and granularity = 'daily'
  `);
  return result.rows[0]?.last ?? null;
}

/** Atomic: never flips an asset that has gained a close meanwhile. */
async function markToVerifyIfNoPrice(db: Database, assetId: string): Promise<boolean> {
  const result = await db.execute(sql`
    update assets set provider_symbol_status = 'to_verify', updated_at = now()
    where id = ${assetId}
      and not exists (select 1 from asset_prices p where p.asset_id = assets.id)
    returning id
  `);
  return result.rows.length > 0;
}

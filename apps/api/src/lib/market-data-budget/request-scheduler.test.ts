import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectTestValkey, type TestValkey } from '../../test/valkey.js';
import { readBudgetReport } from './budget-report.js';
import { PendingRequestStore } from './pending-request-store.js';
import type { MarketDataRequest, RequestPriority } from './request-plan.js';
import { RequestScheduler } from './request-scheduler.js';
import { ValkeyBudgetTracker } from './valkey-budget-tracker.js';

// Integration tests: postponed requests live in a real Valkey.
let valkey: TestValkey;
beforeAll(async () => {
  valkey = await connectTestValkey();
});
afterAll(async () => {
  await valkey.close();
});
beforeEach(async () => {
  await valkey.redis.del(valkey.keys.pendingRequests, valkey.keys.overload);
  const counters = await valkey.redis.keys(valkey.keys.dailyCounter('*'));
  if (counters.length > 0) await valkey.redis.del(...counters);
  await valkey.redis.del(valkey.keys.minuteBucket);
});

const DAY_1 = '2026-12-24T17:30:00.000Z';
const DAY_2 = '2026-12-25T17:30:00.000Z';

function request(symbol: string, priority: RequestPriority, queuedAt = DAY_1): MarketDataRequest {
  return { kind: 'daily-history', symbol, priority, firstQueuedAt: queuedAt };
}

/** One daily job, on a given day, with a given daily budget. */
function setup(nowIso: string, dailyLimit = 3) {
  const now = () => new Date(nowIso);
  const logger = { warn: vi.fn() };
  const store = new PendingRequestStore(valkey.redis, valkey.keys);
  const tracker = new ValkeyBudgetTracker({
    redis: valkey.redis,
    keys: valkey.keys,
    dailyLimit,
    minuteCapacity: 5,
    minIntervalMs: 0,
    resetTime: '00:00',
    timeZone: 'America/New_York',
    now,
  });
  const scheduler = new RequestScheduler({
    redis: valkey.redis,
    keys: valkey.keys,
    store,
    budget: tracker,
    dailyLimit,
    logger,
    now,
  });
  return { store, tracker, scheduler, logger };
}

/** Sends the scheduled requests, as the worker will: consume, call, complete. */
async function runScheduled(
  { tracker, scheduler }: ReturnType<typeof setup>,
  scheduled: MarketDataRequest[],
) {
  for (const item of scheduled) {
    const decision = await tracker.tryConsume(1);
    if (!decision.allowed) break;
    await scheduler.complete(item);
  }
}

const symbols = (requests: MarketDataRequest[]) => requests.map((r) => r.symbol);

describe('RequestScheduler', () => {
  it('postpones requests over budget to the next day, then serves them first', async () => {
    const day1 = setup(DAY_1, 2);
    const first = await day1.scheduler.prepare([
      request('HELD-A.PAR', 'held-close'),
      request('HELD-B.PAR', 'held-close'),
      request('WATCH.PAR', 'watchlist-close'),
    ]);
    expect(symbols(first.scheduled)).toEqual(['HELD-A.PAR', 'HELD-B.PAR']);
    expect(symbols(first.deferred)).toEqual(['WATCH.PAR']);
    await runScheduled(day1, first.scheduled);

    // Next day, the job brings a new watchlist asset: yesterday's one goes first.
    const day2 = setup(DAY_2, 2);
    const second = await day2.scheduler.prepare([
      request('WATCH-NEW.PAR', 'watchlist-close', DAY_2),
    ]);
    expect(symbols(second.scheduled)).toEqual(['WATCH.PAR', 'WATCH-NEW.PAR']);
    expect(second.scheduled[0]?.firstQueuedAt).toBe(DAY_1);
  });

  it('defers everything when the day is already spent, and drops nothing', async () => {
    const day1 = setup(DAY_1, 1);
    await day1.tracker.tryConsume(1);

    const run = await day1.scheduler.prepare([request('A.PAR', 'held-close')]);

    expect(run.scheduled).toEqual([]);
    await expect(day1.store.list()).resolves.toEqual([request('A.PAR', 'held-close')]);
  });

  it('keeps scheduled requests pending until they succeed, so a crash loses nothing', async () => {
    const day1 = setup(DAY_1);
    const run = await day1.scheduler.prepare([
      request('A.PAR', 'held-close'),
      request('B.PAR', 'held-close'),
    ]);

    // The worker answers A, then crashes before B.
    const [answered] = run.scheduled;
    if (!answered) throw new Error('expected a scheduled request');
    await day1.scheduler.complete(answered);

    await expect(day1.store.list()).resolves.toEqual([request('B.PAR', 'held-close')]);
  });

  it('upgrades a postponed watchlist request when the asset becomes held', async () => {
    const day1 = setup(DAY_1, 1);
    await day1.tracker.tryConsume(1);
    await day1.scheduler.prepare([request('A.PAR', 'watchlist-close')]);

    const day2 = setup(DAY_2, 1);
    const run = await day2.scheduler.prepare([
      request('B.PAR', 'held-close', DAY_2),
      request('A.PAR', 'held-close', DAY_2),
    ]);

    // A keeps its older queue date and takes the held priority: it goes before B.
    expect(run.scheduled).toEqual([request('A.PAR', 'held-close', DAY_1)]);
  });

  describe('over-budget alert', () => {
    it('logs a warning and records the alert when demand exceeds the daily budget', async () => {
      const day1 = setup(DAY_1, 2);

      const run = await day1.scheduler.prepare([
        request('A.PAR', 'held-close'),
        request('B.PAR', 'held-close'),
        request('C.PAR', 'watchlist-close'),
      ]);

      expect(run).toMatchObject({ demand: 3, overBudget: true });
      expect(day1.logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'market_data.budget.over_daily_limit',
          demand: 3,
          dailyLimit: 2,
          deferred: 1,
        }),
        expect.any(String),
      );
      await expect(day1.scheduler.readOverload()).resolves.toEqual({
        demand: 3,
        dailyLimit: 2,
        detectedAt: DAY_1,
      });
    });

    it('stays silent and clears the alert once demand fits again', async () => {
      const day1 = setup(DAY_1, 2);
      const over = await day1.scheduler.prepare([
        request('A.PAR', 'held-close'),
        request('B.PAR', 'held-close'),
        request('C.PAR', 'held-close'),
      ]);
      await runScheduled(day1, over.scheduled);

      const day2 = setup(DAY_2, 2);
      const fits = await day2.scheduler.prepare([]);

      expect(fits).toMatchObject({ demand: 1, overBudget: false });
      expect(day2.logger.warn).not.toHaveBeenCalled();
      await expect(day2.scheduler.readOverload()).resolves.toBeNull();
    });

    it('counts an asset asked twice as one request', async () => {
      const day1 = setup(DAY_1, 1);
      const run = await day1.scheduler.prepare([
        request('A.PAR', 'held-close'),
        request('A.PAR', 'watchlist-close'),
      ]);
      expect(run).toMatchObject({ demand: 1, overBudget: false });
    });
  });

  describe('readBudgetReport', () => {
    it('combines usage, pending requests by priority and the alert', async () => {
      const day1 = setup(DAY_1, 2);
      const run = await day1.scheduler.prepare([
        request('A.PAR', 'held-close'),
        request('B.PAR', 'held-close'),
        request('C.PAR', 'watchlist-close'),
      ]);
      await runScheduled(day1, run.scheduled);

      const report = await readBudgetReport({
        tracker: day1.tracker,
        store: day1.store,
        scheduler: day1.scheduler,
        quotaReset: { time: '00:00', timeZone: 'America/New_York' },
      });

      expect(report).toEqual({
        day: '2026-12-24',
        daily: { limit: 2, used: 2, remaining: 0 },
        minute: { capacity: 5, available: 3 },
        quotaReset: { time: '00:00', timeZone: 'America/New_York' },
        pending: {
          total: 1,
          byPriority: { 'held-close': 0, 'new-asset-history': 0, 'watchlist-close': 1 },
        },
        overload: { demand: 3, dailyLimit: 2, detectedAt: DAY_1 },
      });
    });
  });
});

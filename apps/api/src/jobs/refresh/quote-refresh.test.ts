// Integration tests of one refresh pass: a real PostgreSQL, a real Valkey and
// the real budget tracker, with a fake provider. Never a real Alpha Vantage call.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetPriceCorrections, assetPrices, assets } from '../../db/schema.js';
import { PendingRequestStore } from '../../lib/market-data-budget/pending-request-store.js';
import { RequestScheduler } from '../../lib/market-data-budget/request-scheduler.js';
import { ValkeyBudgetTracker } from '../../lib/market-data-budget/valkey-budget-tracker.js';
import { PriceHistoryImporter } from '../../modules/prices/price-history-importer.js';
import { QuoteCache } from '../../modules/quotes/quote-cache.js';
import {
  ProviderRestrictedError,
  ProviderUnavailableError,
  QuotaExceededError,
  UnknownSymbolError,
} from '../../providers/market-data-errors.js';
import type { ClosingPrice, DecimalString } from '../../providers/market-data-provider.js';
import { CW8, insertAsset } from '../../test/assets.js';
import {
  close,
  FakeMarketDataProvider,
  RecordingLogger,
} from '../../test/fake-market-data-provider.js';
import { createTestDatabase, type TestDatabase } from '../../test/postgres.js';
import { connectTestValkey, type TestValkey } from '../../test/valkey.js';
import { QuoteRefresh } from './quote-refresh.js';

const EWLD = {
  ...CW8,
  isin: 'FR0011869353',
  ticker: 'EWLD',
  name: 'Amundi PEA MSCI World UCITS ETF',
  providerSymbol: 'EWLD.PAR',
};

// Wednesday 23/12/2026, 22:00 in Paris: the session of the day is closed.
const WED_22H = '2026-12-23T21:00:00.000Z';
// Thursday 24/12/2026 (half session), 22:00 in Paris.
const THU_22H = '2026-12-24T21:00:00.000Z';
// Friday 25/12/2026: Euronext is closed.
const CHRISTMAS_22H = '2026-12-25T21:00:00.000Z';
// Saturday 26/12/2026, 11:00 in Paris.
const SATURDAY = '2026-12-26T10:00:00.000Z';

let test: TestDatabase;
let valkey: TestValkey;

beforeAll(async () => {
  test = await createTestDatabase();
  valkey = await connectTestValkey();
});

afterAll(async () => {
  await valkey.close();
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(assetPriceCorrections);
  await test.db.delete(assetPrices);
  await test.db.delete(assets);
  await valkey.redis.del(
    valkey.keys.pendingRequests,
    valkey.keys.overload,
    valkey.keys.minuteBucket,
  );
  const leftovers = [
    ...(await valkey.redis.keys(valkey.keys.dailyCounter('*'))),
    ...(await valkey.redis.keys(valkey.keys.quote('*'))),
  ];
  if (leftovers.length > 0) await valkey.redis.del(...leftovers);
});

/** Consecutive weekday closes ending on `last`, from `value` up by 1 each session. */
function sessions(dates: string[], start = 100): ClosingPrice[] {
  return dates.map((date, index) => close(date, `${start + index}.00`));
}

const DEC_21_TO_23 = ['2026-12-21', '2026-12-22', '2026-12-23'];
const WEEKLY = sessions(['2026-11-27', '2026-12-04', '2026-12-11'], 90);

interface Setup {
  refresh: QuoteRefresh;
  provider: FakeMarketDataProvider;
  tracker: ValkeyBudgetTracker;
  store: PendingRequestStore;
  quotes: QuoteCache;
  logger: {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  sleeps: number[];
  events: () => unknown[];
}

/** One worker, on a given day; sleeping moves its clock forward. */
function setup(nowIso: string, { dailyLimit = 25, minuteCapacity = 5 } = {}): Setup {
  let clock = new Date(nowIso).getTime();
  const now = () => new Date(clock);
  const sleeps: number[] = [];
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const tracker = new ValkeyBudgetTracker({
    redis: valkey.redis,
    keys: valkey.keys,
    dailyLimit,
    minuteCapacity,
    minIntervalMs: 0,
    resetTime: '00:00',
    timeZone: 'America/New_York',
    now,
  });
  const store = new PendingRequestStore(valkey.redis, valkey.keys);
  const scheduler = new RequestScheduler({
    redis: valkey.redis,
    keys: valkey.keys,
    store,
    budget: tracker,
    dailyLimit,
    logger,
    now,
  });
  const provider = new FakeMarketDataProvider(tracker);
  provider.daily = sessions(DEC_21_TO_23);
  provider.weekly = WEEKLY;
  const importer = new PriceHistoryImporter({
    db: test.db,
    provider,
    logger: new RecordingLogger(),
    jumpThreshold: '0.30' as DecimalString,
    onHistoryChanged: () => undefined,
  });
  const quotes = new QuoteCache({ db: test.db, redis: valkey.redis, keys: valkey.keys, now });
  const refresh = new QuoteRefresh({
    db: test.db,
    scheduler,
    store,
    budget: tracker,
    importer,
    quotes,
    logger,
    providerRetryDelayMs: 60_000,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    now,
  });
  const events = () =>
    [...logger.info.mock.calls, ...logger.warn.mock.calls, ...logger.error.mock.calls].map(
      ([details]) => (details as { event?: unknown }).event,
    );
  return { refresh, provider, tracker, store, quotes, logger, sleeps, events };
}

/** Daily closes already stored for an asset. */
async function storeDaily(assetId: string, dates: string[]): Promise<void> {
  await test.db
    .insert(assetPrices)
    .values(
      dates.map((date) => ({ assetId, date, close: '100.00', granularity: 'daily' as const })),
    );
}

async function statusOf(assetId: string): Promise<string | undefined> {
  const [row] = await test.db
    .select({ status: assets.providerSymbolStatus })
    .from(assets)
    .where(eq(assets.id, assetId));
  return row?.status;
}

describe('QuoteRefresh', () => {
  it('gives a new asset its daily and weekly history, then its quote in Valkey', async () => {
    const assetId = await insertAsset(test.db);
    const worker = setup(WED_22H);

    const report = await worker.refresh.run('schedule');

    expect(worker.provider.calls).toEqual(['daily:CW8.PAR', 'weekly:CW8.PAR']);
    expect(report.session).toBe('2026-12-23');
    expect(report.succeeded).toEqual(['daily-history:CW8.PAR', 'weekly-history:CW8.PAR']);
    expect(report.stale).toEqual([]);
    expect(await worker.store.list()).toEqual([]);
    expect(await worker.quotes.read(assetId)).toMatchObject({
      symbol: 'CW8.PAR',
      currency: 'EUR',
      close: '102.00',
      asOf: '2026-12-23',
      previousClose: '101.00',
      previousDate: '2026-12-22',
      change: '1.00',
      changePct: '0.9901',
    });
    // Our budget counted each request once: the adapter's consumption only.
    expect((await worker.tracker.getUsage()).daily.used).toBe(2);
  });

  it('spends nothing when run again the same day', async () => {
    await insertAsset(test.db);
    await setup(WED_22H).refresh.run('schedule');

    const again = setup(WED_22H);
    const report = await again.refresh.run('manual');

    expect(again.provider.calls).toEqual([]);
    expect(report.demand).toBe(0);
    expect((await again.tracker.getUsage()).daily.used).toBe(2);
  });

  it('logs a stale quote when the close is not published yet, and asks again next time', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-12-21']);
    const early = setup(WED_22H);
    early.provider.daily = sessions(['2026-12-21', '2026-12-22']);

    const report = await early.refresh.run('schedule');

    expect(report.stale).toEqual([
      { symbol: 'CW8.PAR', asOf: '2026-12-22', expected: '2026-12-23' },
    ]);
    expect(early.events()).toContain('market_data.quote.stale');

    const retry = setup(WED_22H);
    const second = await retry.refresh.run('manual');
    expect(retry.provider.calls).toEqual(['daily:CW8.PAR']);
    expect(second.stale).toEqual([]);
    expect((await retry.quotes.read(assetId))?.asOf).toBe('2026-12-23');
  });

  it("keeps a single pending entry for yesterday's deferred request and today's", async () => {
    const cw8 = await insertAsset(test.db);
    const ewld = await insertAsset(test.db, EWLD);
    await storeDaily(cw8, ['2026-12-22']);
    await storeDaily(ewld, ['2026-12-22']);

    const day1 = setup(WED_22H, { dailyLimit: 1 });
    const first = await day1.refresh.run('schedule');
    expect(first.succeeded).toEqual(['daily-history:CW8.PAR']);
    expect(first.deferred).toEqual(['daily-history:EWLD.PAR']);

    const day2 = setup(THU_22H, { dailyLimit: 1 });
    day2.provider.daily = sessions([...DEC_21_TO_23, '2026-12-24']);
    const second = await day2.refresh.run('schedule');

    // EWLD asked yesterday and today: one request, served first as the oldest.
    expect(second.demand).toBe(2);
    expect(day2.provider.calls).toEqual(['daily:EWLD.PAR']);
    expect(await day2.store.list()).toEqual([
      expect.objectContaining({ kind: 'daily-history', symbol: 'CW8.PAR' }),
    ]);
  });

  it('closes the quota day and stops when the provider refuses the day', async () => {
    await insertAsset(test.db);
    await insertAsset(test.db, EWLD);
    const worker = setup(WED_22H);
    worker.provider.failures.push(new QuotaExceededError('day', 'provider'));

    const report = await worker.refresh.run('schedule');

    expect(report.stoppedBy).toBe('day-quota');
    expect(worker.provider.calls).toEqual(['daily:CW8.PAR']);
    expect((await worker.tracker.getUsage()).daily.remaining).toBe(0);
    expect(report.deferred).toHaveLength(4);
    expect(await worker.store.list()).toHaveLength(4);
  });

  it('waits once, then tries again, after a per-minute refusal of the provider', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-12-22']);
    const worker = setup(WED_22H);
    worker.provider.failures.push(new QuotaExceededError('minute', 'provider'));

    const report = await worker.refresh.run('schedule');

    expect(worker.sleeps).toEqual([60_000]);
    expect(worker.provider.calls).toEqual(['daily:CW8.PAR', 'daily:CW8.PAR']);
    expect(report.succeeded).toEqual(['daily-history:CW8.PAR']);
    expect(worker.events()).toContain('market_data.refresh.minute_refusal');
  });

  it('fails the request after a second per-minute refusal of the provider', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-12-22']);
    const worker = setup(WED_22H);
    worker.provider.failures.push(
      new QuotaExceededError('minute', 'provider'),
      new QuotaExceededError('minute', 'provider'),
    );

    const report = await worker.refresh.run('schedule');

    expect(report.failed).toEqual([{ request: 'daily-history:CW8.PAR', code: 'QUOTA_EXCEEDED' }]);
    expect(await worker.store.list()).toHaveLength(1);
  });

  it('waits as long as our minute budget says, then goes on', async () => {
    const cw8 = await insertAsset(test.db);
    const ewld = await insertAsset(test.db, EWLD);
    await storeDaily(cw8, ['2026-12-22']);
    await storeDaily(ewld, ['2026-12-22']);
    const worker = setup(WED_22H, { minuteCapacity: 1 });

    const report = await worker.refresh.run('schedule');

    expect(worker.sleeps).toHaveLength(1);
    expect(worker.sleeps[0]).toBeGreaterThan(0);
    expect(worker.sleeps[0]).toBeLessThanOrEqual(60_000);
    // Our own wait, never the provider's retry path.
    expect(worker.events()).not.toContain('market_data.refresh.minute_refusal');
    expect(report.succeeded).toEqual(['daily-history:CW8.PAR', 'daily-history:EWLD.PAR']);
    expect((await worker.tracker.getUsage()).daily.used).toBe(2);
  });

  it('marks an unknown symbol without any close as "to verify", and forgets its requests', async () => {
    const assetId = await insertAsset(test.db);
    const worker = setup(WED_22H);
    worker.provider.errorsBySymbol.set('CW8.PAR', new UnknownSymbolError('CW8.PAR'));

    const report = await worker.refresh.run('schedule');

    expect(await statusOf(assetId)).toBe('to_verify');
    expect(report.markedToVerify).toEqual(['CW8.PAR']);
    expect(worker.provider.calls).toEqual(['daily:CW8.PAR']);
    expect(await worker.store.list()).toEqual([]);
  });

  it('keeps the status of an unknown symbol that has closes, and asks again next time', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-12-22']);
    const worker = setup(WED_22H);
    worker.provider.errorsBySymbol.set('CW8.PAR', new UnknownSymbolError('CW8.PAR'));

    const report = await worker.refresh.run('schedule');

    expect(await statusOf(assetId)).toBe('resolved');
    expect(report.markedToVerify).toEqual([]);
    expect(report.failed).toEqual([{ request: 'daily-history:CW8.PAR', code: 'UNKNOWN_SYMBOL' }]);
    expect(worker.events()).toContain('market_data.refresh.request_failed');
    expect(await worker.store.list()).toHaveLength(1);
  });

  it('stops the pass when the provider refuses the API key', async () => {
    await insertAsset(test.db);
    await insertAsset(test.db, EWLD);
    const worker = setup(WED_22H);
    worker.provider.failures.push(new ProviderRestrictedError('Invalid API key'));

    const report = await worker.refresh.run('schedule');

    expect(report.stoppedBy).toBe('provider-restricted');
    expect(worker.provider.calls).toEqual(['daily:CW8.PAR']);
    expect(await worker.store.list()).toHaveLength(4);
  });

  it("never lets one asset's failure stop the others", async () => {
    const cw8 = await insertAsset(test.db);
    const ewld = await insertAsset(test.db, EWLD);
    await storeDaily(cw8, ['2026-12-22']);
    await storeDaily(ewld, ['2026-12-22']);
    const worker = setup(WED_22H);
    worker.provider.errorsBySymbol.set('CW8.PAR', new ProviderUnavailableError(3, 'HTTP 503'));

    const report = await worker.refresh.run('schedule');

    expect(report.failed).toEqual([
      { request: 'daily-history:CW8.PAR', code: 'PROVIDER_UNAVAILABLE' },
    ]);
    expect(report.succeeded).toEqual(['daily-history:EWLD.PAR']);
    expect(await worker.store.list()).toEqual([
      expect.objectContaining({ kind: 'daily-history', symbol: 'CW8.PAR' }),
    ]);
  });

  it('replays the weekly history in the same pass after a gap', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-06-01']);
    const worker = setup(WED_22H);

    const report = await worker.refresh.run('schedule');

    expect(worker.provider.calls).toEqual(['daily:CW8.PAR', 'weekly:CW8.PAR']);
    expect(report.succeeded).toEqual(['daily-history:CW8.PAR', 'weekly-history:CW8.PAR']);
  });

  it('skips a scheduled run on a Euronext holiday', async () => {
    await insertAsset(test.db);
    const worker = setup(CHRISTMAS_22H);

    const report = await worker.refresh.run('schedule');

    expect(report.skipped).toBe('not-a-trading-day');
    expect(worker.provider.calls).toEqual([]);
    expect(worker.events()).toContain('market_data.refresh.skipped');
  });

  it('runs a manual pass on a Saturday, aimed at the last closed session', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-12-23']);
    const worker = setup(SATURDAY);
    worker.provider.daily = sessions([...DEC_21_TO_23, '2026-12-24']);

    const report = await worker.refresh.run('manual');

    // Friday 25/12 is a holiday: the last session is Thursday 24/12.
    expect(report.session).toBe('2026-12-24');
    expect(worker.provider.calls).toEqual(['daily:CW8.PAR']);
    expect((await worker.quotes.read(assetId))?.asOf).toBe('2026-12-24');
  });

  it('ignores an asset whose provider symbol is to verify', async () => {
    await insertAsset(test.db, { ...CW8, providerSymbolStatus: 'to_verify' });
    const worker = setup(WED_22H);

    const report = await worker.refresh.run('schedule');

    expect(worker.provider.calls).toEqual([]);
    expect(report.demand).toBe(0);
    expect(worker.events()).toContain('market_data.refresh.symbol_to_verify');
  });

  it('completes a pending request of an asset already up to date without any call', async () => {
    const assetId = await insertAsset(test.db);
    await storeDaily(assetId, ['2026-12-23']);
    const worker = setup(WED_22H);
    await worker.store.save([
      {
        kind: 'daily-history',
        symbol: 'CW8.PAR',
        priority: 'held-close',
        firstQueuedAt: '2026-12-22T21:00:00.000Z',
      },
    ]);

    const report = await worker.refresh.run('schedule');

    expect(worker.provider.calls).toEqual([]);
    expect(report.alreadyUpToDate).toEqual(['daily-history:CW8.PAR']);
    expect(await worker.store.list()).toEqual([]);
  });
});

// Integration tests: a real PostgreSQL (one ephemeral database for this file)
// and a fake provider. Never a real Alpha Vantage call.
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assetPriceCorrections, assetPrices, assets } from '../../db/schema.js';
import type { DecimalString } from '../../providers/market-data-provider.js';
import { QuotaExceededError } from '../../providers/market-data-errors.js';
import { CW8, insertAsset } from '../../test/assets.js';
import {
  close,
  FakeMarketDataProvider,
  RecordingLogger,
} from '../../test/fake-market-data-provider.js';
import { createTestDatabase, type TestDatabase } from '../../test/postgres.js';
import { readEffectiveHistory } from './effective-history.js';
import { UnresolvedProviderSymbolError } from './errors.js';
import { PriceCorrections } from './price-corrections.js';
import { PriceHistoryImporter } from './price-history-importer.js';
import { detectPriceJumps } from './price-jumps.js';
import type { HistoryChange } from './types.js';

const THRESHOLD = '0.30' as DecimalString;

let test: TestDatabase;
let assetId: string;
let provider: FakeMarketDataProvider;
let logger: RecordingLogger;
let changes: HistoryChange[];
let importer: PriceHistoryImporter;

/** Rows as stored: date, raw close and granularity, by date. */
async function stored(): Promise<string[]> {
  const rows = await readEffectiveHistory(test.db, assetId);
  return rows.map((row) => `${row.date} ${row.rawClose} ${row.granularity}`);
}

beforeAll(async () => {
  test = await createTestDatabase();
  assetId = await insertAsset(test.db);
});

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(assetPriceCorrections);
  await test.db.delete(assetPrices);
  provider = new FakeMarketDataProvider();
  logger = new RecordingLogger();
  changes = [];
  importer = new PriceHistoryImporter({
    db: test.db,
    provider,
    logger,
    jumpThreshold: THRESHOLD,
    onHistoryChanged: (change) => {
      changes.push(change);
    },
  });
});

describe('weekly then daily', () => {
  it('replaces the weekly point of covered weeks and keeps a partially covered week', async () => {
    provider.weekly = [
      close('2026-11-27', '680.0000'),
      close('2026-12-04', '685.0000'),
      close('2026-12-11', '688.0000'),
      close('2026-12-18', '693.8600'),
    ];
    await importer.importWeeklyHistory(assetId);

    provider.daily = [
      // Week of 7 December: only closes before the weekly date (Friday 11).
      close('2026-12-09', '686.0000'),
      close('2026-12-10', '687.0000'),
      // Week of 14 December: fully covered, Friday 18 included.
      close('2026-12-14', '689.0000'),
      close('2026-12-15', '690.0000'),
      close('2026-12-16', '691.0000'),
      close('2026-12-17', '692.0000'),
      close('2026-12-18', '693.8600'),
    ];
    const result = await importer.importDailyHistory(assetId);

    expect(await stored()).toEqual([
      '2026-11-27 680.0000 weekly',
      '2026-12-04 685.0000 weekly',
      '2026-12-09 686.0000 daily',
      '2026-12-10 687.0000 daily',
      '2026-12-11 688.0000 weekly',
      '2026-12-14 689.0000 daily',
      '2026-12-15 690.0000 daily',
      '2026-12-16 691.0000 daily',
      '2026-12-17 692.0000 daily',
      '2026-12-18 693.8600 daily',
    ]);
    expect(result).toMatchObject({ inserted: 6, convertedToDaily: 1, removedWeekly: 0 });
  });

  it('turns a weekly row into a daily one on the same date, without signal when the close is identical', async () => {
    provider.weekly = [close('2026-12-18', '693.8600')];
    await importer.importWeeklyHistory(assetId);
    changes = [];

    provider.daily = [close('2026-12-18', '693.8600')];
    const result = await importer.importDailyHistory(assetId);

    expect(await stored()).toEqual(['2026-12-18 693.8600 daily']);
    expect(result).toMatchObject({
      inserted: 0,
      updated: 0,
      convertedToDaily: 1,
      removedWeekly: 0,
      earliestChangedDate: null,
    });
    expect(changes).toEqual([]);
  });

  it('keeps the stored decimal when the daily close only differs by its scale', async () => {
    provider.weekly = [close('2026-12-18', '707.5400')];
    await importer.importWeeklyHistory(assetId);

    provider.daily = [close('2026-12-18', '707.54')];
    const result = await importer.importDailyHistory(assetId);

    expect(await stored()).toEqual(['2026-12-18 707.5400 daily']);
    expect(result.earliestChangedDate).toBeNull();
  });

  it('signals a conversion whose close changed', async () => {
    provider.weekly = [close('2026-12-22', '707.5400')];
    await importer.importWeeklyHistory(assetId);
    changes = [];

    provider.daily = [close('2026-12-22', '708.0000')];
    const result = await importer.importDailyHistory(assetId);

    expect(result).toMatchObject({ updated: 1, convertedToDaily: 1 });
    expect(changes).toEqual([{ assetId, earliestChangedDate: '2026-12-22' }]);
  });

  it('removes the weekly point of the current week once a later daily close of that week exists', async () => {
    // Weekly history fetched on Tuesday 22: the unfinished week is dated Tuesday.
    provider.weekly = [close('2026-12-18', '693.8600'), close('2026-12-22', '707.5400')];
    await importer.importWeeklyHistory(assetId);
    changes = [];

    // The Tuesday session is missing from the daily series, Wednesday is there.
    provider.daily = [close('2026-12-23', '709.0000')];
    const result = await importer.importDailyHistory(assetId);

    expect(await stored()).toEqual(['2026-12-18 693.8600 weekly', '2026-12-23 709.0000 daily']);
    expect(result).toMatchObject({
      inserted: 1,
      removedWeekly: 1,
      earliestChangedDate: '2026-12-22',
    });
    expect(changes).toEqual([{ assetId, earliestChangedDate: '2026-12-22' }]);
  });
});

describe('weekly after daily', () => {
  it('never overwrites a daily close and ignores the covered weeks', async () => {
    provider.daily = [close('2026-12-16', '691.0000'), close('2026-12-18', '693.8600')];
    await importer.importDailyHistory(assetId);

    provider.weekly = [
      close('2026-12-11', '688.0000'),
      // Same date as a daily close, different close: ignored.
      close('2026-12-18', '999.0000'),
    ];
    const result = await importer.importWeeklyHistory(assetId);

    expect(await stored()).toEqual([
      '2026-12-11 688.0000 weekly',
      '2026-12-16 691.0000 daily',
      '2026-12-18 693.8600 daily',
    ]);
    expect(result).toMatchObject({ received: 2, inserted: 1, updated: 0, unchanged: 1 });
  });

  it('ignores a weekly close earlier in a week that has a later daily close', async () => {
    provider.daily = [close('2026-12-23', '709.0000')];
    await importer.importDailyHistory(assetId);

    provider.weekly = [close('2026-12-22', '707.5400')];
    const result = await importer.importWeeklyHistory(assetId);

    expect(await stored()).toEqual(['2026-12-23 709.0000 daily']);
    expect(result).toMatchObject({ inserted: 0, unchanged: 1, earliestChangedDate: null });
  });
});

describe('replays', () => {
  it('changes nothing when the same imports run twice', async () => {
    provider.weekly = [close('2026-12-11', '688.0000'), close('2026-12-18', '693.8600')];
    provider.daily = [close('2026-12-17', '692.0000'), close('2026-12-18', '693.8600')];
    await importer.importWeeklyHistory(assetId);
    await importer.importDailyHistory(assetId);
    const before = await test.db.select().from(assetPrices).orderBy(assetPrices.date);
    changes = [];

    const weekly = await importer.importWeeklyHistory(assetId);
    const daily = await importer.importDailyHistory(assetId);

    for (const result of [weekly, daily]) {
      expect(result).toMatchObject({
        inserted: 0,
        updated: 0,
        convertedToDaily: 0,
        removedWeekly: 0,
        earliestChangedDate: null,
      });
    }
    // fetched_at included: untouched rows are not rewritten.
    expect(await test.db.select().from(assetPrices).orderBy(assetPrices.date)).toEqual(before);
    expect(changes).toEqual([]);
  });

  it('keeps only the latest weekly point of a week when the weekly history is replayed', async () => {
    provider.weekly = [close('2026-12-18', '693.8600'), close('2026-12-22', '707.5400')];
    await importer.importWeeklyHistory(assetId);

    // Replayed on Thursday 24: the same week is now dated Thursday.
    provider.weekly = [close('2026-12-18', '693.8600'), close('2026-12-24', '710.0000')];
    const result = await importer.importWeeklyHistory(assetId);

    expect(await stored()).toEqual(['2026-12-18 693.8600 weekly', '2026-12-24 710.0000 weekly']);
    expect(result).toMatchObject({
      inserted: 1,
      removedWeekly: 1,
      earliestChangedDate: '2026-12-22',
    });
  });

  it('ignores an older weekly point of a week that already has a later weekly point', async () => {
    provider.weekly = [close('2026-12-24', '710.0000')];
    await importer.importWeeklyHistory(assetId);
    changes = [];

    provider.weekly = [close('2026-12-22', '707.5400')];
    const result = await importer.importWeeklyHistory(assetId);

    expect(await stored()).toEqual(['2026-12-24 710.0000 weekly']);
    expect(result).toMatchObject({ inserted: 0, removedWeekly: 0, earliestChangedDate: null });
    expect(changes).toEqual([]);
  });

  it('fills a missed session on the next daily import', async () => {
    provider.daily = [close('2026-12-14', '689.0000'), close('2026-12-15', '690.0000')];
    await importer.importDailyHistory(assetId);
    changes = [];

    provider.daily = [
      close('2026-12-14', '689.0000'),
      close('2026-12-15', '690.0000'),
      close('2026-12-16', '691.0000'),
      close('2026-12-17', '692.0000'),
    ];
    const result = await importer.importDailyHistory(assetId);

    expect(result).toMatchObject({ inserted: 2, unchanged: 2, gap: null });
    expect(changes).toEqual([{ assetId, earliestChangedDate: '2026-12-16' }]);
  });
});

describe('gaps of more than 100 sessions', () => {
  it('reports that the received sessions do not reach the last daily close, and the weekly replay fills the gap', async () => {
    provider.daily = [close('2026-07-01', '600.0000'), close('2026-07-02', '601.0000')];
    const first = await importer.importDailyHistory(assetId);
    expect(first.gap).toBeNull();

    provider.daily = [close('2026-12-17', '692.0000'), close('2026-12-18', '693.8600')];
    const daily = await importer.importDailyHistory(assetId);

    expect(daily.gap).toEqual({
      lastKnownDailyDate: '2026-07-02',
      firstReceivedDate: '2026-12-17',
    });
    expect(logger.events()).toContain('market_data.history.daily_gap');

    provider.weekly = [
      // Week of 29 June: daily closes only before Friday 3, the weekly point stays.
      close('2026-07-03', '602.0000'),
      close('2026-07-10', '605.0000'),
      close('2026-12-11', '688.0000'),
      close('2026-12-18', '999.0000'),
    ];
    const weekly = await importer.importWeeklyHistory(assetId);

    expect(await stored()).toEqual([
      '2026-07-01 600.0000 daily',
      '2026-07-02 601.0000 daily',
      '2026-07-03 602.0000 weekly',
      '2026-07-10 605.0000 weekly',
      '2026-12-11 688.0000 weekly',
      '2026-12-17 692.0000 daily',
      '2026-12-18 693.8600 daily',
    ]);
    expect(weekly).toMatchObject({ inserted: 3, unchanged: 1 });
    expect((await importer.importWeeklyHistory(assetId)).earliestChangedDate).toBeNull();
  });

  it('reports no gap when the sessions overlap the last daily close', async () => {
    provider.daily = [close('2026-12-16', '691.0000'), close('2026-12-17', '692.0000')];
    await importer.importDailyHistory(assetId);

    provider.daily = [close('2026-12-17', '692.0000'), close('2026-12-18', '693.8600')];
    expect((await importer.importDailyHistory(assetId)).gap).toBeNull();
  });
});

describe('abnormal jumps', () => {
  it('reports a simulated 2-for-1 split, strictly above the threshold', async () => {
    provider.weekly = [
      close('2026-11-06', '100.0000'),
      // Exactly 30 %: not reported.
      close('2026-11-13', '70.0000'),
      close('2026-11-20', '72.0000'),
      // 2-for-1 split.
      close('2026-11-27', '36.0000'),
    ];
    const result = await importer.importWeeklyHistory(assetId);

    expect(result.jumps).toEqual([
      {
        date: '2026-11-27',
        close: '36.0000',
        previousDate: '2026-11-20',
        previousClose: '72.0000',
      },
    ]);
    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]?.details).toMatchObject({
      event: 'market_data.price.anomaly',
      assetId,
      date: '2026-11-27',
    });
    // Reported only, never corrected.
    expect(await stored()).toContain('2026-11-27 36.0000 weekly');
  });

  it('finds an old jump when the whole history is scanned, not in a recent import', async () => {
    provider.weekly = [
      close('2016-03-04', '200.0000'),
      close('2016-03-11', '100.0000'),
      close('2016-03-18', '101.0000'),
    ];
    await importer.importWeeklyHistory(assetId);
    logger.warnings.length = 0;

    provider.daily = [close('2026-12-17', '692.0000'), close('2026-12-18', '693.8600')];
    const daily = await importer.importDailyHistory(assetId);
    expect(daily.jumps).toEqual([
      // The pair (2016-03-18, 2026-12-17) ends on a changed date: reported too.
      expect.objectContaining({ date: '2026-12-17', previousDate: '2016-03-18' }),
    ]);

    const all = await detectPriceJumps(test.db, assetId, { threshold: THRESHOLD });
    expect(all.map((jump) => jump.date)).toEqual(['2016-03-11', '2026-12-17']);
  });

  it('stops reporting a jump once the wrong close is corrected', async () => {
    provider.weekly = [
      close('2026-11-06', '100.0000'),
      close('2026-11-13', '10.0000'),
      close('2026-11-20', '101.0000'),
    ];
    expect((await importer.importWeeklyHistory(assetId)).jumps).toHaveLength(2);

    const corrections = new PriceCorrections({ db: test.db, logger, jumpThreshold: THRESHOLD });
    const result = await corrections.record({
      assetId,
      date: '2026-11-13',
      close: '100.5000',
      reason: 'Missing digit in the provider close',
    });

    expect(result.jumps).toEqual([]);
    expect(await detectPriceJumps(test.db, assetId, { threshold: THRESHOLD })).toEqual([]);
  });
});

describe('corrections and imports', () => {
  it('keeps a correction after a new daily import changes the raw close', async () => {
    provider.daily = [close('2026-12-16', '691.0000'), close('2026-12-17', '692.0000')];
    await importer.importDailyHistory(assetId);
    const corrections = new PriceCorrections({ db: test.db, logger, jumpThreshold: THRESHOLD });
    await corrections.record({
      assetId,
      date: '2026-12-16',
      close: '690.5000',
      reason: 'Bad print',
    });

    provider.daily = [close('2026-12-16', '691.2000'), close('2026-12-17', '692.0000')];
    await importer.importDailyHistory(assetId);

    const [corrected] = await readEffectiveHistory(test.db, assetId);
    expect(corrected).toEqual({
      date: '2026-12-16',
      close: '690.5000',
      rawClose: '691.2000',
      granularity: 'daily',
      corrected: true,
    });
  });
});

describe('exact decimals', () => {
  it('stores the closes exactly as the provider wrote them', async () => {
    provider.daily = [
      close('2026-12-15', '707.5400'),
      close('2026-12-16', '0.0001'),
      close('2026-12-17', '123456789012345.123456789'),
      close('2026-12-18', '85.1500'),
    ];
    await importer.importDailyHistory(assetId);

    const rows = await readEffectiveHistory(test.db, assetId);
    expect(rows.map((row) => row.close)).toEqual([
      '707.5400',
      '0.0001',
      '123456789012345.123456789',
      '85.1500',
    ]);
  });
});

describe('refused requests', () => {
  it('writes nothing and passes QuotaExceeded to the caller', async () => {
    provider.daily = [close('2026-12-17', '692.0000')];
    await importer.importDailyHistory(assetId);
    const before = await stored();
    changes = [];

    const quota = new QuotaExceededError('day', 'budget');
    provider.error = quota;
    provider.daily = [close('2026-12-17', '1.0000'), close('2026-12-18', '693.8600')];

    await expect(importer.importDailyHistory(assetId)).rejects.toBe(quota);
    await expect(importer.importWeeklyHistory(assetId)).rejects.toBe(quota);
    expect(await stored()).toEqual(before);
    expect(changes).toEqual([]);
  });

  it('writes nothing when one close is invalid: no partial import', async () => {
    provider.daily = [close('2026-12-17', '692.0000'), close('2026-12-18', '0.0000')];

    await expect(importer.importDailyHistory(assetId)).rejects.toThrow();
    expect(await stored()).toEqual([]);
    expect(changes).toEqual([]);
  });

  it('never calls the provider for an asset whose symbol is to verify', async () => {
    const unresolved = await insertAsset(test.db, {
      ...CW8,
      mic: 'XAMS',
      providerSymbol: 'CW8.AMS',
      providerSymbolStatus: 'to_verify',
    });

    await expect(importer.importDailyHistory(unresolved)).rejects.toBeInstanceOf(
      UnresolvedProviderSymbolError,
    );
    expect(provider.calls).toEqual([]);
    await test.db.delete(assets).where(sql`${assets.id} = ${unresolved}`);
  });
});

describe('foreign keys', () => {
  it('refuses to delete an asset that has prices or corrections', async () => {
    // ON DELETE RESTRICT: PostgreSQL answers restrict_violation (23001).
    const deleteAsset = () => test.db.delete(assets).where(sql`${assets.id} = ${assetId}`);

    provider.daily = [close('2026-12-17', '692.0000')];
    await importer.importDailyHistory(assetId);
    await expect(deleteAsset()).rejects.toMatchObject({
      cause: { code: '23001', constraint: 'asset_prices_asset_id_assets_id_fk' },
    });

    // A correction references the asset too, even once its raw close is gone.
    const corrections = new PriceCorrections({ db: test.db, logger, jumpThreshold: THRESHOLD });
    await corrections.record({
      assetId,
      date: '2026-12-17',
      close: '691.0000',
      reason: 'Bad print',
    });
    await test.db.delete(assetPrices);
    await expect(deleteAsset()).rejects.toMatchObject({
      cause: { code: '23001', constraint: 'asset_price_corrections_asset_id_assets_id_fk' },
    });
  });
});

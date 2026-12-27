// Integration tests: a real PostgreSQL and a real Valkey.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assetPriceCorrections, assetPrices } from '../../db/schema.js';
import type { DecimalString } from '../../providers/market-data-provider.js';
import { insertAsset } from '../../test/assets.js';
import { RecordingLogger } from '../../test/fake-market-data-provider.js';
import { createTestDatabase, type TestDatabase } from '../../test/postgres.js';
import { connectTestValkey, type TestValkey } from '../../test/valkey.js';
import { PriceCorrections } from '../prices/price-corrections.js';
import { QuoteCache } from './quote-cache.js';
import { refreshQuoteOnChange } from './refresh-on-change.js';

const NOW = new Date('2026-12-23T21:05:00.000Z');

let test: TestDatabase;
let valkey: TestValkey;
let assetId: string;
let quotes: QuoteCache;

async function storePrices(
  rows: { date: string; close: string; granularity?: 'daily' | 'weekly' }[],
): Promise<void> {
  await test.db
    .insert(assetPrices)
    .values(rows.map((row) => ({ assetId, granularity: 'daily' as const, ...row })));
}

beforeAll(async () => {
  test = await createTestDatabase();
  valkey = await connectTestValkey();
  assetId = await insertAsset(test.db);
});

afterAll(async () => {
  await valkey.close();
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(assetPriceCorrections);
  await test.db.delete(assetPrices);
  await valkey.redis.del(valkey.keys.quote(assetId));
  quotes = new QuoteCache({ db: test.db, redis: valkey.redis, keys: valkey.keys, now: () => NOW });
});

describe('QuoteCache', () => {
  it('writes the latest close, its date and the exact change', async () => {
    await storePrices([
      { date: '2026-12-21', close: '590.10' },
      { date: '2026-12-22', close: '598.7650' },
      { date: '2026-12-23', close: '601.3000' },
    ]);

    const written = await quotes.refresh(assetId);

    const expected = {
      assetId,
      symbol: 'CW8.PAR',
      currency: 'EUR',
      close: '601.3000',
      asOf: '2026-12-23',
      previousClose: '598.7650',
      previousDate: '2026-12-22',
      change: '2.5350',
      // 2.535 / 598.765 × 100 = 0.42337…, rounded to 4 decimals.
      changePct: '0.4234',
      refreshedAt: NOW.toISOString(),
    };
    expect(written).toEqual(expected);
    expect(await quotes.read(assetId)).toEqual(expected);
  });

  it('writes a negative change with its sign', async () => {
    await storePrices([
      { date: '2026-12-22', close: '100' },
      { date: '2026-12-23', close: '97.5' },
    ]);

    expect(await quotes.refresh(assetId)).toMatchObject({ change: '-2.5', changePct: '-2.5000' });
  });

  it('never compares with a weekly close', async () => {
    await storePrices([
      { date: '2026-12-18', close: '200.00', granularity: 'weekly' },
      { date: '2026-12-23', close: '210.00' },
    ]);

    expect(await quotes.refresh(assetId)).toMatchObject({
      close: '210.00',
      asOf: '2026-12-23',
      previousClose: null,
      previousDate: null,
      change: null,
      changePct: null,
    });
  });

  it('gives the latest weekly close without change when there is no daily close', async () => {
    await storePrices([
      { date: '2026-12-11', close: '190.00', granularity: 'weekly' },
      { date: '2026-12-18', close: '200.00', granularity: 'weekly' },
    ]);

    expect(await quotes.refresh(assetId)).toMatchObject({
      close: '200.00',
      asOf: '2026-12-18',
      change: null,
      changePct: null,
    });
  });

  it('skips a weekly row to reach the previous daily close', async () => {
    // Not stored by the importer (a daily close replaces its ISO week), but the rule holds.
    await storePrices([
      { date: '2026-12-21', close: '100.00' },
      { date: '2026-12-22', close: '150.00', granularity: 'weekly' },
      { date: '2026-12-23', close: '101.00' },
    ]);

    expect(await quotes.refresh(assetId)).toMatchObject({
      previousDate: '2026-12-21',
      change: '1.00',
      changePct: '1.0000',
    });
  });

  it('applies a correction of the previous close too', async () => {
    await storePrices([
      { date: '2026-12-22', close: '9999.00' },
      { date: '2026-12-23', close: '101.00' },
    ]);
    await test.db
      .insert(assetPriceCorrections)
      .values({ assetId, date: '2026-12-22', close: '100.00', reason: 'Bad print' });

    expect(await quotes.refresh(assetId)).toMatchObject({
      previousClose: '100.00',
      change: '1.00',
    });
  });

  it('leaves the change empty with a single close', async () => {
    await storePrices([{ date: '2026-12-23', close: '601.30' }]);

    expect(await quotes.refresh(assetId)).toMatchObject({
      close: '601.30',
      previousClose: null,
      previousDate: null,
      change: null,
      changePct: null,
    });
  });

  it('removes the entry of an asset without any close', async () => {
    await valkey.redis.set(valkey.keys.quote(assetId), '{"stale":true}');

    expect(await quotes.refresh(assetId)).toBeNull();
    expect(await valkey.redis.exists(valkey.keys.quote(assetId))).toBe(0);
  });

  it('reads an unreadable entry as missing', async () => {
    await valkey.redis.set(valkey.keys.quote(assetId), 'not json');

    expect(await quotes.read(assetId)).toBeNull();
  });

  it('follows a manual correction, then its removal', async () => {
    await storePrices([
      { date: '2026-12-22', close: '598.00' },
      { date: '2026-12-23', close: '6013.00' },
    ]);
    await quotes.refresh(assetId);
    const corrections = new PriceCorrections({
      db: test.db,
      logger: new RecordingLogger(),
      jumpThreshold: '0.30' as DecimalString,
      onHistoryChanged: refreshQuoteOnChange(quotes),
    });

    await corrections.record({ assetId, date: '2026-12-23', close: '601.30', reason: 'Bad print' });
    expect(await quotes.read(assetId)).toMatchObject({ close: '601.30', change: '3.30' });

    await corrections.remove({ assetId, date: '2026-12-23' });
    expect((await quotes.read(assetId))?.close).toBe('6013.00');
  });

  it('fills only the missing entries, key by key', async () => {
    await storePrices([
      { date: '2026-12-22', close: '598.00' },
      { date: '2026-12-23', close: '601.30' },
    ]);
    const quote = await quotes.refresh(assetId);
    if (!quote) throw new Error('No quote');
    const other = { ...quote, assetId: '00000000-0000-4000-8000-000000000001' };
    const workerValue = JSON.stringify({ ...quote, close: '999.00' });
    await valkey.redis.set(valkey.keys.quote(assetId), workerValue);

    expect(await quotes.fillMissing([quote, other])).toEqual([other.assetId]);
    expect(await valkey.redis.get(valkey.keys.quote(assetId))).toBe(workerValue);
    expect((await quotes.readMany([assetId, other.assetId])).map((q) => q?.close)).toEqual([
      '999.00',
      '601.30',
    ]);
    await valkey.redis.del(valkey.keys.quote(other.assetId));
  });
});

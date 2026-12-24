// Integration tests: a real PostgreSQL, one ephemeral database for this file.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assetPriceCorrections, assetPrices } from '../../db/schema.js';
import type { DecimalString } from '../../providers/market-data-provider.js';
import { insertAsset } from '../../test/assets.js';
import { RecordingLogger } from '../../test/fake-market-data-provider.js';
import { createTestDatabase, type TestDatabase } from '../../test/postgres.js';
import { readEffectiveHistory } from './effective-history.js';
import { NoRawCloseError } from './errors.js';
import { PriceCorrections } from './price-corrections.js';
import type { HistoryChange } from './types.js';

let test: TestDatabase;
let assetId: string;
let changes: HistoryChange[];
let corrections: PriceCorrections;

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
  await test.db.insert(assetPrices).values([
    { assetId, date: '2026-12-16', close: '691.0000', granularity: 'daily' },
    { assetId, date: '2026-12-17', close: '692.0000', granularity: 'daily' },
  ]);
  changes = [];
  corrections = new PriceCorrections({
    db: test.db,
    logger: new RecordingLogger(),
    jumpThreshold: '0.30' as DecimalString,
    onHistoryChanged: (change) => {
      changes.push(change);
    },
  });
});

const effectiveCloses = async () =>
  (await readEffectiveHistory(test.db, assetId)).map((row) => `${row.date} ${row.close}`);

describe('PriceCorrections.record', () => {
  it('applies a correction over the raw close and signals the change', async () => {
    const result = await corrections.record({
      assetId,
      date: '2026-12-16',
      close: '690.5000',
      reason: 'Bad print',
    });

    expect(result).toMatchObject({ outcome: 'created', closeChanged: true });
    expect(await effectiveCloses()).toEqual(['2026-12-16 690.5000', '2026-12-17 692.0000']);
    expect(changes).toEqual([{ assetId, earliestChangedDate: '2026-12-16' }]);
  });

  it('refuses a correction without a raw close on that date', async () => {
    await expect(
      corrections.record({ assetId, date: '2026-12-18', close: '1.0000', reason: 'No raw close' }),
    ).rejects.toBeInstanceOf(NoRawCloseError);
    expect(await test.db.$count(assetPriceCorrections)).toBe(0);
    expect(changes).toEqual([]);
  });

  it('signals a new close, but neither a replay nor a new reason alone', async () => {
    const input = { assetId, date: '2026-12-16', close: '690.5000', reason: 'Bad print' };
    await corrections.record(input);
    changes = [];

    expect(await corrections.record(input)).toMatchObject({
      outcome: 'unchanged',
      closeChanged: false,
    });
    expect(
      await corrections.record({ ...input, reason: 'Bad print, checked on Euronext' }),
    ).toMatchObject({ outcome: 'updated', closeChanged: false });
    expect(changes).toEqual([]);

    expect(await corrections.record({ ...input, close: '690.6000' })).toMatchObject({
      outcome: 'updated',
      closeChanged: true,
    });
    expect(changes).toEqual([{ assetId, earliestChangedDate: '2026-12-16' }]);
  });

  it('rejects an invalid close, date or reason before touching the database', async () => {
    const valid = { assetId, date: '2026-12-16', close: '690.5000', reason: 'Bad print' };
    for (const invalid of [
      { close: '690,50' },
      { close: '-1' },
      { close: '0.0000' },
      { date: '16/12/2026' },
      { date: '2026-02-30' },
      { reason: '   ' },
    ]) {
      await expect(corrections.record({ ...valid, ...invalid })).rejects.toThrow();
    }
    expect(await test.db.$count(assetPriceCorrections)).toBe(0);
  });
});

describe('PriceCorrections.remove', () => {
  it('restores the raw close and signals the change', async () => {
    await corrections.record({
      assetId,
      date: '2026-12-16',
      close: '690.5000',
      reason: 'Bad print',
    });
    changes = [];

    expect(await corrections.remove({ assetId, date: '2026-12-16' })).toMatchObject({
      outcome: 'removed',
      closeChanged: true,
    });
    expect(await effectiveCloses()).toEqual(['2026-12-16 691.0000', '2026-12-17 692.0000']);
    expect(changes).toEqual([{ assetId, earliestChangedDate: '2026-12-16' }]);
  });

  it('does nothing and signals nothing when there is no correction', async () => {
    expect(await corrections.remove({ assetId, date: '2026-12-16' })).toMatchObject({
      outcome: 'not_found',
      closeChanged: false,
    });
    expect(changes).toEqual([]);
  });
});

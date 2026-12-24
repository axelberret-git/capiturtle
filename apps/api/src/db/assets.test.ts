// Integration tests: a real PostgreSQL, one ephemeral database for this file.
import type { NewAsset } from '@capiturtle/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../test/postgres.js';
import { assets } from './schema.js';
import { insertSeedAssets, seedAssets } from './seeds/assets.js';

const cw8: NewAsset = {
  isin: 'LU1681043599',
  ticker: 'CW8',
  mic: 'XPAR',
  currency: 'EUR',
  name: 'Amundi MSCI World UCITS ETF',
  type: 'etf',
  providerSymbol: 'CW8.PAR',
  providerSymbolStatus: 'resolved',
};

/** The PostgreSQL error behind Drizzle's wrapper: its code and constraint. */
async function databaseError(
  query: Promise<unknown>,
): Promise<{ code?: string; constraint?: string }> {
  try {
    await query;
  } catch (error) {
    const cause = error instanceof Error && error.cause ? error.cause : error;
    if (typeof cause === 'object' && cause !== null)
      return cause as { code?: string; constraint?: string };
  }
  throw new Error('Expected the query to fail');
}

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
});

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(assets);
});

describe('assets table', () => {
  it('stores a valid asset with its generated id and timestamps', async () => {
    const [row] = await test.db.insert(assets).values(cw8).returning();
    expect(row).toMatchObject(cw8);
    expect(row?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(row?.createdAt).toBeInstanceOf(Date);
    expect(row?.updatedAt).toBeInstanceOf(Date);
  });

  it('refuses a second asset with the same ISIN on the same place', async () => {
    await test.db.insert(assets).values(cw8);
    const error = await databaseError(test.db.insert(assets).values({ ...cw8, name: 'Doublon' }));
    expect(error).toMatchObject({ code: '23505', constraint: 'assets_isin_mic_unique' });
  });

  it('accepts the same ISIN on two places', async () => {
    await test.db.insert(assets).values(cw8);
    await test.db.insert(assets).values({
      ...cw8,
      mic: 'XAMS',
      providerSymbol: 'CW8.AMS',
      providerSymbolStatus: 'to_verify',
    });
    expect(await test.db.$count(assets)).toBe(2);
  });

  it('accepts an asset whose symbol is to verify, without symbol', async () => {
    await test.db
      .insert(assets)
      .values({ ...cw8, providerSymbol: null, providerSymbolStatus: 'to_verify' });
    expect(await test.db.$count(assets)).toBe(1);
  });

  it('refuses a resolved asset without symbol', async () => {
    const error = await databaseError(
      test.db.insert(assets).values({ ...cw8, providerSymbol: null }),
    );
    expect(error).toMatchObject({ code: '23514', constraint: 'assets_resolved_has_symbol' });
  });

  it('refuses a malformed ISIN, MIC or currency even without the Zod schemas', async () => {
    const cases = [
      [{ isin: 'lu1681043599' }, 'assets_isin_format'],
      [{ mic: 'xpar' }, 'assets_mic_format'],
      [{ currency: 'EU' }, 'assets_currency_format'],
    ] as const;
    for (const [change, constraint] of cases) {
      const error = await databaseError(test.db.insert(assets).values({ ...cw8, ...change }));
      expect(error).toMatchObject({ code: '23514', constraint });
    }
  });
});

describe('asset seed', () => {
  it('inserts the Euronext Paris ETFs, resolved with a .PAR symbol', async () => {
    expect(await insertSeedAssets(test.db)).toBe(seedAssets().length);
    const rows = await test.db.select().from(assets);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const row of rows) {
      expect(row).toMatchObject({ mic: 'XPAR', currency: 'EUR', type: 'etf' });
      expect(row.providerSymbol).toBe(`${row.ticker}.PAR`);
      expect(row.providerSymbolStatus).toBe('resolved');
    }
  });

  it('runs twice without error nor duplicate', async () => {
    await insertSeedAssets(test.db);
    expect(await insertSeedAssets(test.db)).toBe(0);
    expect(await test.db.$count(assets)).toBe(seedAssets().length);
  });
});

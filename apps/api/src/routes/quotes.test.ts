// Integration tests of GET /quotes: a real PostgreSQL and a real Valkey.
// No market data provider anywhere: the API has none.
import { quotesResponseSchema, type Quote } from '@capiturtle/shared';
import type { Redis } from 'ioredis';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import { buildApp } from '../app.js';
import { assetPriceCorrections, assetPrices, assets } from '../db/schema.js';
import { connectApiValkey } from '../lib/api-valkey.js';
import { PendingRequestStore } from '../lib/market-data-budget/pending-request-store.js';
import { PriceCorrections } from '../modules/prices/price-corrections.js';
import { QuoteCache } from '../modules/quotes/quote-cache.js';
import { QuoteReader } from '../modules/quotes/quote-reader.js';
import { refreshQuoteOnChange } from '../modules/quotes/refresh-on-change.js';
import type { DecimalString } from '../providers/market-data-provider.js';
import { CW8, insertAsset } from '../test/assets.js';
import { RecordingLogger } from '../test/fake-market-data-provider.js';
import { createTestDatabase, type TestDatabase } from '../test/postgres.js';
import { connectTestValkey, type TestValkey } from '../test/valkey.js';

const EWLD = { ...CW8, isin: 'FR0011869353', ticker: 'EWLD', providerSymbol: 'EWLD.PAR' };
const ESE = { ...CW8, isin: 'FR0011550185', ticker: 'ESE', providerSymbol: 'ESE.PAR' };
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const NOW = new Date('2026-12-27T10:00:00.000Z');

let test: TestDatabase;
let valkey: TestValkey;
let store: PendingRequestStore;
let cache: QuoteCache;
type LogFn = (details: object, message: string) => void;
let logger: { info: Mock<LogFn>; warn: Mock<LogFn> };
let fetchSpy: ReturnType<typeof vi.spyOn>;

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
  await valkey.redis.del(valkey.keys.pendingRequests);
  const quotes = await valkey.redis.keys(valkey.keys.quote('*'));
  if (quotes.length > 0) await valkey.redis.del(...quotes);
  store = new PendingRequestStore(valkey.redis, valkey.keys);
  cache = new QuoteCache({ db: test.db, redis: valkey.redis, keys: valkey.keys, now: () => NOW });
  logger = { info: vi.fn<LogFn>(), warn: vi.fn<LogFn>() };
  fetchSpy = vi.spyOn(globalThis, 'fetch');
});

afterEach(() => {
  // Whatever the test did, the API never reached out to anyone.
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

function app(reader?: QuoteReader) {
  return buildApp(
    {},
    {
      quotes: {
        reader: reader ?? new QuoteReader({ db: test.db, cache, store, logger, now: () => NOW }),
      },
    },
  );
}

async function getQuotes(ids: string[], reader?: QuoteReader): Promise<Quote[]> {
  const server = app(reader);
  const response = await server.inject({ method: 'GET', url: `/quotes?assetIds=${ids.join(',')}` });
  await server.close();
  expect(response.statusCode).toBe(200);
  return quotesResponseSchema.parse(response.json()).quotes;
}

async function storePrices(
  assetId: string,
  rows: { date: string; close: string; granularity?: 'daily' | 'weekly' }[],
): Promise<void> {
  await test.db
    .insert(assetPrices)
    .values(rows.map((row) => ({ assetId, granularity: 'daily' as const, ...row })));
}

const TWO_SESSIONS = [
  { date: '2026-12-23', close: '712.73' },
  { date: '2026-12-24', close: '717.21' },
];

describe('GET /quotes', () => {
  it('serves the Valkey entry', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, TWO_SESSIONS);
    await cache.refresh(cw8);
    // Gone from the database: the answer can only come from Valkey.
    await test.db.delete(assetPrices);

    expect(await getQuotes([cw8])).toEqual([
      { assetId: cw8, price: '717.21', change: '4.48', changePct: '0.6286', asOf: '2026-12-24' },
    ]);
  });

  it('falls back on the database, then fills the missing Valkey entry', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, TWO_SESSIONS);

    expect(await getQuotes([cw8])).toEqual([
      { assetId: cw8, price: '717.21', change: '4.48', changePct: '0.6286', asOf: '2026-12-24' },
    ]);
    expect(await cache.read(cw8)).toMatchObject({
      close: '717.21',
      asOf: '2026-12-24',
      refreshedAt: NOW.toISOString(),
    });
    expect(await store.list()).toEqual([]);
    expect(await valkey.redis.ttl(valkey.keys.quote(cw8))).toBe(-1);
  });

  it('mixes both sources in one call, in the order asked, without unknown ids', async () => {
    const cw8 = await insertAsset(test.db);
    const ewld = await insertAsset(test.db, EWLD);
    await storePrices(cw8, TWO_SESSIONS);
    await storePrices(ewld, [{ date: '2026-12-24', close: '33.10' }]);
    await cache.refresh(cw8);

    const quotes = await getQuotes([ewld, UNKNOWN, cw8]);

    expect(quotes.map((quote) => [quote.assetId, quote.price])).toEqual([
      [ewld, '33.10'],
      [cw8, '717.21'],
    ]);
  });

  it('answers nulls for an asset without any close, and queues its history once', async () => {
    const ese = await insertAsset(test.db, ESE);

    const answers = await Promise.all([getQuotes([ese]), getQuotes([ese]), getQuotes([ese])]);

    for (const quotes of answers) {
      expect(quotes).toEqual([
        { assetId: ese, price: null, change: null, changePct: null, asOf: null },
      ]);
    }
    expect(await store.list()).toEqual([
      {
        kind: 'weekly-history',
        symbol: 'ESE.PAR',
        priority: 'new-asset-history',
        firstQueuedAt: NOW.toISOString(),
      },
    ]);
  });

  it('never overwrites a pending request the daily job wrote', async () => {
    const ese = await insertAsset(test.db, ESE);
    const queuedYesterday = {
      kind: 'weekly-history' as const,
      symbol: 'ESE.PAR',
      priority: 'new-asset-history' as const,
      firstQueuedAt: '2026-12-26T21:00:00.000Z',
    };
    await store.save([queuedYesterday]);

    await getQuotes([ese]);

    expect(await store.list()).toEqual([queuedYesterday]);
  });

  it('queues nothing for an asset whose symbol is to verify', async () => {
    const asset = await insertAsset(test.db, {
      ...ESE,
      providerSymbol: null,
      providerSymbolStatus: 'to_verify',
    });

    expect(await getQuotes([asset])).toEqual([
      { assetId: asset, price: null, change: null, changePct: null, asOf: null },
    ]);
    expect(await store.list()).toEqual([]);
  });

  it('queues nothing for a symbol to verify, even when one is stored', async () => {
    const asset = await insertAsset(test.db, { ...ESE, providerSymbolStatus: 'to_verify' });

    expect((await getQuotes([asset]))[0]?.price).toBeNull();
    expect(await store.list()).toEqual([]);
  });

  it('leaves the change null when the latest close is weekly', async () => {
    const cw8 = await insertAsset(test.db);
    // Daily closes stopped in June, the weekly replay brought later weeks.
    await storePrices(cw8, [
      { date: '2026-06-01', close: '600.00' },
      { date: '2026-12-18', close: '710.00', granularity: 'weekly' },
    ]);

    expect(await getQuotes([cw8])).toEqual([
      { assetId: cw8, price: '710.00', change: null, changePct: null, asOf: '2026-12-18' },
    ]);
  });

  it('leaves the change null with a single daily close', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, [{ date: '2026-12-24', close: '717.21' }]);

    expect(await getQuotes([cw8])).toEqual([
      { assetId: cw8, price: '717.21', change: null, changePct: null, asOf: '2026-12-24' },
    ]);
  });

  it('leaves the change null with weekly closes only', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, [
      { date: '2026-12-11', close: '700.00', granularity: 'weekly' },
      { date: '2026-12-18', close: '710.00', granularity: 'weekly' },
    ]);

    expect(await getQuotes([cw8])).toEqual([
      { assetId: cw8, price: '710.00', change: null, changePct: null, asOf: '2026-12-18' },
    ]);
  });

  it('treats an unreadable Valkey entry as missing', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, TWO_SESSIONS);
    await valkey.redis.set(valkey.keys.quote(cw8), 'not json');

    expect((await getQuotes([cw8]))[0]?.price).toBe('717.21');
  });

  it('never overwrites a value the worker wrote meanwhile', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, TWO_SESSIONS);
    const workerValue = JSON.stringify({ written: 'by the worker' });
    // The worker writes between the API's read (a miss) and its write-back.
    const racing = {
      readMany: async (ids: readonly string[]) => {
        const read = await cache.readMany(ids);
        await valkey.redis.set(valkey.keys.quote(cw8), workerValue);
        return read;
      },
      fillMissing: (quotes: Parameters<QuoteCache['fillMissing']>[0]) => cache.fillMissing(quotes),
    };
    const reader = new QuoteReader({ db: test.db, cache: racing, store, logger, now: () => NOW });

    expect((await getQuotes([cw8], reader))[0]?.price).toBe('717.21');
    expect(await valkey.redis.get(valkey.keys.quote(cw8))).toBe(workerValue);
  });

  it('serves a manual correction', async () => {
    const cw8 = await insertAsset(test.db);
    await storePrices(cw8, TWO_SESSIONS);
    await getQuotes([cw8]);
    const corrections = new PriceCorrections({
      db: test.db,
      logger: new RecordingLogger(),
      jumpThreshold: '0.30' as DecimalString,
      onHistoryChanged: refreshQuoteOnChange(cache),
    });

    await corrections.record({
      assetId: cw8,
      date: '2026-12-24',
      close: '713.73',
      reason: 'Bad print',
    });

    expect(await getQuotes([cw8])).toEqual([
      { assetId: cw8, price: '713.73', change: '1.00', changePct: '0.1403', asOf: '2026-12-24' },
    ]);
  });

  describe('when Valkey is unavailable', () => {
    let down: Redis;

    beforeAll(() => {
      // Nothing listens on port 1: every command fails at once.
      down = connectApiValkey('redis://127.0.0.1:1', {
        info: () => undefined,
        warn: () => undefined,
      });
    });

    afterAll(() => {
      down.disconnect();
    });

    it('serves the database, without any error', async () => {
      const cw8 = await insertAsset(test.db);
      const ese = await insertAsset(test.db, ESE);
      await storePrices(cw8, TWO_SESSIONS);
      const reader = new QuoteReader({
        db: test.db,
        cache: new QuoteCache({ db: test.db, redis: down, keys: valkey.keys }),
        store: new PendingRequestStore(down, valkey.keys),
        logger,
      });

      const started = Date.now();
      const quotes = await getQuotes([cw8, ese], reader);

      expect(Date.now() - started).toBeLessThan(1_000);
      expect(quotes.map((quote) => quote.price)).toEqual(['717.21', null]);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'market_data.quotes.cache_unavailable',
          operation: 'read',
        }),
        expect.any(String),
      );
      // No write-back attempt after a failed read.
      expect(logger.warn).toHaveBeenCalledTimes(1);

      // An outage logs once a minute, not once per request.
      await getQuotes([cw8], reader);
      await getQuotes([cw8], reader);
      expect(logger.warn).toHaveBeenCalledTimes(1);
    });
  });

  describe('rejects', () => {
    it.each([
      ['a malformed id', '/quotes?assetIds=not-a-uuid'],
      ['an empty list', '/quotes?assetIds='],
      ['a missing parameter', '/quotes'],
      [
        'more than 50 ids',
        `/quotes?assetIds=${Array.from({ length: 51 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`).join(',')}`,
      ],
    ])('%s with a 400', async (_, url) => {
      const server = app();
      const response = await server.inject({ method: 'GET', url });
      await server.close();
      expect(response.statusCode).toBe(400);
    });
  });
});

describe('GET /openapi.json', () => {
  it('documents /quotes from the shared schemas', async () => {
    const server = buildApp({}, { openapi: true, quotes: { reader: { read: async () => [] } } });
    const response = await server.inject({ method: 'GET', url: '/openapi.json' });
    await server.close();

    expect(response.statusCode).toBe(200);
    const document = response.json<{
      paths: Record<string, { get?: { parameters?: { name: string; in: string }[] } }>;
    }>();
    expect(document.paths['/quotes']?.get?.parameters).toEqual([
      expect.objectContaining({ name: 'assetIds', in: 'query' }),
    ]);
    expect(document.paths['/openapi.json']).toBeUndefined();
  });

  it('is not served unless enabled', async () => {
    const server = buildApp({}, { quotes: { reader: { read: async () => [] } } });
    const response = await server.inject({ method: 'GET', url: '/openapi.json' });
    await server.close();

    expect(response.statusCode).toBe(404);
  });
});

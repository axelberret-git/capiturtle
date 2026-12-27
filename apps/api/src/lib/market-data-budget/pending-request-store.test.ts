import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectTestValkey, type TestValkey } from '../../test/valkey.js';
import { PendingRequestStore } from './pending-request-store.js';
import type { MarketDataRequest } from './request-plan.js';

// Integration tests: a real Valkey.
let valkey: TestValkey;
let store: PendingRequestStore;

beforeAll(async () => {
  valkey = await connectTestValkey();
});
afterAll(async () => {
  await valkey.close();
});
beforeEach(async () => {
  await valkey.redis.del(valkey.keys.pendingRequests);
  store = new PendingRequestStore(valkey.redis, valkey.keys);
});

const weekly = (firstQueuedAt: string): MarketDataRequest => ({
  kind: 'weekly-history',
  symbol: 'ESE.PAR',
  priority: 'new-asset-history',
  firstQueuedAt,
});

describe('PendingRequestStore.addIfAbsent', () => {
  it('adds a request once, however many concurrent calls', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => store.addIfAbsent(weekly('2026-12-27T10:00:00.000Z'))),
    );

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await store.list()).toEqual([weekly('2026-12-27T10:00:00.000Z')]);
  });

  it('never overwrites a pending request', async () => {
    await store.save([weekly('2026-12-26T21:00:00.000Z')]);

    expect(await store.addIfAbsent(weekly('2026-12-27T10:00:00.000Z'))).toBe(false);
    expect(await store.list()).toEqual([weekly('2026-12-26T21:00:00.000Z')]);
  });
});

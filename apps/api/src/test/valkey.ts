import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { marketDataKeys, type MarketDataKeys } from '../lib/market-data-budget/keys.js';

export interface TestValkey {
  redis: Redis;
  /** Keys under a prefix unique to this test file: tests never share state. */
  keys: MarketDataKeys;
  /** Deletes this file's keys and closes the connection. */
  close(): Promise<void>;
}

/**
 * Connects to a real Valkey: VALKEY_URL, or the dev compose default. Fails
 * loudly rather than skipping, so a missing Valkey never hides a failure.
 */
export async function connectTestValkey(): Promise<TestValkey> {
  const url = process.env.VALKEY_URL ?? 'redis://localhost:6379';
  const redis = new Redis(url, {
    lazyConnect: true,
    connectTimeout: 2_000,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  try {
    await redis.connect();
    await redis.ping();
  } catch {
    redis.disconnect();
    throw new Error(
      `Valkey is unreachable at ${url}. Start it with: docker compose -f infra/docker-compose.dev.yml up -d --wait`,
    );
  }

  const prefix = `test:${randomUUID()}:`;
  return {
    redis,
    keys: marketDataKeys(prefix),
    async close() {
      const leftovers = await redis.keys(`${prefix}*`);
      if (leftovers.length > 0) await redis.del(...leftovers);
      await redis.quit();
    },
  };
}

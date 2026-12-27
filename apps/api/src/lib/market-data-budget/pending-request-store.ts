import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { MarketDataKeys } from './keys.js';
import {
  REQUEST_PRIORITIES,
  mergeRequests,
  requestId,
  type MarketDataRequest,
} from './request-plan.js';

const storedRequest = z.object({
  kind: z.enum(['daily-history', 'weekly-history']),
  symbol: z.string().min(1),
  priority: z.enum(REQUEST_PRIORITIES),
  firstQueuedAt: z.iso.datetime(),
});

/**
 * Requests not sent yet, kept in Valkey until they succeed: a request over
 * budget, or interrupted by a crash, is sent on a later day, never dropped.
 *
 * `save` is read-modify-write: only one scheduler run at a time (the daily
 * job, CAP-27) may call it. Any other writer (the API, CAP-29) uses
 * `addIfAbsent`, a single atomic command.
 */
export class PendingRequestStore {
  readonly #redis: Redis;
  readonly #key: string;

  constructor(redis: Redis, keys: MarketDataKeys) {
    this.#redis = redis;
    this.#key = keys.pendingRequests;
  }

  async list(): Promise<MarketDataRequest[]> {
    const raw = await this.#redis.hgetall(this.#key);
    const requests: MarketDataRequest[] = [];
    for (const value of Object.values(raw)) {
      const parsed = storedRequest.safeParse(safeJson(value));
      // An unreadable entry is skipped: the daily job will queue that asset again.
      if (parsed.success) requests.push(parsed.data);
    }
    return requests;
  }

  /** Adds or updates requests, keeping the best priority and the oldest queue date. */
  async save(requests: readonly MarketDataRequest[]): Promise<void> {
    if (requests.length === 0) return;
    const merged = mergeRequests(await this.list(), [...requests]);
    const fields = merged.flatMap((request) => [requestId(request), JSON.stringify(request)]);
    await this.#redis.hset(this.#key, ...fields);
  }

  /**
   * Adds a request unless one with the same id is already pending: HSETNX,
   * atomic. Never overwrites nor resurrects what the daily job wrote or
   * removed meanwhile; however often it is called, one entry. Returns
   * whether the request was added.
   */
  async addIfAbsent(request: MarketDataRequest): Promise<boolean> {
    const added = await this.#redis.hsetnx(this.#key, requestId(request), JSON.stringify(request));
    return added === 1;
  }

  /** Forgets a request once the provider answered it. */
  async remove(request: Pick<MarketDataRequest, 'kind' | 'symbol'>): Promise<void> {
    await this.#redis.hdel(this.#key, requestId(request));
  }
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

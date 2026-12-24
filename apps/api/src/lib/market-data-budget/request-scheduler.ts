import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { MarketDataKeys } from './keys.js';
import type { PendingRequestStore } from './pending-request-store.js';
import {
  mergeRequests,
  planRequests,
  type MarketDataRequest,
  type RequestPlan,
} from './request-plan.js';
import type { BudgetUsage } from './valkey-budget-tracker.js';

/** Pino-compatible: Fastify's and the worker's loggers both fit. */
export interface WarnLogger {
  warn(details: object, message: string): void;
}

export interface OverloadAlert {
  /** Distinct requests wanted for the quota day. */
  demand: number;
  dailyLimit: number;
  detectedAt: string;
}

const overloadAlert = z.object({
  demand: z.number().int(),
  dailyLimit: z.number().int(),
  detectedAt: z.iso.datetime(),
});

const OVERLOAD_TTL_S = 2 * 24 * 60 * 60;

export interface RequestSchedulerOptions {
  redis: Redis;
  keys: MarketDataKeys;
  store: PendingRequestStore;
  budget: { getUsage(): Promise<BudgetUsage> };
  dailyLimit: number;
  logger: WarnLogger;
  now?: () => Date;
}

export interface PreparedRun extends RequestPlan {
  demand: number;
  overBudget: boolean;
}

/**
 * Prepares a run of the daily job (CAP-27): merges today's requests with those
 * postponed earlier, keeps them all pending until they succeed, and orders
 * them by priority within today's remaining budget.
 */
export class RequestScheduler {
  readonly #redis: Redis;
  readonly #overloadKey: string;
  readonly #store: PendingRequestStore;
  readonly #budget: { getUsage(): Promise<BudgetUsage> };
  readonly #dailyLimit: number;
  readonly #logger: WarnLogger;
  readonly #now: () => Date;

  constructor(options: RequestSchedulerOptions) {
    this.#redis = options.redis;
    this.#overloadKey = options.keys.overload;
    this.#store = options.store;
    this.#budget = options.budget;
    this.#dailyLimit = options.dailyLimit;
    this.#logger = options.logger;
    this.#now = options.now ?? (() => new Date());
  }

  async prepare(todaysRequests: readonly MarketDataRequest[]): Promise<PreparedRun> {
    const all = mergeRequests(await this.#store.list(), [...todaysRequests]);
    // Saved before anything is sent: a crash mid-run loses nothing.
    await this.#store.save(all);

    const usage = await this.#budget.getUsage();
    const plan = planRequests(all, usage.daily.remaining);
    const demand = all.length;
    const overBudget = demand > this.#dailyLimit;

    if (overBudget) {
      const alert: OverloadAlert = {
        demand,
        dailyLimit: this.#dailyLimit,
        detectedAt: this.#now().toISOString(),
      };
      this.#logger.warn(
        { event: 'market_data.budget.over_daily_limit', ...alert, deferred: plan.deferred.length },
        'Market data requests exceed the daily budget: some refreshes are postponed',
      );
      await this.#redis.set(this.#overloadKey, JSON.stringify(alert), 'EX', OVERLOAD_TTL_S);
    } else {
      await this.#redis.del(this.#overloadKey);
    }

    return { ...plan, demand, overBudget };
  }

  /** The provider answered: the request leaves the pending list. */
  async complete(request: MarketDataRequest): Promise<void> {
    await this.#store.remove(request);
  }

  /** Last over-budget alert still in force, or null. */
  async readOverload(): Promise<OverloadAlert | null> {
    const raw = await this.#redis.get(this.#overloadKey);
    if (raw === null) return null;
    try {
      const parsed = overloadAlert.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}

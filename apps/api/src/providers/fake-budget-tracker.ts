import type { BudgetDecision, BudgetTracker, QuotaScope } from './budget-tracker.js';

export interface FakeBudgetTrackerOptions {
  /** Requests allowed before refusing. Unlimited by default. */
  limit?: number;
  /** Scope reported once the limit is reached. Defaults to "day". */
  exhaustedScope?: QuotaScope;
}

/**
 * In-memory budget, a placeholder until the Valkey token bucket and daily
 * counter (CAP-26). Not shared between processes: never use it in production.
 */
export class FakeBudgetTracker implements BudgetTracker {
  consumed = 0;
  readonly #limit: number;
  readonly #exhaustedScope: QuotaScope;

  constructor(options: FakeBudgetTrackerOptions = {}) {
    this.#limit = options.limit ?? Number.POSITIVE_INFINITY;
    this.#exhaustedScope = options.exhaustedScope ?? 'day';
  }

  tryConsume(cost: number): Promise<BudgetDecision> {
    if (this.consumed + cost > this.#limit) {
      return Promise.resolve({ allowed: false, scope: this.#exhaustedScope });
    }
    this.consumed += cost;
    return Promise.resolve({ allowed: true });
  }
}

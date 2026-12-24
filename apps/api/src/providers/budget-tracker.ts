/**
 * Request budget of the market data provider (ADR 0002).
 *
 * A "minute" refusal clears within seconds; a "day" refusal means the request
 * must be postponed to the next day. The worker relies on this distinction.
 */
export type QuotaScope = 'minute' | 'day';

export type BudgetDecision =
  | { allowed: true }
  /** `retryAfterMs`: how long to wait before the minute budget allows a request again. */
  | { allowed: false; scope: 'minute'; retryAfterMs?: number }
  | { allowed: false; scope: 'day' };

export interface BudgetTracker {
  /** Consumes `cost` requests if the budget allows it. Called before every HTTP attempt. */
  tryConsume(cost: number): Promise<BudgetDecision>;
}

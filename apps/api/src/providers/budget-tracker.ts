/**
 * Request budget of the market data provider (ADR 0002).
 *
 * A "minute" refusal clears within seconds; a "day" refusal means the request
 * must be postponed to the next day. The worker relies on this distinction.
 */
export type QuotaScope = 'minute' | 'day';

export type BudgetDecision = { allowed: true } | { allowed: false; scope: QuotaScope };

export interface BudgetTracker {
  /** Consumes `cost` requests if the budget allows it. Called before every HTTP attempt. */
  tryConsume(cost: number): Promise<BudgetDecision>;
}

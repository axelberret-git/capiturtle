import type { PendingRequestStore } from './pending-request-store.js';
import { REQUEST_PRIORITIES, type RequestPriority } from './request-plan.js';
import type { OverloadAlert, RequestScheduler } from './request-scheduler.js';
import type { BudgetUsage, ValkeyBudgetTracker } from './valkey-budget-tracker.js';

export interface BudgetReport extends BudgetUsage {
  quotaReset: { time: string; timeZone: string };
  pending: { total: number; byPriority: Record<RequestPriority, number> };
  /** Set while the distinct requests wanted exceed the daily limit. */
  overload: OverloadAlert | null;
}

export interface BudgetReportSources {
  tracker: Pick<ValkeyBudgetTracker, 'getUsage'>;
  store: Pick<PendingRequestStore, 'list'>;
  scheduler: Pick<RequestScheduler, 'readOverload'>;
  quotaReset: { time: string; timeZone: string };
}

/** Read-only view of the budget: reads Valkey, never calls the provider. */
export async function readBudgetReport(sources: BudgetReportSources): Promise<BudgetReport> {
  const [usage, pending, overload] = await Promise.all([
    sources.tracker.getUsage(),
    sources.store.list(),
    sources.scheduler.readOverload(),
  ]);
  const byPriority = Object.fromEntries(
    REQUEST_PRIORITIES.map((priority) => [priority, 0]),
  ) as Record<RequestPriority, number>;
  for (const request of pending) byPriority[request.priority] += 1;

  return {
    ...usage,
    quotaReset: sources.quotaReset,
    pending: { total: pending.length, byPriority },
    overload,
  };
}

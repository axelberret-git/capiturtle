/**
 * Which provider requests to send today, and which to postpone (ADR 0002).
 * Pure functions: no I/O, no clock.
 */

/** Highest priority first. */
export const REQUEST_PRIORITIES = [
  /** 1. Daily closes of the assets someone holds. */
  'held-close',
  /** 2. Weekly history of the assets new to the platform. */
  'new-asset-history',
  /** 3. Daily closes of the assets that are only on a watchlist. */
  'watchlist-close',
] as const;

export type RequestPriority = (typeof REQUEST_PRIORITIES)[number];

export type MarketDataRequestKind = 'daily-history' | 'weekly-history';

export interface MarketDataRequest {
  kind: MarketDataRequestKind;
  /** Provider symbol, e.g. CW8.PAR. */
  symbol: string;
  priority: RequestPriority;
  /** ISO timestamp of the first time this request was queued. Older first within a priority. */
  firstQueuedAt: string;
}

export interface RequestPlan {
  /** To send now, in this order. */
  scheduled: MarketDataRequest[];
  /** Over today's budget: kept for the next quota day, never dropped. */
  deferred: MarketDataRequest[];
}

/** One request per kind and symbol: the same asset asked twice costs one request. */
export function requestId(request: Pick<MarketDataRequest, 'kind' | 'symbol'>): string {
  return `${request.kind}:${request.symbol}`;
}

const rank = (priority: RequestPriority) => REQUEST_PRIORITIES.indexOf(priority);

/** Higher priority first, then the oldest, then by id so the order is stable. */
export function compareRequests(a: MarketDataRequest, b: MarketDataRequest): number {
  return (
    rank(a.priority) - rank(b.priority) ||
    a.firstQueuedAt.localeCompare(b.firstQueuedAt) ||
    requestId(a).localeCompare(requestId(b))
  );
}

/**
 * Merges request lists, one entry per id. A duplicate keeps the highest
 * priority and the earliest queue date, so a postponed request never loses
 * its place.
 */
export function mergeRequests(...lists: readonly MarketDataRequest[][]): MarketDataRequest[] {
  const byId = new Map<string, MarketDataRequest>();
  for (const request of lists.flat()) {
    const id = requestId(request);
    const existing = byId.get(id);
    if (!existing) {
      byId.set(id, { ...request });
      continue;
    }
    byId.set(id, {
      ...existing,
      priority:
        rank(request.priority) < rank(existing.priority) ? request.priority : existing.priority,
      firstQueuedAt:
        request.firstQueuedAt < existing.firstQueuedAt
          ? request.firstQueuedAt
          : existing.firstQueuedAt,
    });
  }
  return [...byId.values()];
}

/** Each request costs one provider call: the first `available` ones are sent, the rest wait. */
export function planRequests(
  requests: readonly MarketDataRequest[],
  available: number,
): RequestPlan {
  const ordered = mergeRequests([...requests]).sort(compareRequests);
  const budget = Math.max(0, Math.floor(available));
  return { scheduled: ordered.slice(0, budget), deferred: ordered.slice(budget) };
}

import { describe, expect, it } from 'vitest';
import {
  mergeRequests,
  planRequests,
  requestId,
  type MarketDataRequest,
  type RequestPriority,
} from './request-plan.js';

function request(
  symbol: string,
  priority: RequestPriority,
  firstQueuedAt = '2026-12-24T17:30:00.000Z',
  kind: MarketDataRequest['kind'] = 'daily-history',
): MarketDataRequest {
  return { kind, symbol, priority, firstQueuedAt };
}

const symbols = (requests: MarketDataRequest[]) => requests.map((r) => r.symbol);

describe('planRequests', () => {
  it('serves held assets, then new assets history, then watchlist', () => {
    const plan = planRequests(
      [
        request('WATCH.PAR', 'watchlist-close'),
        request('NEW.PAR', 'new-asset-history', undefined, 'weekly-history'),
        request('HELD.PAR', 'held-close'),
      ],
      10,
    );
    expect(symbols(plan.scheduled)).toEqual(['HELD.PAR', 'NEW.PAR', 'WATCH.PAR']);
    expect(plan.deferred).toEqual([]);
  });

  it('postpones what exceeds the budget, lowest priority first', () => {
    const plan = planRequests(
      [
        request('W1.PAR', 'watchlist-close'),
        request('H1.PAR', 'held-close'),
        request('N1.PAR', 'new-asset-history'),
        request('H2.PAR', 'held-close'),
      ],
      2,
    );
    expect(symbols(plan.scheduled)).toEqual(['H1.PAR', 'H2.PAR']);
    expect(symbols(plan.deferred)).toEqual(['N1.PAR', 'W1.PAR']);
  });

  it('serves the oldest request first within a priority', () => {
    const plan = planRequests(
      [
        request('TODAY.PAR', 'held-close', '2026-12-24T17:30:00.000Z'),
        request('YESTERDAY.PAR', 'held-close', '2026-12-23T17:30:00.000Z'),
      ],
      1,
    );
    expect(symbols(plan.scheduled)).toEqual(['YESTERDAY.PAR']);
  });

  it('never lets an old low-priority request overtake a higher priority', () => {
    const plan = planRequests(
      [
        request('OLD-WATCH.PAR', 'watchlist-close', '2026-12-01T17:30:00.000Z'),
        request('HELD.PAR', 'held-close', '2026-12-24T17:30:00.000Z'),
      ],
      1,
    );
    expect(symbols(plan.scheduled)).toEqual(['HELD.PAR']);
  });

  it('defers everything when no budget is left, and drops nothing', () => {
    const requests = [request('A.PAR', 'held-close'), request('B.PAR', 'watchlist-close')];
    const plan = planRequests(requests, 0);
    expect(plan.scheduled).toEqual([]);
    expect(plan.deferred).toHaveLength(2);
  });

  it('treats a negative remaining budget as zero', () => {
    expect(planRequests([request('A.PAR', 'held-close')], -3).scheduled).toEqual([]);
  });

  it('counts the same request once', () => {
    const plan = planRequests(
      [request('A.PAR', 'watchlist-close'), request('A.PAR', 'held-close')],
      5,
    );
    expect(plan.scheduled).toEqual([request('A.PAR', 'held-close')]);
  });
});

describe('mergeRequests', () => {
  it('keeps the highest priority and the oldest queue date of duplicates', () => {
    const merged = mergeRequests(
      [request('A.PAR', 'watchlist-close', '2026-12-20T17:30:00.000Z')],
      [request('A.PAR', 'held-close', '2026-12-24T17:30:00.000Z')],
    );
    expect(merged).toEqual([request('A.PAR', 'held-close', '2026-12-20T17:30:00.000Z')]);
  });

  it('keeps daily and weekly requests of one symbol apart', () => {
    const merged = mergeRequests([
      request('A.PAR', 'held-close', undefined, 'daily-history'),
      request('A.PAR', 'new-asset-history', undefined, 'weekly-history'),
    ]);
    expect(merged.map(requestId)).toEqual(['daily-history:A.PAR', 'weekly-history:A.PAR']);
  });
});

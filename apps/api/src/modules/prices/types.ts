import type { Database } from '../../db/client.js';

/** The database or a transaction opened on it. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

/** Structured logger, as Fastify's and the worker's. */
export interface PriceLogger {
  warn(details: Record<string, unknown>, message: string): void;
}

/**
 * The effective closes of an asset changed from `earliestChangedDate` on:
 * every valuation from that date must be recomputed (CAP-44). Called after
 * the commit, never for a change of granularity alone.
 */
export interface HistoryChange {
  assetId: string;
  earliestChangedDate: string;
}

export type HistoryChangeListener = (change: HistoryChange) => void | Promise<void>;

/** Smallest YYYY-MM-DD date of a list, or null. ISO dates sort as strings. */
export function earliestDate(dates: Iterable<string>): string | null {
  let earliest: string | null = null;
  for (const date of dates) {
    if (earliest === null || date < earliest) earliest = date;
  }
  return earliest;
}

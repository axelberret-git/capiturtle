import type { HistoryChangeListener } from '../prices/types.js';
import type { QuoteCache } from './quote-cache.js';

/**
 * A history listener that rewrites the asset's Valkey quote, then calls the
 * next listener if any. Used where history changes outside of the worker's
 * imports, e.g. a manual price correction.
 */
export function refreshQuoteOnChange(
  quotes: QuoteCache,
  next?: HistoryChangeListener,
): HistoryChangeListener {
  return async (change) => {
    await quotes.refresh(change.assetId);
    await next?.(change);
  };
}

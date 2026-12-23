import type { QuotaScope } from '../budget-tracker.js';

/**
 * Classification of the "Information" / "Note" texts Alpha Vantage returns
 * with HTTP 200. The same field reports quotas and premium features, so the
 * distinction rests on the wording. Any unknown wording is a restriction.
 */
export type NoticeKind =
  { kind: 'quota'; scope: QuotaScope } | { kind: 'premium' } | { kind: 'unknown' };

// Burst limits clear within seconds ("1 request per second", "5 calls per minute").
const MINUTE_QUOTA = /per (second|minute)|spreading out|call frequency/i;
// "Our standard API rate limit is 25 requests per day."
const DAY_QUOTA = /per day|daily rate limit/i;
// "This is a premium endpoint", "... is a premium feature for ..."
const PREMIUM = /premium (endpoint|feature)/i;

export function classifyNotice(text: string): NoticeKind {
  // Order matters: quota messages also advertise the "premium plans".
  if (MINUTE_QUOTA.test(text)) return { kind: 'quota', scope: 'minute' };
  if (DAY_QUOTA.test(text)) return { kind: 'quota', scope: 'day' };
  if (PREMIUM.test(text)) return { kind: 'premium' };
  return { kind: 'unknown' };
}

/** "Error Message" about the key itself, not about the symbol. */
export function isApiKeyError(text: string): boolean {
  return /apikey|api key/i.test(text);
}

const MAX_DETAIL_LENGTH = 200;

/**
 * Makes a provider text safe for an error message: the daily quota notice
 * quotes the API key ("We have detected your API key as XXXX").
 */
export function sanitizeProviderText(text: string, apiKey: string): string {
  const withoutKey = text
    .split(apiKey)
    .join('[redacted]')
    .replace(/(api key as )\S+/gi, '$1[redacted]');
  return withoutKey.length > MAX_DETAIL_LENGTH
    ? `${withoutKey.slice(0, MAX_DETAIL_LENGTH)}…`
    : withoutKey;
}

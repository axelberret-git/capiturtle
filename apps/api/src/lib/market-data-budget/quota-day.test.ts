import { describe, expect, it } from 'vitest';
import { quotaDay } from './quota-day.js';

const newYorkMidnight = { resetTime: '00:00', timeZone: 'America/New_York' };

describe('quotaDay', () => {
  it('follows the New York date when the quota resets at midnight there', () => {
    // 18:30 in Paris on 24/12 is 12:30 in New York (winter: UTC-5).
    expect(quotaDay(new Date('2026-12-24T17:30:00Z'), newYorkMidnight)).toBe('2026-12-24');
    // 02:00 in Paris on 25/12 is still 20:00 on 24/12 in New York.
    expect(quotaDay(new Date('2026-12-25T01:00:00Z'), newYorkMidnight)).toBe('2026-12-24');
    // 06:00 in Paris on 25/12 is 00:00 on 25/12 in New York: a new quota day.
    expect(quotaDay(new Date('2026-12-25T05:00:00Z'), newYorkMidnight)).toBe('2026-12-25');
  });

  it('follows daylight saving time', () => {
    // Summer: New York is UTC-4, so midnight there is 04:00 UTC.
    expect(quotaDay(new Date('2026-07-01T03:59:00Z'), newYorkMidnight)).toBe('2026-06-30');
    expect(quotaDay(new Date('2026-07-01T04:00:00Z'), newYorkMidnight)).toBe('2026-07-01');
  });

  it('belongs to the previous day before a reset time other than midnight', () => {
    const settings = { resetTime: '07:30', timeZone: 'Europe/Paris' };
    expect(quotaDay(new Date('2026-12-24T06:29:00Z'), settings)).toBe('2026-12-23');
    expect(quotaDay(new Date('2026-12-24T06:30:00Z'), settings)).toBe('2026-12-24');
  });

  it('crosses month and year boundaries', () => {
    const settings = { resetTime: '06:00', timeZone: 'UTC' };
    expect(quotaDay(new Date('2027-01-01T05:00:00Z'), settings)).toBe('2026-12-31');
    expect(quotaDay(new Date('2026-03-01T05:00:00Z'), settings)).toBe('2026-02-28');
  });
});

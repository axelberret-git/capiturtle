import { describe, expect, it } from 'vitest';
import { loadMarketDataBudgetConfig } from './config.js';

describe('loadMarketDataBudgetConfig', () => {
  it('applies the free plan defaults', () => {
    expect(loadMarketDataBudgetConfig({})).toEqual({
      valkeyUrl: 'redis://localhost:6379',
      dailyLimit: 25,
      minuteCapacity: 5,
      minIntervalMs: 13_000,
      resetTime: '00:00',
      timeZone: 'America/New_York',
      adminApiToken: undefined,
    });
  });

  it('treats empty variables as unset, as in a copied .env.example', () => {
    const config = loadMarketDataBudgetConfig({
      MARKET_DATA_DAILY_REQUESTS: '',
      ADMIN_API_TOKEN: '',
    });
    expect(config.dailyLimit).toBe(25);
    expect(config.adminApiToken).toBeUndefined();
  });

  it('reads the configured values', () => {
    const config = loadMarketDataBudgetConfig({
      MARKET_DATA_DAILY_REQUESTS: '75',
      MARKET_DATA_MINUTE_REQUESTS: '30',
      MARKET_DATA_MIN_INTERVAL_MS: '0',
      MARKET_DATA_QUOTA_RESET_TIME: '07:30',
      MARKET_DATA_QUOTA_RESET_TIMEZONE: 'Europe/Paris',
      ADMIN_API_TOKEN: 'x'.repeat(32),
    });
    expect(config).toMatchObject({
      dailyLimit: 75,
      minuteCapacity: 30,
      minIntervalMs: 0,
      resetTime: '07:30',
      timeZone: 'Europe/Paris',
      adminApiToken: 'x'.repeat(32),
    });
  });

  it.each([
    ['a zero daily budget', { MARKET_DATA_DAILY_REQUESTS: '0' }],
    ['a decimal minute limit', { MARKET_DATA_MINUTE_REQUESTS: '2.5' }],
    ['a reset time out of range', { MARKET_DATA_QUOTA_RESET_TIME: '24:00' }],
    ['an unknown time zone', { MARKET_DATA_QUOTA_RESET_TIMEZONE: 'Mars/Olympus' }],
    ['a short admin token', { ADMIN_API_TOKEN: 'too-short' }],
  ])('rejects %s', (_label, env) => {
    expect(() => loadMarketDataBudgetConfig(env)).toThrow(/Invalid market data budget/);
  });

  it('never quotes the admin token in its error', () => {
    expect(() => loadMarketDataBudgetConfig({ ADMIN_API_TOKEN: 'secret-short' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-short') as string }),
    );
  });
});

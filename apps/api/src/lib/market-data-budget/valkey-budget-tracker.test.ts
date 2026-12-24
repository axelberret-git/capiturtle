import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AlphaVantageProvider } from '../../providers/alpha-vantage/alpha-vantage-provider.js';
import { QuotaExceededError } from '../../providers/market-data-errors.js';
import { connectTestValkey, type TestValkey } from '../../test/valkey.js';
import { ValkeyBudgetTracker, type ValkeyBudgetTrackerOptions } from './valkey-budget-tracker.js';

// Integration tests: a real Valkey runs the Lua script (CI service, or the dev compose).
let valkey: TestValkey;
beforeAll(async () => {
  valkey = await connectTestValkey();
});
afterAll(async () => {
  await valkey.close();
});
beforeEach(async () => {
  const keys = await valkey.redis.keys(`${valkey.keys.minuteBucket.split('budget:')[0]}*`);
  if (keys.length > 0) await valkey.redis.del(...keys);
});

/** A controllable clock, starting on 24/12/2026 at 18:30 in Paris. */
function clock(start = '2026-12-24T17:30:00.000Z') {
  let current = new Date(start).getTime();
  return {
    now: () => new Date(current),
    advance(ms: number) {
      current += ms;
    },
  };
}

function tracker(overrides: Partial<ValkeyBudgetTrackerOptions> = {}) {
  return new ValkeyBudgetTracker({
    redis: valkey.redis,
    keys: valkey.keys,
    dailyLimit: 25,
    minuteCapacity: 5,
    minIntervalMs: 1_000,
    resetTime: '00:00',
    timeZone: 'America/New_York',
    ...overrides,
  });
}

describe('ValkeyBudgetTracker', () => {
  describe('minute limit', () => {
    it('allows 5 requests per minute, then refuses with the wait time', async () => {
      const time = clock();
      const budget = tracker({ now: time.now, minIntervalMs: 0 });

      for (let i = 0; i < 5; i += 1) {
        await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
      }
      // The bucket refills one token every 12 s.
      await expect(budget.tryConsume(1)).resolves.toEqual({
        allowed: false,
        scope: 'minute',
        retryAfterMs: 12_000,
      });

      time.advance(12_000);
      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
    });

    it('spaces requests by at least the minimum interval', async () => {
      const time = clock();
      const budget = tracker({ now: time.now });

      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
      time.advance(400);
      await expect(budget.tryConsume(1)).resolves.toEqual({
        allowed: false,
        scope: 'minute',
        retryAfterMs: 600,
      });
      time.advance(600);
      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
    });

    it('never allows a burst over the bucket, even with no minimum interval', async () => {
      const time = clock();
      const budget = tracker({ now: time.now, minIntervalMs: 0 });
      for (let i = 0; i < 5; i += 1) await budget.tryConsume(1);

      time.advance(60_000 * 10); // a long pause refills the bucket to 5, no more
      const decisions = await Promise.all(Array.from({ length: 8 }, () => budget.tryConsume(1)));
      expect(decisions.filter((d) => d.allowed)).toHaveLength(5);
    });
  });

  describe('daily limit', () => {
    it('refuses for the day once the daily budget is spent', async () => {
      const time = clock();
      const budget = tracker({ now: time.now, dailyLimit: 3, minIntervalMs: 0 });

      for (let i = 0; i < 3; i += 1) {
        await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
      }
      time.advance(60 * 60_000);
      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: false, scope: 'day' });
    });

    it('starts again at the provider reset time, not at midnight in Paris', async () => {
      // 23:00 in Paris on 24/12 = 17:00 in New York: still the 24/12 quota day.
      const time = clock('2026-12-24T22:00:00.000Z');
      const budget = tracker({ now: time.now, dailyLimit: 1, minIntervalMs: 0 });

      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
      time.advance(2 * 60 * 60_000); // 01:00 in Paris, 19:00 in New York
      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: false, scope: 'day' });
      time.advance(5 * 60 * 60_000); // 06:00 in Paris, 00:00 in New York
      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: true });
    });

    it('can be marked as spent when the provider refuses before our counter does', async () => {
      const time = clock();
      const budget = tracker({ now: time.now, minIntervalMs: 0 });
      await budget.tryConsume(1);

      await budget.markDayExhausted();

      await expect(budget.tryConsume(1)).resolves.toEqual({ allowed: false, scope: 'day' });
      await expect(budget.getUsage()).resolves.toMatchObject({
        daily: { limit: 25, used: 25, remaining: 0 },
      });
    });

    it('never lets concurrent workers overspend', async () => {
      const time = clock();
      const workerA = tracker({
        now: time.now,
        dailyLimit: 4,
        minuteCapacity: 5,
        minIntervalMs: 0,
      });
      const workerB = tracker({
        now: time.now,
        dailyLimit: 4,
        minuteCapacity: 5,
        minIntervalMs: 0,
      });

      const decisions = await Promise.all(
        Array.from({ length: 20 }, (_, i) => (i % 2 ? workerA : workerB).tryConsume(1)),
      );

      expect(decisions.filter((d) => d.allowed)).toHaveLength(4);
      await expect(workerA.getUsage()).resolves.toMatchObject({ daily: { used: 4 } });
    });
  });

  describe('getUsage', () => {
    it('reports the quota day, the daily and the minute budget without consuming', async () => {
      const time = clock();
      const budget = tracker({ now: time.now, minIntervalMs: 0 });
      await budget.tryConsume(1);
      await budget.tryConsume(1);

      const usage = await budget.getUsage();
      await budget.getUsage();

      expect(usage).toEqual({
        day: '2026-12-24',
        daily: { limit: 25, used: 2, remaining: 23 },
        minute: { capacity: 5, available: 3 },
      });
      await expect(budget.getUsage()).resolves.toEqual(usage);
    });

    it('reports a full budget before any request', async () => {
      await expect(tracker({ now: clock().now }).getUsage()).resolves.toMatchObject({
        daily: { used: 0, remaining: 25 },
        minute: { available: 5 },
      });
    });
  });

  it('rejects a cost the bucket can never hold', async () => {
    await expect(tracker().tryConsume(6)).rejects.toThrow(/cost/);
    await expect(tracker().tryConsume(0)).rejects.toThrow(/cost/);
  });

  describe('with the Alpha Vantage adapter', () => {
    it('counts every HTTP attempt, retries included, and passes on the wait time', async () => {
      const time = clock();
      const budget = tracker({ now: time.now, minIntervalMs: 0, minuteCapacity: 2 });
      let calls = 0;
      const provider = new AlphaVantageProvider({
        apiKey: 'TESTKEY123',
        budget,
        sleep: () => Promise.resolve(),
        fetch: () => {
          calls += 1;
          return Promise.resolve(new Response('', { status: 503 }));
        },
      });

      const error = await provider.getDailyHistory('CW8.PAR').catch((e: unknown) => e);

      // 2 tokens: two 503 attempts, then the third attempt is refused before any HTTP call.
      expect(calls).toBe(2);
      expect(error).toBeInstanceOf(QuotaExceededError);
      expect(error).toMatchObject({ scope: 'minute', source: 'budget', retryAfterMs: 30_000 });
      await expect(budget.getUsage()).resolves.toMatchObject({ daily: { used: 2 } });
    });
  });
});

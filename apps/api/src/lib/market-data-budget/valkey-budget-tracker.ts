import type { Redis } from 'ioredis';
import type { BudgetDecision, BudgetTracker } from '../../providers/budget-tracker.js';
import type { MarketDataKeys } from './keys.js';
import { quotaDay, type QuotaDaySettings } from './quota-day.js';

export interface ValkeyBudgetTrackerOptions extends QuotaDaySettings {
  redis: Redis;
  keys: MarketDataKeys;
  /** Requests per quota day (MARKET_DATA_DAILY_REQUESTS). */
  dailyLimit: number;
  /** Tokens of the minute bucket (MARKET_DATA_MINUTE_REQUESTS), refilled evenly over a minute. */
  minuteCapacity: number;
  /** Minimum gap between two requests (MARKET_DATA_MIN_INTERVAL_MS). */
  minIntervalMs: number;
  now?: () => Date;
}

export interface BudgetUsage {
  day: string;
  daily: { limit: number; used: number; remaining: number };
  minute: { capacity: number; available: number };
}

const MINUTE_MS = 60_000;
/** Daily counters outlive their day, so the admin endpoint can still read yesterday's. */
const DAILY_COUNTER_TTL_S = 3 * 24 * 60 * 60;

/**
 * Checks the daily counter, the minimum interval and the token bucket, then
 * consumes, in one atomic step: concurrent workers can never overspend.
 *
 * KEYS: 1 minute bucket, 2 daily counter.
 * ARGV: 1 now (ms), 2 cost, 3 capacity, 4 refill interval per token (ms),
 *       5 minimum interval (ms), 6 daily limit, 7 daily counter TTL (s).
 * Returns { allowed (0|1), scope ('ok'|'minute'|'day'), retry after (ms) }.
 */
const TRY_CONSUME_SCRIPT = `
local now = tonumber(ARGV[1])
local cost = tonumber(ARGV[2])
local capacity = tonumber(ARGV[3])
local refill = tonumber(ARGV[4])
local min_interval = tonumber(ARGV[5])
local daily_limit = tonumber(ARGV[6])
local daily_ttl = tonumber(ARGV[7])

local used = tonumber(redis.call('GET', KEYS[2]) or '0')
if used + cost > daily_limit then
  return {0, 'day', 0}
end

local state = redis.call('HMGET', KEYS[1], 'tokens', 'updated', 'last')
local tokens = tonumber(state[1]) or capacity
local updated = tonumber(state[2]) or now
local last = tonumber(state[3])

if now > updated then
  tokens = math.min(capacity, tokens + (now - updated) / refill)
  updated = now
end

if last and now - last < min_interval then
  return {0, 'minute', min_interval - (now - last)}
end
if tokens < cost then
  return {0, 'minute', math.ceil((cost - tokens) * refill)}
end

tokens = tokens - cost
redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'updated', tostring(updated), 'last', tostring(now))
redis.call('PEXPIRE', KEYS[1], math.ceil(refill * capacity * 2))
redis.call('INCRBY', KEYS[2], cost)
redis.call('EXPIRE', KEYS[2], daily_ttl)
return {1, 'ok', 0}
`;

/** Raises the daily counter to the limit, never lowers it. KEYS: 1 counter. ARGV: 1 limit, 2 TTL. */
const EXHAUST_DAY_SCRIPT = `
local used = tonumber(redis.call('GET', KEYS[1]) or '0')
if used < tonumber(ARGV[1]) then
  redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
end
return 1
`;

/**
 * Request budget of the market data provider, shared by every worker through
 * Valkey (ADR 0002): a minute token bucket, a minimum interval between two
 * requests, and a daily counter reset at the provider's quota reset time.
 */
export class ValkeyBudgetTracker implements BudgetTracker {
  readonly #redis: Redis;
  readonly #keys: MarketDataKeys;
  readonly #dailyLimit: number;
  readonly #minuteCapacity: number;
  readonly #minIntervalMs: number;
  readonly #quotaDay: QuotaDaySettings;
  readonly #now: () => Date;

  constructor(options: ValkeyBudgetTrackerOptions) {
    if (!Number.isInteger(options.dailyLimit) || options.dailyLimit < 1) {
      throw new Error('dailyLimit must be a positive integer');
    }
    if (!Number.isInteger(options.minuteCapacity) || options.minuteCapacity < 1) {
      throw new Error('minuteCapacity must be a positive integer');
    }
    this.#redis = options.redis;
    this.#keys = options.keys;
    this.#dailyLimit = options.dailyLimit;
    this.#minuteCapacity = options.minuteCapacity;
    this.#minIntervalMs = options.minIntervalMs;
    this.#quotaDay = { resetTime: options.resetTime, timeZone: options.timeZone };
    this.#now = options.now ?? (() => new Date());
  }

  async tryConsume(cost: number): Promise<BudgetDecision> {
    if (!Number.isInteger(cost) || cost < 1 || cost > this.#minuteCapacity) {
      throw new Error(`cost must be an integer between 1 and ${this.#minuteCapacity}`);
    }
    const now = this.#now();
    const reply = await this.#redis.eval(
      TRY_CONSUME_SCRIPT,
      2,
      this.#keys.minuteBucket,
      this.#keys.dailyCounter(quotaDay(now, this.#quotaDay)),
      now.getTime(),
      cost,
      this.#minuteCapacity,
      MINUTE_MS / this.#minuteCapacity,
      this.#minIntervalMs,
      this.#dailyLimit,
      DAILY_COUNTER_TTL_S,
    );
    const [allowed, scope, retryAfterMs] = parseReply(reply);
    if (allowed) return { allowed: true };
    if (scope === 'day') return { allowed: false, scope: 'day' };
    return { allowed: false, scope: 'minute', retryAfterMs };
  }

  /**
   * The provider refused for the day although our counter allowed it: our
   * counter is out of sync. Marks the current quota day as spent.
   */
  async markDayExhausted(): Promise<void> {
    const day = quotaDay(this.#now(), this.#quotaDay);
    await this.#redis.eval(
      EXHAUST_DAY_SCRIPT,
      1,
      this.#keys.dailyCounter(day),
      this.#dailyLimit,
      DAILY_COUNTER_TTL_S,
    );
  }

  /** Read-only snapshot, for the admin endpoint. Consumes nothing. */
  async getUsage(): Promise<BudgetUsage> {
    const now = this.#now();
    const day = quotaDay(now, this.#quotaDay);
    const [usedRaw, bucket] = await Promise.all([
      this.#redis.get(this.#keys.dailyCounter(day)),
      this.#redis.hmget(this.#keys.minuteBucket, 'tokens', 'updated'),
    ]);
    const used = Math.min(toInt(usedRaw), this.#dailyLimit);
    const [tokensRaw, updatedRaw] = bucket;
    const refill = MINUTE_MS / this.#minuteCapacity;
    const available =
      tokensRaw === null || tokensRaw === undefined
        ? this.#minuteCapacity
        : Math.min(
            this.#minuteCapacity,
            Number(tokensRaw) + Math.max(0, now.getTime() - toInt(updatedRaw)) / refill,
          );
    return {
      day,
      daily: { limit: this.#dailyLimit, used, remaining: this.#dailyLimit - used },
      minute: { capacity: this.#minuteCapacity, available: Math.floor(available) },
    };
  }
}

function toInt(value: string | null | undefined): number {
  const parsed = value ? Number.parseInt(value, 10) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseReply(reply: unknown): [boolean, string, number] {
  if (!Array.isArray(reply) || reply.length !== 3) {
    throw new Error('Unexpected reply from the budget script');
  }
  const [allowed, scope, retryAfterMs] = reply as unknown[];
  return [allowed === 1, String(scope), typeof retryAfterMs === 'number' ? retryAfterMs : 0];
}

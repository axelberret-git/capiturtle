// Integration tests: the BullMQ queue in a real Valkey, under a prefix unique
// to this file. The pass itself is a stub: no database, no provider.
import { randomUUID } from 'node:crypto';
import type { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RefreshReport, RefreshTrigger } from './quote-refresh.js';
import {
  createRefreshEvents,
  createRefreshQueue,
  DAILY_SCHEDULER_ID,
  dailyRefreshPattern,
  enqueueManualRefresh,
  REFRESH_TIME_ZONE,
  scheduleDailyRefresh,
  startRefreshWorker,
  type RefreshJobData,
  type RefreshQueue,
} from './queue.js';

describe('dailyRefreshPattern', () => {
  it('runs on weekdays at the given time', () => {
    expect(dailyRefreshPattern('22:00')).toBe('0 22 * * 1-5');
    expect(dailyRefreshPattern('07:05')).toBe('5 7 * * 1-5');
  });

  it.each(['24:00', '7:05', ''])('rejects %j', (time) => {
    expect(() => dailyRefreshPattern(time)).toThrow(/Invalid refresh time/);
  });
});

describe('refresh queue', () => {
  const prefix = `test:${randomUUID()}:bull`;
  let connection: Redis;
  let queue: RefreshQueue;
  let worker: Worker<RefreshJobData, RefreshReport> | undefined;

  beforeAll(async () => {
    connection = new Redis(process.env.VALKEY_URL ?? 'redis://localhost:6379', {
      maxRetriesPerRequest: null,
    });
    queue = createRefreshQueue(connection, prefix);
    await queue.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  });

  it('schedules the daily pass in Paris time, and updates it in place', async () => {
    await scheduleDailyRefresh(queue, '22:00');
    await scheduleDailyRefresh(queue, '21:30');

    const scheduler = await queue.getJobScheduler(DAILY_SCHEDULER_ID);
    expect(scheduler).toMatchObject({ pattern: '30 21 * * 1-5', tz: REFRESH_TIME_ZONE });
    expect(await queue.getJobSchedulersCount()).toBe(1);
    await queue.removeJobScheduler(DAILY_SCHEDULER_ID);
  });

  it('runs a manual pass through the queue, one pass at a time', async () => {
    let running = 0;
    let maxRunning = 0;
    const triggers: RefreshTrigger[] = [];
    worker = await startRefreshWorker(
      queue,
      connection,
      async (trigger) => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        triggers.push(trigger);
        await new Promise((resolve) => setTimeout(resolve, 50));
        running -= 1;
        return { trigger } as RefreshReport;
      },
      prefix,
    );
    const events = createRefreshEvents(connection, prefix);
    await events.waitUntilReady();

    const jobs = await Promise.all([enqueueManualRefresh(queue), enqueueManualRefresh(queue)]);
    const reports = await Promise.all(jobs.map((job) => job.waitUntilFinished(events, 10_000)));
    await events.close();

    expect(reports.map((report) => report.trigger)).toEqual(['manual', 'manual']);
    expect(triggers).toEqual(['manual', 'manual']);
    expect(maxRunning).toBe(1);
    expect(await queue.getGlobalConcurrency()).toBe(1);
  });
});

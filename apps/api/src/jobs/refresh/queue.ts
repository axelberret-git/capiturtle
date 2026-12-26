import { Queue, QueueEvents, Worker, type ConnectionOptions, type Job } from 'bullmq';
import type { RefreshReport, RefreshTrigger } from './quote-refresh.js';

export const REFRESH_QUEUE = 'market-data-refresh';
/** BullMQ keys live next to the other CapiTurtle keys in Valkey. */
export const BULLMQ_PREFIX = 'capiturtle:bull';
export const DAILY_SCHEDULER_ID = 'daily-quote-refresh';
export const REFRESH_TIME_ZONE = 'Europe/Paris';

export interface RefreshJobData {
  trigger: RefreshTrigger;
}

export type RefreshQueue = Queue<RefreshJobData, RefreshReport>;

/**
 * Cron pattern of the daily job: weekdays at `time` (HH:MM), read in
 * Europe/Paris by BullMQ, so daylight saving changes keep the local time.
 * Holidays are weekdays: the job itself skips them.
 */
export function dailyRefreshPattern(time: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) throw new Error(`Invalid refresh time: ${time} (expected HH:MM)`);
  const [, hours = '0', minutes = '0'] = match;
  return `${Number.parseInt(minutes, 10)} ${Number.parseInt(hours, 10)} * * 1-5`;
}

// No BullMQ retry: a failed request stays in the pending list (CAP-26) instead.
const JOB_OPTIONS = {
  attempts: 1,
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 100 },
};

export function createRefreshQueue(
  connection: ConnectionOptions,
  prefix = BULLMQ_PREFIX,
): RefreshQueue {
  return new Queue<RefreshJobData, RefreshReport>(REFRESH_QUEUE, { connection, prefix });
}

/** Creates or updates the daily schedule: running it again changes nothing. */
export async function scheduleDailyRefresh(queue: RefreshQueue, time: string): Promise<void> {
  await queue.upsertJobScheduler(
    DAILY_SCHEDULER_ID,
    { pattern: dailyRefreshPattern(time), tz: REFRESH_TIME_ZONE },
    { name: 'refresh', data: { trigger: 'schedule' }, opts: JOB_OPTIONS },
  );
}

/** A manual pass, through the same queue: it never runs alongside another pass. */
export async function enqueueManualRefresh(
  queue: RefreshQueue,
): Promise<Job<RefreshJobData, RefreshReport>> {
  return queue.add('refresh', { trigger: 'manual' }, JOB_OPTIONS);
}

/**
 * One pass at a time across every worker process: concurrency 1 here, and a
 * global concurrency of 1 on the queue.
 */
export async function startRefreshWorker(
  queue: RefreshQueue,
  connection: ConnectionOptions,
  run: (trigger: RefreshTrigger) => Promise<RefreshReport>,
  prefix = BULLMQ_PREFIX,
): Promise<Worker<RefreshJobData, RefreshReport>> {
  await queue.setGlobalConcurrency(1);
  return new Worker<RefreshJobData, RefreshReport>(REFRESH_QUEUE, (job) => run(job.data.trigger), {
    connection,
    prefix,
    concurrency: 1,
  });
}

export function createRefreshEvents(
  connection: ConnectionOptions,
  prefix = BULLMQ_PREFIX,
): QueueEvents {
  return new QueueEvents(REFRESH_QUEUE, { connection, prefix });
}

// `pnpm market-data:refresh`: one refresh pass now, any day, aimed at the last
// closed session. Goes through the worker's queue: never two passes at once.
import { Redis } from 'ioredis';
import { loadMarketDataBudgetConfig } from '../lib/market-data-budget/config.js';
import {
  createRefreshEvents,
  createRefreshQueue,
  enqueueManualRefresh,
} from '../jobs/refresh/queue.js';
import { print, runCli } from './cli.js';

// A pass spaces its requests (13 s by default): 25 requests take about 6 minutes.
const WAIT_LIMIT_MS = 20 * 60_000;

await runCli(async () => {
  const connection = new Redis(loadMarketDataBudgetConfig().valkeyUrl, {
    maxRetriesPerRequest: null,
  });
  const queue = createRefreshQueue(connection);
  const events = createRefreshEvents(connection);
  try {
    if ((await queue.getWorkersCount()) === 0) {
      throw new Error('No worker is running: start it with pnpm worker:dev, then try again.');
    }
    await events.waitUntilReady();
    const job = await enqueueManualRefresh(queue);
    print(`Refresh pass queued (job ${job.id}). Waiting for the worker…`);
    const report = await job.waitUntilFinished(events, WAIT_LIMIT_MS);
    print(JSON.stringify(report, null, 2));
  } finally {
    await events.close();
    await queue.close();
    await connection.quit();
  }
});

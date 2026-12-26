// The market data worker (ADR 0002, ADR 0008): the only process that calls the
// provider. `pnpm worker:dev` in development, `pnpm worker:start` in production.
import { Redis } from 'ioredis';
import pino from 'pino';
import { connectDatabase, readDatabaseUrl } from './db/client.js';
import { QuoteRefresh } from './jobs/refresh/quote-refresh.js';
import { loadWorkerConfig } from './jobs/refresh/config.js';
import {
  createRefreshQueue,
  dailyRefreshPattern,
  REFRESH_TIME_ZONE,
  scheduleDailyRefresh,
  startRefreshWorker,
} from './jobs/refresh/queue.js';
import { loadMarketDataBudgetConfig } from './lib/market-data-budget/config.js';
import { marketDataKeys } from './lib/market-data-budget/keys.js';
import { PendingRequestStore } from './lib/market-data-budget/pending-request-store.js';
import { RequestScheduler } from './lib/market-data-budget/request-scheduler.js';
import { ValkeyBudgetTracker } from './lib/market-data-budget/valkey-budget-tracker.js';
import { loadPriceHistoryConfig } from './modules/prices/config.js';
import { PriceHistoryImporter } from './modules/prices/price-history-importer.js';
import { QuoteCache } from './modules/quotes/quote-cache.js';
import { AlphaVantageProvider } from './providers/alpha-vantage/alpha-vantage-provider.js';

const logger = pino({ name: 'capiturtle-worker' });

const workerConfig = loadWorkerConfig();
const budgetConfig = loadMarketDataBudgetConfig();
const { jumpThreshold } = loadPriceHistoryConfig();

const database = connectDatabase(readDatabaseUrl());
const valkey = new Redis(budgetConfig.valkeyUrl);
// BullMQ requires maxRetriesPerRequest: null on its own connection.
const bullConnection = new Redis(budgetConfig.valkeyUrl, { maxRetriesPerRequest: null });

const keys = marketDataKeys();
const budget = new ValkeyBudgetTracker({
  redis: valkey,
  keys,
  dailyLimit: budgetConfig.dailyLimit,
  minuteCapacity: budgetConfig.minuteCapacity,
  minIntervalMs: budgetConfig.minIntervalMs,
  resetTime: budgetConfig.resetTime,
  timeZone: budgetConfig.timeZone,
});
const store = new PendingRequestStore(valkey, keys);
const scheduler = new RequestScheduler({
  redis: valkey,
  keys,
  store,
  budget,
  dailyLimit: budgetConfig.dailyLimit,
  logger,
});
const provider = new AlphaVantageProvider({ apiKey: workerConfig.alphaVantageApiKey, budget });
const quotes = new QuoteCache({ db: database.db, redis: valkey, keys });
const importer = new PriceHistoryImporter({
  db: database.db,
  provider,
  logger,
  jumpThreshold,
  // Extension point: CAP-44 recomputes valuations, starting from the database.
  onHistoryChanged: (change) =>
    logger.info({ event: 'market_data.history.changed', ...change }, 'Price history changed'),
});
const refresh = new QuoteRefresh({
  db: database.db,
  scheduler,
  store,
  budget,
  importer,
  quotes,
  logger,
  providerRetryDelayMs: workerConfig.providerRetryDelayMs,
});

const queue = createRefreshQueue(bullConnection);
await scheduleDailyRefresh(queue, workerConfig.refreshTime);
const worker = await startRefreshWorker(queue, bullConnection, (trigger) => refresh.run(trigger));
worker.on('failed', (job, error) =>
  logger.error(
    { event: 'market_data.refresh.job_failed', jobId: job?.id, message: error.message },
    'Refresh job failed',
  ),
);
logger.info(
  {
    event: 'market_data.worker.started',
    schedule: dailyRefreshPattern(workerConfig.refreshTime),
    timeZone: REFRESH_TIME_ZONE,
    minIntervalMs: budgetConfig.minIntervalMs,
  },
  'Market data worker started',
);

let stopping = false;
async function stop(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info(
    { event: 'market_data.worker.stopping', signal },
    'Stopping: the current pass finishes first',
  );
  await worker.close();
  await queue.close();
  await bullConnection.quit();
  await valkey.quit();
  await database.close();
}
process.on('SIGTERM', () => void stop('SIGTERM'));
process.on('SIGINT', () => void stop('SIGINT'));

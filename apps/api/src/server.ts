import { buildApp, type AppDependencies } from './app.js';
import { connectDatabase, readDatabaseUrl } from './db/client.js';
import { connectApiValkey } from './lib/api-valkey.js';
import { loadListenConfig, type ListenConfig } from './lib/listen-config.js';
import { readBudgetReport } from './lib/market-data-budget/budget-report.js';
import { loadMarketDataBudgetConfig } from './lib/market-data-budget/config.js';
import { marketDataKeys } from './lib/market-data-budget/keys.js';
import { PendingRequestStore } from './lib/market-data-budget/pending-request-store.js';
import { RequestScheduler } from './lib/market-data-budget/request-scheduler.js';
import { ValkeyBudgetTracker } from './lib/market-data-budget/valkey-budget-tracker.js';
import { QuoteCache } from './modules/quotes/quote-cache.js';
import { QuoteReader } from './modules/quotes/quote-reader.js';

// Read first, before any connection: an invalid value stops the start with its message only.
let listen: ListenConfig;
try {
  listen = loadListenConfig();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const budgetConfig = loadMarketDataBudgetConfig();
const database = connectDatabase(readDatabaseUrl());
const keys = marketDataKeys();
const dependencies: AppDependencies = {
  // Never in production for now: the document lists every route.
  openapi: process.env.NODE_ENV !== 'production',
};

// Late-bound: the app (and its logger) is built once the dependencies are ready.
let log: {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
} = {
  info: () => undefined,
  warn: () => undefined,
};
const logger = {
  info: (details: object, message: string) => log.info(details, message),
  warn: (details: object, message: string) => log.warn(details, message),
};

const valkey = connectApiValkey(budgetConfig.valkeyUrl, logger);
const store = new PendingRequestStore(valkey, keys);

dependencies.quotes = {
  reader: new QuoteReader({
    db: database.db,
    cache: new QuoteCache({ db: database.db, redis: valkey, keys }),
    store,
    logger,
  }),
};

if (budgetConfig.adminApiToken) {
  const tracker = new ValkeyBudgetTracker({
    redis: valkey,
    keys,
    dailyLimit: budgetConfig.dailyLimit,
    minuteCapacity: budgetConfig.minuteCapacity,
    minIntervalMs: budgetConfig.minIntervalMs,
    resetTime: budgetConfig.resetTime,
    timeZone: budgetConfig.timeZone,
  });
  // The API only reads: the scheduler's logger is never used here.
  const scheduler = new RequestScheduler({
    redis: valkey,
    keys,
    store,
    budget: tracker,
    dailyLimit: budgetConfig.dailyLimit,
    logger: { warn: () => undefined },
  });
  dependencies.admin = {
    token: budgetConfig.adminApiToken,
    readBudgetReport: () =>
      readBudgetReport({
        tracker,
        store,
        scheduler,
        quotaReset: { time: budgetConfig.resetTime, timeZone: budgetConfig.timeZone },
      }),
  };
}

const app = buildApp({ logger: true }, dependencies);
log = app.log;
app.addHook('onClose', async () => {
  valkey.disconnect();
  await database.close();
});

try {
  await app.listen(listen);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

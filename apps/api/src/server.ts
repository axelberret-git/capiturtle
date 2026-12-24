import { Redis } from 'ioredis';
import { buildApp, type AppDependencies } from './app.js';
import { readBudgetReport } from './lib/market-data-budget/budget-report.js';
import { loadMarketDataBudgetConfig } from './lib/market-data-budget/config.js';
import { marketDataKeys } from './lib/market-data-budget/keys.js';
import { PendingRequestStore } from './lib/market-data-budget/pending-request-store.js';
import { RequestScheduler } from './lib/market-data-budget/request-scheduler.js';
import { ValkeyBudgetTracker } from './lib/market-data-budget/valkey-budget-tracker.js';

const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 3000);

const budgetConfig = loadMarketDataBudgetConfig();
const dependencies: AppDependencies = {};
let valkey: Redis | undefined;

if (budgetConfig.adminApiToken) {
  valkey = new Redis(budgetConfig.valkeyUrl);
  const keys = marketDataKeys();
  const tracker = new ValkeyBudgetTracker({
    redis: valkey,
    keys,
    dailyLimit: budgetConfig.dailyLimit,
    minuteCapacity: budgetConfig.minuteCapacity,
    minIntervalMs: budgetConfig.minIntervalMs,
    resetTime: budgetConfig.resetTime,
    timeZone: budgetConfig.timeZone,
  });
  const store = new PendingRequestStore(valkey, keys);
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
app.addHook('onClose', async () => {
  await valkey?.quit();
});

try {
  await app.listen({ host, port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

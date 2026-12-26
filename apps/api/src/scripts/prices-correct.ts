// `pnpm prices:correct -- --asset CW8.PAR --date 2026-12-16 --close 690.50 --reason "Bad print"`
// `pnpm prices:correct -- --asset CW8.PAR --date 2026-12-16 --remove`
// Corrects an erroneous raw close, or removes the correction. Not for share splits.
import { parseArgs } from 'node:util';
import { Redis } from 'ioredis';
import { connectDatabase, readDatabaseUrl } from '../db/client.js';
import { loadMarketDataBudgetConfig } from '../lib/market-data-budget/config.js';
import { marketDataKeys } from '../lib/market-data-budget/keys.js';
import { loadPriceHistoryConfig } from '../modules/prices/config.js';
import { PriceCorrections } from '../modules/prices/price-corrections.js';
import { QuoteCache } from '../modules/quotes/quote-cache.js';
import { refreshQuoteOnChange } from '../modules/quotes/refresh-on-change.js';
import { findAssetId, print, runCli, stderrLogger } from './cli.js';

const { values } = parseArgs({
  options: {
    asset: { type: 'string' },
    date: { type: 'string' },
    close: { type: 'string' },
    reason: { type: 'string' },
    remove: { type: 'boolean', default: false },
  },
});

const { asset, date, close, reason, remove } = values;
if (!asset || !date || (!remove && (!close || !reason))) {
  print('Usage: pnpm prices:correct -- --asset <id|symbol> --date YYYY-MM-DD');
  print('         (--close <decimal> --reason "<text>" | --remove)');
  process.exit(2);
}

await runCli(async () => {
  const connection = connectDatabase(readDatabaseUrl());
  const valkey = new Redis(loadMarketDataBudgetConfig().valkeyUrl);
  try {
    const assetId = await findAssetId(connection.db, asset);
    const corrections = new PriceCorrections({
      db: connection.db,
      logger: stderrLogger,
      jumpThreshold: loadPriceHistoryConfig().jumpThreshold,
      // The Valkey quote follows the correction; CAP-44 will recompute valuations.
      onHistoryChanged: refreshQuoteOnChange(
        new QuoteCache({ db: connection.db, redis: valkey, keys: marketDataKeys() }),
        ({ earliestChangedDate }) =>
          print(`History changed from ${earliestChangedDate}: quote refreshed in Valkey.`),
      ),
    });
    const result = remove
      ? await corrections.remove({ assetId, date })
      : await corrections.record({ assetId, date, close: close ?? '', reason: reason ?? '' });
    print(`Correction ${result.outcome}. Jumps around ${date}: ${result.jumps.length}.`);
  } finally {
    await connection.close();
    await valkey.quit();
  }
});

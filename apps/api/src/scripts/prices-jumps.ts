// `pnpm prices:jumps -- --asset CW8.PAR`: abnormal jumps over the whole history
// of an asset, corrections applied. Reports only, never corrects.
import { parseArgs } from 'node:util';
import { connectDatabase, readDatabaseUrl } from '../db/client.js';
import { loadPriceHistoryConfig } from '../modules/prices/config.js';
import { detectPriceJumps } from '../modules/prices/price-jumps.js';
import { findAssetId, print, runCli } from './cli.js';

const { asset } = parseArgs({ options: { asset: { type: 'string' } } }).values;
if (!asset) {
  print('Usage: pnpm prices:jumps -- --asset <id|symbol>');
  process.exit(2);
}

await runCli(async () => {
  const connection = connectDatabase(readDatabaseUrl());
  try {
    const assetId = await findAssetId(connection.db, asset);
    const { jumpThreshold } = loadPriceHistoryConfig();
    const jumps = await detectPriceJumps(connection.db, assetId, { threshold: jumpThreshold });
    print(`${jumps.length} jump(s) above ${jumpThreshold} for ${asset}.`);
    for (const jump of jumps) {
      print(`${jump.previousDate} ${jump.previousClose} -> ${jump.date} ${jump.close}`);
    }
  } finally {
    await connection.close();
  }
});

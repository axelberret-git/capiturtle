// `pnpm db:seed`: development data. Safe to run again: no duplicate.
import { connectDatabase, readDatabaseUrl } from './client.js';
import { insertSeedAssets, seedAssets } from './seeds/assets.js';

const connection = connectDatabase(readDatabaseUrl());
try {
  const inserted = await insertSeedAssets(connection.db);
  const total = seedAssets().length;
  process.stdout.write(`Assets: ${inserted} inserted, ${total - inserted} already present.\n`);
} finally {
  await connection.close();
}

// `pnpm db:migrate`: applies pending migrations. Safe to run again.
import { connectDatabase, readDatabaseUrl } from './client.js';
import { runMigrations } from './migrations.js';

const connection = connectDatabase(readDatabaseUrl());
try {
  await runMigrations(connection.db);
  process.stdout.write('Migrations applied.\n');
} finally {
  await connection.close();
}

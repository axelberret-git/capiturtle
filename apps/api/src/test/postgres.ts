import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { connectDatabase, type Database } from '../db/client.js';
import { runMigrations } from '../db/migrations.js';

export interface TestDatabase {
  db: Database;
  /** Drops this file's database. */
  close(): Promise<void>;
}

// Dev compose credentials (infra/docker-compose.dev.yml), local only.
const DEFAULT_URL = 'postgres://capiturtle:capiturtle@localhost:5432/capiturtle';

/**
 * Creates an ephemeral database, migrated, for one test file: files run in
 * parallel and never share rows. Fails loudly rather than skipping, so a
 * missing PostgreSQL never hides a failure.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const adminUrl = process.env.DATABASE_URL ?? DEFAULT_URL;
  const name = `capiturtle_test_${randomBytes(6).toString('hex')}`;

  const admin = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 2_000 });
  try {
    await admin.connect();
  } catch {
    throw new Error(
      `PostgreSQL is unreachable at ${new URL(adminUrl).host}. Start it with: docker compose -f infra/docker-compose.dev.yml up -d --wait`,
    );
  }
  // `name` is generated above: hex only, safe to inline.
  await admin.query(`CREATE DATABASE "${name}"`);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const connection = connectDatabase(url.toString());
  await runMigrations(connection.db);

  return {
    db: connection.db,
    async close() {
      // pool.end() resolves before every backend has gone: FORCE could still
      // terminate one (57P01), which pg reports as an error of the pool.
      connection.pool.on('error', (error: Error & { code?: string }) => {
        if (error.code !== ADMIN_SHUTDOWN) throw error;
      });
      await connection.close();
      await waitForBackendsToLeave(admin, name);
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}

/** "terminating connection due to administrator command". */
const ADMIN_SHUTDOWN = '57P01';

/** Up to 2 s for the closed pool's backends to leave, so FORCE has nothing to kill. */
async function waitForBackendsToLeave(admin: pg.Client, name: string): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const result = await admin.query<{ count: string }>(
      'select count(*)::text as count from pg_stat_activity where datname = $1',
      [name],
    );
    if (result.rows[0]?.count === '0') return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

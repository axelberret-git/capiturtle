import { sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import type { PriceLogger } from '../modules/prices/types.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An asset given by its id or its provider symbol (e.g. CW8.PAR). */
export async function findAssetId(db: Database, reference: string): Promise<string> {
  const condition = UUID.test(reference)
    ? sql`id = ${reference}`
    : sql`provider_symbol = ${reference.trim().toUpperCase()}`;
  const result = await db.execute<{ id: string; isin: string; mic: string }>(
    sql`select id, isin, mic from assets where ${condition}`,
  );
  const [first, ...others] = result.rows;
  if (!first) throw new Error(`No asset matches "${reference}"`);
  if (others.length > 0) {
    const listed = result.rows.map((row) => `${row.id} (${row.isin} ${row.mic})`).join(', ');
    throw new Error(`Several assets match "${reference}", use an id: ${listed}`);
  }
  return first.id;
}

/** Warnings on stderr, one line each, as the worker logs would show them. */
export const stderrLogger: PriceLogger = {
  warn(details, message) {
    process.stderr.write(`WARN ${message} ${JSON.stringify(details)}\n`);
  },
};

/** Expected failures (unknown asset, no raw close, invalid input) as one line, exit code 1. */
export async function runCli(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    process.exitCode = 1;
  }
}

export function print(line: string): void {
  process.stdout.write(`${line}\n`);
}

import { sql } from 'drizzle-orm';
import type { Executor } from './types.js';

/**
 * Serializes the writes on one asset's history (imports and corrections)
 * until the end of the transaction. Other assets are never blocked.
 */
export async function lockAssetHistory(tx: Executor, assetId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${assetId}, 0))`);
}

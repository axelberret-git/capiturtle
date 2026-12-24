import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../../db/client.js';
import { isDecimalString, type DecimalString } from '../../providers/market-data-provider.js';
import { lockAssetHistory } from './asset-lock.js';
import { NoRawCloseError } from './errors.js';
import { detectPriceJumps, logPriceJumps, type PriceJump } from './price-jumps.js';
import type { HistoryChangeListener, PriceLogger } from './types.js';

const isoDate = z.iso.date();

const correctionInput = z.object({
  assetId: z.uuid(),
  date: isoDate,
  close: z
    .string()
    .trim()
    .refine(isDecimalString, 'close must be a decimal such as 693.86')
    .refine((value) => /[1-9]/.test(value), 'close must be greater than 0'),
  reason: z.string().trim().min(1, 'a reason is required'),
});

const removalInput = z.object({ assetId: z.uuid(), date: isoDate });

export type CorrectionInput = z.input<typeof correctionInput>;

export interface CorrectionResult {
  outcome: 'created' | 'updated' | 'unchanged' | 'removed' | 'not_found';
  /** False when only the reason changed: no recalculation needed. */
  closeChanged: boolean;
  /** Abnormal jumps around the date, with the correction applied. Already logged. */
  jumps: PriceJump[];
}

export interface PriceCorrectionsOptions {
  db: Database;
  logger: PriceLogger;
  jumpThreshold: DecimalString;
  onHistoryChanged?: HistoryChangeListener;
}

/**
 * Manual corrections of an erroneous raw close (ADR 0007). They never touch
 * `asset_prices`, so the next import cannot overwrite them. Not for share
 * splits: those adjust quantities and average cost, never raw prices.
 */
export class PriceCorrections {
  readonly #db: Database;
  readonly #logger: PriceLogger;
  readonly #jumpThreshold: DecimalString;
  readonly #onHistoryChanged: HistoryChangeListener | undefined;

  constructor(options: PriceCorrectionsOptions) {
    this.#db = options.db;
    this.#logger = options.logger;
    this.#jumpThreshold = options.jumpThreshold;
    this.#onHistoryChanged = options.onHistoryChanged;
  }

  /** Creates or replaces the correction of one close. Refused without a raw close. */
  async record(input: CorrectionInput): Promise<CorrectionResult> {
    const { assetId, date, close, reason } = correctionInput.parse(input);

    const result = await this.#db.transaction(async (tx) => {
      await lockAssetHistory(tx, assetId);
      const raw = await tx.execute(sql`
        select 1 from asset_prices where asset_id = ${assetId} and date = ${date}::date
      `);
      if (raw.rows.length === 0) throw new NoRawCloseError(assetId, date);

      const written = await tx.execute<{ created: boolean; close_changed: boolean }>(sql`
        insert into asset_price_corrections (asset_id, date, close, reason)
        values (${assetId}, ${date}::date, ${close}::numeric, ${reason})
        on conflict (asset_id, date) do update
          set close = excluded.close, reason = excluded.reason, updated_at = now()
          where asset_price_corrections.close <> excluded.close
             or asset_price_corrections.reason <> excluded.reason
        returning old.date is null as created,
                  coalesce(old.close <> new.close, false) as close_changed
      `);
      const row = written.rows[0];
      const outcome: CorrectionResult['outcome'] = !row
        ? 'unchanged'
        : row.created
          ? 'created'
          : 'updated';
      const closeChanged = row !== undefined && (row.created || row.close_changed);
      return { outcome, closeChanged, jumps: await this.#jumpsAround(tx, assetId, date) };
    });

    await this.#afterCommit(assetId, date, result);
    return result;
  }

  /** Removes a correction: the raw close applies again. */
  async remove(input: z.input<typeof removalInput>): Promise<CorrectionResult> {
    const { assetId, date } = removalInput.parse(input);

    const result = await this.#db.transaction(async (tx) => {
      await lockAssetHistory(tx, assetId);
      const deleted = await tx.execute(sql`
        delete from asset_price_corrections
        where asset_id = ${assetId} and date = ${date}::date
        returning 1
      `);
      const removed = deleted.rows.length > 0;
      return {
        outcome: removed ? ('removed' as const) : ('not_found' as const),
        closeChanged: removed,
        jumps: await this.#jumpsAround(tx, assetId, date),
      };
    });

    await this.#afterCommit(assetId, date, result);
    return result;
  }

  // The pairs (previous, date) and (date, next) both end on or after `date`.
  #jumpsAround(tx: Parameters<typeof detectPriceJumps>[0], assetId: string, date: string) {
    return detectPriceJumps(tx, assetId, { threshold: this.#jumpThreshold, from: date });
  }

  async #afterCommit(assetId: string, date: string, result: CorrectionResult): Promise<void> {
    logPriceJumps(this.#logger, assetId, this.#jumpThreshold, result.jumps);
    if (result.closeChanged && this.#onHistoryChanged) {
      await this.#onHistoryChanged({ assetId, earliestChangedDate: date });
    }
  }
}

import { ASSET_TYPES, PROVIDER_SYMBOL_STATUSES } from '@capiturtle/shared';
import { sql } from 'drizzle-orm';
import {
  char,
  check,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

// Enum values come from @capiturtle/shared: the API, the app and the
// database share one list. Adding a value needs a new migration.
export const assetType = pgEnum('asset_type', ASSET_TYPES);
export const providerSymbolStatus = pgEnum('provider_symbol_status', PROVIDER_SYMBOL_STATUSES);

/**
 * The asset referential, shared by every user: an asset exists once per place
 * of listing. User data (orders, watchlist) will reference `assets.id`.
 */
export const assets = pgTable(
  'assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    isin: char('isin', { length: 12 }).notNull(),
    /** Ticker on its place, e.g. `CW8`. */
    ticker: text('ticker').notNull(),
    /** ISO 10383 code of the place of listing, e.g. `XPAR`. */
    mic: char('mic', { length: 4 }).notNull(),
    /** ISO 4217 code, e.g. `EUR`. */
    currency: char('currency', { length: 3 }).notNull(),
    name: text('name').notNull(),
    type: assetType('type').notNull(),
    /** Alpha Vantage symbol, e.g. `CW8.PAR`. Null while unresolved. */
    providerSymbol: text('provider_symbol'),
    providerSymbolStatus: providerSymbolStatus('provider_symbol_status').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique('assets_isin_mic_unique').on(table.isin, table.mic),
    index('assets_provider_symbol_idx').on(table.providerSymbol),
    // Last line of defence behind the shared Zod schemas.
    check('assets_isin_format', sql`${table.isin} ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'`),
    check('assets_mic_format', sql`${table.mic} ~ '^[A-Z0-9]{4}$'`),
    check('assets_currency_format', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check(
      'assets_resolved_has_symbol',
      sql`${table.providerSymbolStatus} <> 'resolved' OR ${table.providerSymbol} IS NOT NULL`,
    ),
  ],
);

export type AssetRow = typeof assets.$inferSelect;
export type NewAssetRow = typeof assets.$inferInsert;

export const PRICE_GRANULARITIES = ['daily', 'weekly'] as const;
export type PriceGranularity = (typeof PRICE_GRANULARITIES)[number];
export const priceGranularity = pgEnum('price_granularity', PRICE_GRANULARITIES);

/**
 * Raw closes as the provider sent them, in three layers (ADR 0002, ADR 0007):
 * weekly since the listing, daily over the last 100 sessions, then one daily
 * close accumulated per session. Prices only, never performances.
 *
 * A weekly row survives only as the latest row of its ISO week: a daily close
 * on the same date turns it into a daily row, a later close of the same week
 * removes it. Never corrected in place: see `assetPriceCorrections`.
 */
export const assetPrices = pgTable(
  'asset_prices',
  {
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    /** Trading date of the exchange. Read as a YYYY-MM-DD string, never a Date. */
    date: date('date', { mode: 'string' }).notNull(),
    /** Exact decimal, read as a string; unconstrained scale keeps "707.5400". */
    close: numeric('close').notNull(),
    granularity: priceGranularity('granularity').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: 'asset_prices_pkey', columns: [table.assetId, table.date] }),
    check('asset_prices_close_positive', sql`${table.close} > 0`),
  ],
);

/**
 * Manual corrections of an erroneous raw close (never a share split: splits
 * adjust quantities, not prices). Imports never write here, so a correction
 * survives every reload of the last 100 sessions. Effective close:
 * the correction when there is one, the raw close otherwise.
 */
export const assetPriceCorrections = pgTable(
  'asset_price_corrections',
  {
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    date: date('date', { mode: 'string' }).notNull(),
    close: numeric('close').notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    primaryKey({ name: 'asset_price_corrections_pkey', columns: [table.assetId, table.date] }),
    check('asset_price_corrections_close_positive', sql`${table.close} > 0`),
    check('asset_price_corrections_reason_not_blank', sql`btrim(${table.reason}) <> ''`),
  ],
);

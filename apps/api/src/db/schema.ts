import { ASSET_TYPES, PROVIDER_SYMBOL_STATUSES } from '@capiturtle/shared';
import { sql } from 'drizzle-orm';
import {
  char,
  check,
  index,
  pgEnum,
  pgTable,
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

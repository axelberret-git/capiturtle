import { z } from 'zod';

/** At most this many assets per call to `GET /quotes`. */
export const MAX_QUOTE_ASSET_IDS = 50;

/** Exact decimal as a string: never a float, in JSON as in Valkey. */
export const decimalStringSchema = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/)
  .meta({ description: 'Exact decimal, as a string', example: '14.85' });

/**
 * `GET /quotes?assetIds=<uuid>,<uuid>`: asset ids separated by commas,
 * duplicates ignored, 1 to 50 of them.
 */
export const quotesQuerySchema = z.object({
  assetIds: z
    .string()
    .meta({ description: 'Asset ids (UUID) separated by commas, 50 at most' })
    .transform((value) => [...new Set(value.split(',').map((id) => id.trim()))])
    .pipe(z.array(z.uuid()).min(1).max(MAX_QUOTE_ASSET_IDS)),
});
export type QuotesQuery = z.infer<typeof quotesQuerySchema>;

/**
 * Latest close of an asset. Never real time: `asOf` is the date of the close.
 * Every field is null for a known asset without any close yet.
 */
export const quoteSchema = z.object({
  assetId: z.uuid(),
  /** Latest close, daily or weekly. */
  price: decimalStringSchema.nullable(),
  /** price − previous daily close. Null without two daily closes. */
  change: decimalStringSchema.nullable(),
  /** A percentage, 4 decimals: "0.8147" is +0.8147 %. Null without two daily closes. */
  changePct: decimalStringSchema
    .meta({ description: 'Percentage, 4 decimals: "0.8147" is 0.8147 %' })
    .nullable(),
  /** Date of the close (YYYY-MM-DD), never the time of the request. */
  asOf: z.iso.date().nullable(),
});
export type Quote = z.infer<typeof quoteSchema>;

/** In the order of the request. An unknown asset id is absent. */
export const quotesResponseSchema = z.object({
  quotes: z.array(quoteSchema),
});
export type QuotesResponse = z.infer<typeof quotesResponseSchema>;

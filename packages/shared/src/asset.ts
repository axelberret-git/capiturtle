import { z } from 'zod';

/** Asset types. Extensible: add a value here, then generate a migration. */
export const ASSET_TYPES = ['etf', 'stock', 'fund', 'other'] as const;
export const assetTypeSchema = z.enum(ASSET_TYPES);
export type AssetType = z.infer<typeof assetTypeSchema>;

/**
 * Whether the provider symbol (e.g. `CW8.PAR`) is trusted. `to_verify`: the
 * place could not be converted, or its suffix is not confirmed yet; the
 * symbol search of CAP-35 settles it.
 */
export const PROVIDER_SYMBOL_STATUSES = ['resolved', 'to_verify'] as const;
export const providerSymbolStatusSchema = z.enum(PROVIDER_SYMBOL_STATUSES);
export type ProviderSymbolStatus = z.infer<typeof providerSymbolStatusSchema>;

const ISIN_FORMAT = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

/**
 * ISIN check digit (ISO 6166): letters become two digits (A = 10 … Z = 35),
 * then the Luhn algorithm runs on the whole digit string, check digit included.
 */
export function hasValidIsinCheckDigit(isin: string): boolean {
  if (!ISIN_FORMAT.test(isin)) return false;
  const digits = [...isin].map((char) => Number.parseInt(char, 36).toString()).join('');
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    // Rightmost digit first: every second digit from the right is doubled.
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export const isinSchema = z
  .string()
  .regex(ISIN_FORMAT, 'ISIN : 2 lettres, 9 caractères alphanumériques et 1 chiffre')
  .refine(hasValidIsinCheckDigit, 'ISIN : clé de contrôle invalide');

/** ISO 10383 market identifier code, e.g. `XPAR`. */
export const micSchema = z.string().regex(/^[A-Z0-9]{4}$/, 'Code MIC : 4 caractères');

/** ISO 4217 currency code, e.g. `EUR`. */
export const currencySchema = z.string().regex(/^[A-Z]{3}$/, 'Devise : 3 lettres');

const assetFields = {
  isin: isinSchema,
  ticker: z.string().trim().min(1),
  mic: micSchema,
  currency: currencySchema,
  name: z.string().trim().min(1),
  type: assetTypeSchema,
  providerSymbol: z.string().min(1).nullable(),
  providerSymbolStatus: providerSymbolStatusSchema,
};

/** A resolved provider symbol is never missing (also a database constraint). */
function resolvedHasSymbol(asset: {
  providerSymbol: string | null;
  providerSymbolStatus: ProviderSymbolStatus;
}): boolean {
  return asset.providerSymbolStatus !== 'resolved' || asset.providerSymbol !== null;
}

const resolvedHasSymbolIssue = {
  message: 'Un symbole fournisseur résolu ne peut pas être vide',
  path: ['providerSymbol'],
};

/** An asset as the API returns it. Assets are shared by every user. */
export const assetSchema = z
  .object({
    id: z.uuid(),
    ...assetFields,
    createdAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
  })
  .refine(resolvedHasSymbol, resolvedHasSymbolIssue);
export type Asset = z.infer<typeof assetSchema>;

/** An asset to create. Unique on ISIN + place of listing (MIC). */
export const newAssetSchema = z
  .object(assetFields)
  .refine(resolvedHasSymbol, resolvedHasSymbolIssue);
export type NewAsset = z.infer<typeof newAssetSchema>;

import { newAssetSchema, type NewAsset } from '@capiturtle/shared';
import { deriveProviderSymbol } from '../../modules/assets/provider-symbol.js';
import type { Database } from '../client.js';
import { assets } from '../schema.js';

interface SeedListing {
  isin: string;
  ticker: string;
  name: string;
}

// S&P 500 and MSCI World ETFs listed on Euronext Paris, in euros.
// ISINs pass the check digit (asserted by newAssetSchema below).
const EURONEXT_PARIS_ETFS: readonly SeedListing[] = [
  { isin: 'LU1681043599', ticker: 'CW8', name: 'Amundi MSCI World UCITS ETF' },
  { isin: 'FR0011869353', ticker: 'EWLD', name: 'Amundi PEA Monde (MSCI World) UCITS ETF' },
  { isin: 'FR0011550185', ticker: 'ESE', name: 'BNP Paribas Easy S&P 500 UCITS ETF' },
  { isin: 'FR0011871128', ticker: 'PSP5', name: 'Amundi PEA S&P 500 UCITS ETF' },
];

export function seedAssets(): NewAsset[] {
  return EURONEXT_PARIS_ETFS.map((listing) => {
    // The OpenFIGI exchange code, as CAP-35 will receive it.
    const derived = deriveProviderSymbol(listing.ticker, 'FP');
    if (derived.mic === null) throw new Error('Euronext Paris is missing from the place table');
    return newAssetSchema.parse({
      ...listing,
      mic: derived.mic,
      currency: 'EUR',
      type: 'etf',
      providerSymbol: derived.providerSymbol,
      providerSymbolStatus: derived.status,
    });
  });
}

/**
 * Idempotent: an asset already present (same ISIN and place) is left as it
 * is, so a manual correction is never overwritten. Returns the inserted count.
 */
export async function insertSeedAssets(db: Database): Promise<number> {
  const inserted = await db
    .insert(assets)
    .values(seedAssets())
    .onConflictDoNothing({ target: [assets.isin, assets.mic] })
    .returning({ id: assets.id });
  return inserted.length;
}

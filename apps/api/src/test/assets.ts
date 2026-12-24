import type { NewAsset } from '@capiturtle/shared';
import type { Database } from '../db/client.js';
import { assets } from '../db/schema.js';

export const CW8: NewAsset = {
  isin: 'LU1681043599',
  ticker: 'CW8',
  mic: 'XPAR',
  currency: 'EUR',
  name: 'Amundi MSCI World UCITS ETF',
  type: 'etf',
  providerSymbol: 'CW8.PAR',
  providerSymbolStatus: 'resolved',
};

export async function insertAsset(db: Database, asset: NewAsset = CW8): Promise<string> {
  const [row] = await db.insert(assets).values(asset).returning({ id: assets.id });
  if (!row) throw new Error('Asset not inserted');
  return row.id;
}

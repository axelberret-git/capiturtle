import { describe, expect, it } from 'vitest';
import { assetTypeSchema, hasValidIsinCheckDigit, isinSchema, newAssetSchema } from './asset.js';

describe('isinSchema', () => {
  it('accepts valid ISINs, letters in the body included', () => {
    for (const isin of ['US0378331005', 'FR0011869353', 'LU1681043599', 'IE00B4L5Y983']) {
      expect(isinSchema.parse(isin)).toBe(isin);
    }
  });

  it('rejects a wrong length', () => {
    expect(isinSchema.safeParse('US037833100').success).toBe(false);
    expect(isinSchema.safeParse('US03783310055').success).toBe(false);
  });

  it('rejects a wrong check digit', () => {
    expect(hasValidIsinCheckDigit('US0378331006')).toBe(false);
    expect(isinSchema.safeParse('FR0011869354').success).toBe(false);
  });

  it('rejects a malformed ISIN', () => {
    // Lower case, digits in the country code, letter as check digit.
    for (const isin of ['us0378331005', '120378331005', 'US037833100A']) {
      expect(isinSchema.safeParse(isin).success).toBe(false);
    }
  });

  it('catches a swap of two adjacent digits', () => {
    expect(hasValidIsinCheckDigit('US0373831005')).toBe(false);
  });
});

describe('newAssetSchema', () => {
  const asset = {
    isin: 'LU1681043599',
    ticker: 'CW8',
    mic: 'XPAR',
    currency: 'EUR',
    name: 'Amundi MSCI World UCITS ETF',
    type: 'etf',
    providerSymbol: 'CW8.PAR',
    providerSymbolStatus: 'resolved',
  } as const;

  it('accepts a resolved asset', () => {
    expect(newAssetSchema.parse(asset)).toEqual(asset);
  });

  it('accepts an asset whose symbol is to verify, without symbol', () => {
    const toVerify = { ...asset, providerSymbol: null, providerSymbolStatus: 'to_verify' };
    expect(newAssetSchema.safeParse(toVerify).success).toBe(true);
  });

  it('rejects a resolved asset without symbol', () => {
    expect(newAssetSchema.safeParse({ ...asset, providerSymbol: null }).success).toBe(false);
  });

  it('rejects an unknown asset type, a bad MIC or a bad currency', () => {
    expect(assetTypeSchema.safeParse('crypto').success).toBe(false);
    expect(newAssetSchema.safeParse({ ...asset, mic: 'PAR' }).success).toBe(false);
    expect(newAssetSchema.safeParse({ ...asset, currency: 'eur' }).success).toBe(false);
  });
});

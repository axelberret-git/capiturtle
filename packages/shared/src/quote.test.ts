import { describe, expect, it } from 'vitest';
import { MAX_QUOTE_ASSET_IDS, quoteSchema, quotesQuerySchema } from './quote.js';

const A = '2b3d9bf7-3041-45a6-ae3e-1ff89b603fc0';
const B = '6652b95c-3ed8-4cea-83ef-da57ac1c98d9';

const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;

describe('quotesQuerySchema', () => {
  it('splits the ids and ignores duplicates and spaces', () => {
    expect(quotesQuerySchema.parse({ assetIds: `${A}, ${B},${A}` })).toEqual({ assetIds: [A, B] });
  });

  it.each(['', 'not-a-uuid', `${A},`, `${A},42`])('rejects %j', (assetIds) => {
    expect(quotesQuerySchema.safeParse({ assetIds }).success).toBe(false);
  });

  it('rejects a missing parameter', () => {
    expect(quotesQuerySchema.safeParse({}).success).toBe(false);
  });

  it(`accepts ${MAX_QUOTE_ASSET_IDS} ids, not one more`, () => {
    const ids = (count: number) =>
      Array.from({ length: count }, (_, index) => uuid(index)).join(',');
    expect(quotesQuerySchema.safeParse({ assetIds: ids(MAX_QUOTE_ASSET_IDS) }).success).toBe(true);
    expect(quotesQuerySchema.safeParse({ assetIds: ids(MAX_QUOTE_ASSET_IDS + 1) }).success).toBe(
      false,
    );
  });
});

describe('quoteSchema', () => {
  it('takes decimals as strings only', () => {
    const quote = {
      assetId: A,
      price: '14.85',
      change: '-0.12',
      changePct: '-0.8017',
      asOf: '2026-12-23',
    };
    expect(quoteSchema.parse(quote)).toEqual(quote);
    expect(quoteSchema.safeParse({ ...quote, price: 14.85 }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...quote, price: '1e3' }).success).toBe(false);
  });

  it('accepts an asset without any close', () => {
    const empty = { assetId: A, price: null, change: null, changePct: null, asOf: null };
    expect(quoteSchema.parse(empty)).toEqual(empty);
  });
});

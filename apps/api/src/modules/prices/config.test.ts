import { describe, expect, it } from 'vitest';
import { loadPriceHistoryConfig } from './config.js';

describe('loadPriceHistoryConfig', () => {
  it('defaults the jump threshold to 30 %', () => {
    expect(loadPriceHistoryConfig({})).toEqual({ jumpThreshold: '0.30' });
    expect(loadPriceHistoryConfig({ MARKET_DATA_PRICE_JUMP_THRESHOLD: '' })).toEqual({
      jumpThreshold: '0.30',
    });
  });

  it('keeps a custom threshold as an exact decimal string', () => {
    expect(loadPriceHistoryConfig({ MARKET_DATA_PRICE_JUMP_THRESHOLD: ' 0.25 ' })).toEqual({
      jumpThreshold: '0.25',
    });
  });

  it('rejects a threshold that is not a positive decimal', () => {
    for (const value of ['abc', '0', '0.00', '-0.3', '30%', '0,3']) {
      expect(() => loadPriceHistoryConfig({ MARKET_DATA_PRICE_JUMP_THRESHOLD: value })).toThrow(
        /MARKET_DATA_PRICE_JUMP_THRESHOLD/,
      );
    }
  });
});

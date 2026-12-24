import { describe, expect, it } from 'vitest';
import { deriveProviderSymbol, PLACES } from './provider-symbol.js';

describe('deriveProviderSymbol', () => {
  it('resolves an Euronext Paris listing from its OpenFIGI code or its MIC', () => {
    const expected = { mic: 'XPAR', providerSymbol: 'CW8.PAR', status: 'resolved' };
    expect(deriveProviderSymbol('CW8', 'FP')).toEqual(expected);
    expect(deriveProviderSymbol('CW8', 'XPAR')).toEqual(expected);
  });

  it('normalizes case and surrounding spaces', () => {
    expect(deriveProviderSymbol(' ewld ', ' fp ')).toEqual({
      mic: 'XPAR',
      providerSymbol: 'EWLD.PAR',
      status: 'resolved',
    });
  });

  it('builds an Euronext Amsterdam symbol, to verify until its suffix is confirmed', () => {
    expect(deriveProviderSymbol('IWDA', 'NA')).toEqual({
      mic: 'XAMS',
      providerSymbol: 'IWDA.AMS',
      status: 'to_verify',
    });
    expect(deriveProviderSymbol('IWDA', 'XAMS').mic).toBe('XAMS');
  });

  it('marks an unknown place to verify, without symbol', () => {
    expect(deriveProviderSymbol('SPEA', 'GY')).toEqual({
      mic: null,
      providerSymbol: null,
      status: 'to_verify',
    });
  });

  it('never maps the look-alike codes PA (Pakistan) and AS (Buenos Aires)', () => {
    expect(deriveProviderSymbol('CW8', 'PA').mic).toBeNull();
    expect(deriveProviderSymbol('CW8', 'AS').mic).toBeNull();
  });

  it('marks an empty or unusable ticker to verify, keeping the known place', () => {
    for (const ticker of ['', '   ', null, undefined, 'BRK B', 'CW8/']) {
      expect(deriveProviderSymbol(ticker, 'FP')).toEqual({
        mic: 'XPAR',
        providerSymbol: null,
        status: 'to_verify',
      });
    }
  });

  it('marks a missing place code to verify', () => {
    for (const code of ['', null, undefined]) {
      expect(deriveProviderSymbol('CW8', code).status).toBe('to_verify');
    }
  });

  it('keeps codes unique across the place table', () => {
    const codes = PLACES.flatMap((place) => [place.openFigiExchCode, place.mic]);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

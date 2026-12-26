import { describe, expect, it } from 'vitest';
import { loadWorkerConfig } from './config.js';

const KEY = 'test-key-not-a-secret';

describe('loadWorkerConfig', () => {
  it('applies the defaults', () => {
    expect(loadWorkerConfig({ ALPHA_VANTAGE_API_KEY: KEY })).toEqual({
      alphaVantageApiKey: KEY,
      refreshTime: '22:00',
      providerRetryDelayMs: 60_000,
    });
  });

  it('reads the refresh time and the retry delay, 0 included', () => {
    expect(
      loadWorkerConfig({
        ALPHA_VANTAGE_API_KEY: KEY,
        MARKET_DATA_REFRESH_TIME: '18:45',
        MARKET_DATA_PROVIDER_RETRY_DELAY_MS: '0',
      }),
    ).toMatchObject({ refreshTime: '18:45', providerRetryDelayMs: 0 });
  });

  it('treats empty values as unset', () => {
    expect(
      loadWorkerConfig({
        ALPHA_VANTAGE_API_KEY: KEY,
        MARKET_DATA_REFRESH_TIME: '',
        MARKET_DATA_PROVIDER_RETRY_DELAY_MS: '',
      }),
    ).toMatchObject({ refreshTime: '22:00', providerRetryDelayMs: 60_000 });
  });

  it('requires the API key', () => {
    expect(() => loadWorkerConfig({})).toThrow(/ALPHA_VANTAGE_API_KEY/);
    expect(() => loadWorkerConfig({ ALPHA_VANTAGE_API_KEY: '  ' })).toThrow(
      /ALPHA_VANTAGE_API_KEY/,
    );
  });

  it.each(['24:00', '9:30', '22h00', '22:60'])('rejects the refresh time %s', (time) => {
    expect(() =>
      loadWorkerConfig({ ALPHA_VANTAGE_API_KEY: KEY, MARKET_DATA_REFRESH_TIME: time }),
    ).toThrow(/MARKET_DATA_REFRESH_TIME/);
  });

  it.each(['-1', '1.5', 'soon'])('rejects the retry delay %s', (delay) => {
    expect(() =>
      loadWorkerConfig({ ALPHA_VANTAGE_API_KEY: KEY, MARKET_DATA_PROVIDER_RETRY_DELAY_MS: delay }),
    ).toThrow(/MARKET_DATA_PROVIDER_RETRY_DELAY_MS/);
  });

  it('never repeats a value in its error', () => {
    expect(() =>
      loadWorkerConfig({ ALPHA_VANTAGE_API_KEY: KEY, MARKET_DATA_REFRESH_TIME: 'secret-ish' }),
    ).toThrow(expect.objectContaining({ message: expect.not.stringContaining('secret-ish') }));
  });
});

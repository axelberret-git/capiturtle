import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { BudgetDecision, BudgetTracker } from '../budget-tracker.js';
import { FakeBudgetTracker } from '../fake-budget-tracker.js';
import {
  InvalidProviderResponseError,
  MarketDataError,
  ProviderRestrictedError,
  ProviderUnavailableError,
  QuotaExceededError,
  UnknownSymbolError,
} from '../market-data-errors.js';
import { AlphaVantageProvider, type FetchFn } from './alpha-vantage-provider.js';

const API_KEY = 'TESTKEY123';

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8');
}

function json(body: string, status = 200): Response {
  return new Response(body, { status, headers: { 'content-type': 'application/json' } });
}

function timeoutError(): Error {
  const error = new Error('The operation was aborted due to timeout');
  error.name = 'TimeoutError';
  return error;
}

/** Each call consumes the next scripted outcome: a Response, or an Error to throw. */
function scriptedFetch(...outcomes: (Response | Error)[]) {
  return vi.fn<FetchFn>(() => {
    const next = outcomes.shift();
    if (next === undefined) throw new Error('Unexpected extra HTTP request');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
}

function setup(
  fetchFn: ReturnType<typeof scriptedFetch>,
  budget: BudgetTracker = new FakeBudgetTracker(),
) {
  const sleep = vi.fn((_ms: number) => Promise.resolve());
  const provider = new AlphaVantageProvider({
    apiKey: API_KEY,
    budget,
    fetch: fetchFn,
    sleep,
    random: () => 0.5,
  });
  return { provider, sleep };
}

function requestedUrl(fetchFn: ReturnType<typeof scriptedFetch>, call = 0): URL {
  const args = fetchFn.mock.calls[call];
  if (!args) throw new Error(`No HTTP request #${call}`);
  return new URL(args[0]);
}

async function captureError(promise: Promise<unknown>): Promise<MarketDataError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof MarketDataError) return error;
    throw error;
  }
  throw new Error('Expected the promise to reject');
}

describe('AlphaVantageProvider', () => {
  describe('getDailyHistory', () => {
    it('returns closes sorted by ascending date, as exact strings', async () => {
      const fetchFn = scriptedFetch(json(fixture('daily-cw8')));
      const { provider } = setup(fetchFn);

      await expect(provider.getDailyHistory('CW8.PAR')).resolves.toEqual([
        { date: '2026-08-05', close: '697.7700' },
        { date: '2026-12-21', close: '693.8600' },
        { date: '2026-12-22', close: '707.5400' },
      ]);
    });

    it('requests the compact daily series of the encoded symbol', async () => {
      const fetchFn = scriptedFetch(json(fixture('daily-cw8')));
      const { provider } = setup(fetchFn);

      await provider.getDailyHistory('CW8.PAR');

      const url = requestedUrl(fetchFn);
      expect(url.origin + url.pathname).toBe('https://www.alphavantage.co/query');
      expect(url.searchParams.get('function')).toBe('TIME_SERIES_DAILY');
      expect(url.searchParams.get('outputsize')).toBe('compact');
      expect(url.searchParams.get('symbol')).toBe('CW8.PAR');
      expect(url.searchParams.get('apikey')).toBe(API_KEY);
    });

    it('encodes symbols with reserved characters', async () => {
      const fetchFn = scriptedFetch(json(fixture('daily-cw8')));
      const { provider } = setup(fetchFn);

      await provider.getDailyHistory('A&B=C D');

      const raw = fetchFn.mock.calls[0]?.[0] ?? '';
      expect(raw).toContain('symbol=A%26B%3DC+D');
      expect(requestedUrl(fetchFn).searchParams.get('symbol')).toBe('A&B=C D');
    });

    it('does not take the "Information" field of "Meta Data" for an error', async () => {
      const fetchFn = scriptedFetch(json(fixture('daily-cw8')));
      const { provider } = setup(fetchFn);

      await expect(provider.getDailyHistory('CW8.PAR')).resolves.toHaveLength(3);
    });

    it('rejects a close that is not an unsigned decimal string', async () => {
      const body = JSON.stringify({
        'Time Series (Daily)': { '2026-12-22': { '4. close': '6.1e2' } },
      });
      const fetchFn = scriptedFetch(json(body));
      const { provider } = setup(fetchFn);

      await expect(provider.getDailyHistory('CW8.PAR')).rejects.toBeInstanceOf(
        InvalidProviderResponseError,
      );
    });

    it('rejects a numeric close, which would already have lost precision', async () => {
      const body = JSON.stringify({
        'Time Series (Daily)': { '2026-12-22': { '4. close': 614.33 } },
      });
      const fetchFn = scriptedFetch(json(body));
      const { provider } = setup(fetchFn);

      await expect(provider.getDailyHistory('CW8.PAR')).rejects.toBeInstanceOf(
        InvalidProviderResponseError,
      );
    });
  });

  describe('getWeeklyHistory', () => {
    it('requests the weekly series and returns ascending closes', async () => {
      const fetchFn = scriptedFetch(json(fixture('weekly-cw8')));
      const { provider } = setup(fetchFn);

      await expect(provider.getWeeklyHistory('CW8.PAR')).resolves.toEqual([
        { date: '2009-07-20', close: '85.1500' },
        { date: '2026-12-18', close: '693.8600' },
        // Current, unfinished week: dated on its last session, a Tuesday here.
        { date: '2026-12-22', close: '707.5400' },
      ]);

      const url = requestedUrl(fetchFn);
      expect(url.searchParams.get('function')).toBe('TIME_SERIES_WEEKLY');
      expect(url.searchParams.get('symbol')).toBe('CW8.PAR');
      expect(url.searchParams.has('outputsize')).toBe(false);
    });
  });

  describe('searchSymbols', () => {
    it('maps every match, in the provider order', async () => {
      const fetchFn = scriptedFetch(json(fixture('search-spea')));
      const { provider } = setup(fetchFn);

      const matches = await provider.searchSymbols('SPEA');

      // The provider does not rank the expected asset first: SPEA.FRK (Saipem) comes before.
      expect(matches.map((match) => match.symbol)).toEqual(['SPEA.FRK', 'SPEA.PAR', 'SPRX']);
      expect(matches[1]).toEqual({
        symbol: 'SPEA.PAR',
        name: 'iShares S&P 500 Swap PEA UCITS ETF EUR (Acc)',
        type: 'ETF',
        region: 'Paris',
        currency: 'EUR',
      });

      const url = requestedUrl(fetchFn);
      expect(url.searchParams.get('function')).toBe('SYMBOL_SEARCH');
      expect(url.searchParams.get('keywords')).toBe('SPEA');
    });

    it('returns an empty list when nothing matches', async () => {
      const fetchFn = scriptedFetch(json(fixture('search-empty')));
      const { provider } = setup(fetchFn);

      await expect(provider.searchSymbols('ZZZZ')).resolves.toEqual([]);
    });
  });

  describe('retries', () => {
    it.each([
      ['a timeout', timeoutError()],
      ['a network error', new TypeError('fetch failed')],
      ['a 5xx', json('{}', 503)],
    ])('tries again after %s, then succeeds', async (_label, failure) => {
      const fetchFn = scriptedFetch(failure, json(fixture('daily-cw8')));
      const { provider, sleep } = setup(fetchFn);

      await expect(provider.getDailyHistory('CW8.PAR')).resolves.toHaveLength(3);
      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(sleep).toHaveBeenCalledTimes(1);
    });

    it('makes 3 requests at most, with exponential delays, then raises ProviderUnavailableError', async () => {
      const fetchFn = scriptedFetch(json('', 502), timeoutError(), json('', 500));
      const { provider, sleep } = setup(fetchFn);

      const error = await captureError(provider.getDailyHistory('CW8.PAR'));

      expect(error).toBeInstanceOf(ProviderUnavailableError);
      expect(error.code).toBe('PROVIDER_UNAVAILABLE');
      expect(error.message).toContain('HTTP 500');
      expect(fetchFn).toHaveBeenCalledTimes(3);
      // random() = 0.5 adds 125 ms of jitter to 1 s, then 2 s.
      expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1_125, 2_125]);
    });

    it('passes a timeout signal to every attempt', async () => {
      const fetchFn = scriptedFetch(json(fixture('daily-cw8')));
      const { provider } = setup(fetchFn);

      await provider.getDailyHistory('CW8.PAR');

      expect(fetchFn.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
    });
  });

  describe('errors that are never retried', () => {
    it.each([
      ['a daily quota notice', json(fixture('information-daily-quota')), QuotaExceededError],
      ['a burst limit notice', json(fixture('information-burst-limit')), QuotaExceededError],
      ['an HTTP 429', json('{}', 429), QuotaExceededError],
      ['a premium endpoint notice', json(fixture('information-premium')), ProviderRestrictedError],
      [
        'a premium feature notice',
        json(fixture('information-premium-feature')),
        ProviderRestrictedError,
      ],
      ['an unknown notice', json('{"Information":"Something new."}'), ProviderRestrictedError],
      ['an invalid API key', json(fixture('error-invalid-api-key')), ProviderRestrictedError],
      ['an unknown symbol', json(fixture('error-unknown-symbol')), UnknownSymbolError],
      ['an HTTP 404', json('{}', 404), InvalidProviderResponseError],
      ['a body that is not JSON', json('<html>oops</html>'), InvalidProviderResponseError],
      ['an empty object', json('{}'), InvalidProviderResponseError],
    ])('raises on %s after a single request', async (_label, response, errorClass) => {
      const fetchFn = scriptedFetch(response);
      const { provider, sleep } = setup(fetchFn);

      await expect(provider.getDailyHistory('CW8.PAR')).rejects.toBeInstanceOf(errorClass);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(sleep).not.toHaveBeenCalled();
    });

    it('reports the quota scope announced by the provider', async () => {
      const daily = await captureError(
        setup(scriptedFetch(json(fixture('information-daily-quota')))).provider.getDailyHistory(
          'CW8.PAR',
        ),
      );
      const burst = await captureError(
        setup(scriptedFetch(json(fixture('information-burst-limit')))).provider.getDailyHistory(
          'CW8.PAR',
        ),
      );

      expect(daily).toMatchObject({ code: 'QUOTA_EXCEEDED', scope: 'day', source: 'provider' });
      expect(burst).toMatchObject({ code: 'QUOTA_EXCEEDED', scope: 'minute', source: 'provider' });
    });

    it('names the unknown symbol', async () => {
      const error = await captureError(
        setup(scriptedFetch(json(fixture('error-unknown-symbol')))).provider.getWeeklyHistory(
          'NOPE.PAR',
        ),
      );

      expect(error).toMatchObject({ code: 'UNKNOWN_SYMBOL', symbol: 'NOPE.PAR' });
    });

    it('treats an "Error Message" on SYMBOL_SEARCH as an invalid response, not an unknown symbol', async () => {
      const { provider } = setup(scriptedFetch(json(fixture('error-unknown-symbol'))));

      await expect(provider.searchSymbols('')).rejects.toBeInstanceOf(InvalidProviderResponseError);
    });
  });

  describe('budget', () => {
    it('consumes one request before each attempt, retries included', async () => {
      const budget = new FakeBudgetTracker();
      const spy = vi.spyOn(budget, 'tryConsume');
      const fetchFn = scriptedFetch(json('', 503), json('', 503), json(fixture('daily-cw8')));
      const { provider } = setup(fetchFn, budget);

      await provider.getDailyHistory('CW8.PAR');

      expect(spy).toHaveBeenCalledTimes(3);
      expect(spy.mock.calls.every(([cost]) => cost === 1)).toBe(true);
      expect(budget.consumed).toBe(3);
    });

    it('checks the budget before the HTTP request, not after', async () => {
      const order: string[] = [];
      const budget: BudgetTracker = {
        tryConsume: () => {
          order.push('budget');
          return Promise.resolve({ allowed: true });
        },
      };
      const fetchFn = vi.fn<FetchFn>(() => {
        order.push('http');
        return Promise.resolve(json(fixture('daily-cw8')));
      });
      const provider = new AlphaVantageProvider({ apiKey: API_KEY, budget, fetch: fetchFn });

      await provider.getDailyHistory('CW8.PAR');

      expect(order).toEqual(['budget', 'http']);
    });

    it.each<[BudgetDecision & { allowed: false }]>([
      [{ allowed: false, scope: 'minute' }],
      [{ allowed: false, scope: 'day' }],
    ])('sends no request when refused, and passes on the scope ($scope)', async (decision) => {
      const budget: BudgetTracker = { tryConsume: () => Promise.resolve(decision) };
      const fetchFn = scriptedFetch();
      const { provider } = setup(fetchFn, budget);

      const error = await captureError(provider.getDailyHistory('CW8.PAR'));

      expect(error).toMatchObject({
        code: 'QUOTA_EXCEEDED',
        scope: decision.scope,
        source: 'budget',
      });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('stops retrying when the budget runs out during a retry', async () => {
      const budget = new FakeBudgetTracker({ limit: 1, exhaustedScope: 'day' });
      const fetchFn = scriptedFetch(json('', 503));
      const { provider } = setup(fetchFn, budget);

      const error = await captureError(provider.getDailyHistory('CW8.PAR'));

      expect(error).toMatchObject({ code: 'QUOTA_EXCEEDED', scope: 'day', source: 'budget' });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
  });

  describe('API key confidentiality', () => {
    it.each([
      ['a daily quota notice quoting the key', () => json(fixture('information-daily-quota'))],
      ['an invalid key', () => json(fixture('error-invalid-api-key'))],
      [
        'a notice that echoes the key',
        () => json(`{"Information":"Unknown issue with ${API_KEY}."}`),
      ],
      [
        'a network error that quotes the URL',
        () => new TypeError(`fetch failed for ?apikey=${API_KEY}`),
      ],
      ['an unreadable body', () => json(`not json ${API_KEY}`)],
    ])('never puts the key in the error after %s', async (_label, outcome) => {
      const fetchFn = scriptedFetch(outcome(), outcome(), outcome());
      const { provider } = setup(fetchFn);

      const error = await captureError(provider.getDailyHistory('CW8.PAR'));

      expect(error.message).not.toContain(API_KEY);
      expect(String(error.stack)).not.toContain(API_KEY);
      expect(JSON.stringify(error)).not.toContain(API_KEY);
    });
  });

  it('refuses an empty API key', () => {
    expect(
      () => new AlphaVantageProvider({ apiKey: ' ', budget: new FakeBudgetTracker() }),
    ).toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import { classifyNotice, isApiKeyError, sanitizeProviderText } from './notices.js';

describe('classifyNotice', () => {
  it('recognises the daily quota', () => {
    expect(
      classifyNotice(
        'We have detected your API key as X and our standard API rate limit is 25 requests per day. ' +
          'Please subscribe to any of the premium plans to instantly remove all daily rate limits.',
      ),
    ).toEqual({ kind: 'quota', scope: 'day' });
  });

  it('recognises the burst limit as a minute quota, even when it mentions the daily one', () => {
    expect(
      classifyNotice(
        'Please consider spreading out your free API requests more sparingly (1 request per second). ' +
          'You may subscribe to lift the free key rate limit (25 requests per day).',
      ),
    ).toEqual({ kind: 'quota', scope: 'minute' });
  });

  it('recognises the legacy per-minute note', () => {
    expect(
      classifyNotice(
        'Our standard API call frequency is 5 calls per minute and 500 calls per day.',
      ),
    ).toEqual({ kind: 'quota', scope: 'minute' });
  });

  it('recognises premium endpoints and features', () => {
    expect(classifyNotice('This is a premium endpoint. You may subscribe...')).toEqual({
      kind: 'premium',
    });
    expect(
      classifyNotice(
        'The outputsize=full parameter value is a premium feature for TIME_SERIES_DAILY.',
      ),
    ).toEqual({ kind: 'premium' });
  });

  it('returns unknown for any other wording', () => {
    expect(classifyNotice('Something new happened.')).toEqual({ kind: 'unknown' });
  });
});

describe('isApiKeyError', () => {
  it('detects a key problem, not a symbol problem', () => {
    expect(isApiKeyError('the parameter apikey is invalid or missing.')).toBe(true);
    expect(isApiKeyError('Invalid API call. Please retry or visit the documentation.')).toBe(false);
  });
});

describe('sanitizeProviderText', () => {
  it('removes the configured key and any key quoted by the provider', () => {
    const text = sanitizeProviderText(
      'We have detected your API key as OTHERKEY, and SECRET123 again.',
      'SECRET123',
    );
    expect(text).not.toContain('SECRET123');
    expect(text).not.toContain('OTHERKEY');
  });

  it('truncates long texts', () => {
    expect(sanitizeProviderText('a'.repeat(500), 'key').length).toBeLessThanOrEqual(201);
  });
});

import { describe, expect, it } from 'vitest';
import { connectApiValkey } from './api-valkey.js';

describe('connectApiValkey', () => {
  it('logs an outage once, with its cause', async () => {
    const warnings: Record<string, unknown>[] = [];
    // Nothing listens on port 1: the connection is refused, again and again.
    const redis = connectApiValkey('redis://127.0.0.1:1', {
      info: () => undefined,
      warn: (details) => warnings.push(details as Record<string, unknown>),
    });

    await expect(redis.get('any')).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 300));
    redis.disconnect();

    expect(warnings).toEqual([
      { event: 'valkey.unavailable', code: 'ECONNREFUSED', message: expect.stringMatching(/.+/) },
    ]);
  });
});

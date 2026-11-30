import { afterAll, describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@capiturtle/shared';
import { buildApp } from './app.js';

describe('GET /health', () => {
  const app = buildApp();

  afterAll(() => app.close());

  it('returns a payload matching the shared schema', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.safeParse(response.json()).success).toBe(true);
  });
});

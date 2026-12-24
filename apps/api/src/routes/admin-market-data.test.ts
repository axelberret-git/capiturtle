import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { BudgetReport } from '../lib/market-data-budget/budget-report.js';

const TOKEN = 'a'.repeat(40);

const report: BudgetReport = {
  day: '2026-12-24',
  daily: { limit: 25, used: 7, remaining: 18 },
  minute: { capacity: 5, available: 4 },
  quotaReset: { time: '00:00', timeZone: 'America/New_York' },
  pending: {
    total: 0,
    byPriority: { 'held-close': 0, 'new-asset-history': 0, 'watchlist-close': 0 },
  },
  overload: null,
};

function appWithAdmin() {
  const readBudgetReport = vi.fn(() => Promise.resolve(report));
  const app = buildApp({}, { admin: { token: TOKEN, readBudgetReport } });
  return { app, readBudgetReport };
}

const apps: { close(): Promise<unknown> }[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('GET /admin/market-data/budget', () => {
  it('returns the budget report with the right token', async () => {
    const { app } = appWithAdmin();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/admin/market-data/budget',
      headers: { authorization: `Bearer ${TOKEN}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(report);
  });

  it.each([
    ['no header', undefined],
    ['a wrong token', `Bearer ${'b'.repeat(40)}`],
    ['a token prefix', `Bearer ${TOKEN.slice(0, 10)}`],
    ['another scheme', `Basic ${TOKEN}`],
  ])('answers 401 without reading anything, with %s', async (_label, authorization) => {
    const { app, readBudgetReport } = appWithAdmin();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/admin/market-data/budget',
      headers: authorization ? { authorization } : {},
    });

    expect(response.statusCode).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(readBudgetReport).not.toHaveBeenCalled();
  });

  it('does not exist when no admin token is configured', async () => {
    const app = buildApp();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/admin/market-data/budget',
      headers: { authorization: `Bearer ${TOKEN}` },
    });

    expect(response.statusCode).toBe(404);
  });
});

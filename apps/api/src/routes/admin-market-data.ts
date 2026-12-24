import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { BudgetReport } from '../lib/market-data-budget/budget-report.js';

export interface AdminRoutesOptions {
  /**
   * Static bearer token (ADMIN_API_TOKEN), until CAP-4 brings user roles.
   * Without a token the routes are not registered at all: they answer 404.
   */
  token: string;
  readBudgetReport: () => Promise<BudgetReport>;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Constant-time comparison: hashing first gives both sides the same length. */
function isAuthorized(header: string | undefined, token: string): boolean {
  const match = /^Bearer (.+)$/.exec(header ?? '');
  const candidate = match?.[1];
  if (candidate === undefined) return false;
  return timingSafeEqual(digest(candidate), digest(token));
}

export function registerAdminRoutes(app: FastifyInstance, options: AdminRoutesOptions): void {
  const requireToken = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isAuthorized(request.headers.authorization, options.token)) {
      await reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'unauthorized' });
    }
  };

  // Reads counters only: the API never calls the market data provider (ADR 0002).
  app.get(
    '/admin/market-data/budget',
    { onRequest: requireToken },
    async (): Promise<BudgetReport> => options.readBudgetReport(),
  );
}

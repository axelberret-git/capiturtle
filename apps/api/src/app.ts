import Fastify, { type FastifyServerOptions } from 'fastify';
import { healthResponseSchema, type HealthResponse } from '@capiturtle/shared';
import { registerAdminRoutes, type AdminRoutesOptions } from './routes/admin-market-data.js';

export interface AppDependencies {
  /** Admin routes, registered only when an admin token is configured. */
  admin?: AdminRoutesOptions;
}

export function buildApp(options: FastifyServerOptions = {}, dependencies: AppDependencies = {}) {
  const app = Fastify(options);

  app.get('/health', async (): Promise<HealthResponse> => {
    return healthResponseSchema.parse({
      status: 'ok',
      service: 'capiturtle-api',
      timestamp: new Date().toISOString(),
    });
  });

  if (dependencies.admin) {
    registerAdminRoutes(app, dependencies.admin);
  }

  return app;
}

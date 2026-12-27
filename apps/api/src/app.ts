import swagger from '@fastify/swagger';
import Fastify, { type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { healthResponseSchema, type HealthResponse } from '@capiturtle/shared';
import { registerAdminRoutes, type AdminRoutesOptions } from './routes/admin-market-data.js';
import { registerQuoteRoutes, type QuoteRoutesOptions } from './routes/quotes.js';

export interface AppDependencies {
  /** Admin routes, registered only when an admin token is configured. */
  admin?: AdminRoutesOptions;
  /** `GET /quotes`, registered when the server has Valkey and the database. */
  quotes?: QuoteRoutesOptions;
  /** Serves `GET /openapi.json`, generated from the shared Zod schemas. Off in production. */
  openapi?: boolean;
}

export function buildApp(options: FastifyServerOptions = {}, dependencies: AppDependencies = {}) {
  const app = Fastify(options);
  // Routes with a Zod schema are validated and serialized with it.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  if (dependencies.openapi) {
    void app.register(swagger, {
      openapi: {
        info: { title: 'CapiTurtle API', version: '0.0.0' },
      },
      transform: jsonSchemaTransform,
    });
  }

  // In a plugin, so that the OpenAPI document sees every route below.
  void app.register(async (instance) => {
    instance.get('/health', async (): Promise<HealthResponse> => {
      return healthResponseSchema.parse({
        status: 'ok',
        service: 'capiturtle-api',
        timestamp: new Date().toISOString(),
      });
    });

    if (dependencies.admin) registerAdminRoutes(instance, dependencies.admin);
    if (dependencies.quotes) registerQuoteRoutes(instance, dependencies.quotes);

    if (dependencies.openapi) {
      instance.get('/openapi.json', { schema: { hide: true } }, () => instance.swagger());
    }
  });

  return app;
}

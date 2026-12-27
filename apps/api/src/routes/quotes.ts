import { quotesQuerySchema, quotesResponseSchema, type QuotesResponse } from '@capiturtle/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { QuoteReader } from '../modules/quotes/quote-reader.js';

export interface QuoteRoutesOptions {
  reader: Pick<QuoteReader, 'read'>;
}

/**
 * Latest closes from Valkey, or the database (ADR 0009). The API never calls
 * the market data provider (ADR 0002). Not protected yet: CAP-30 will.
 */
export function registerQuoteRoutes(app: FastifyInstance, options: QuoteRoutesOptions): void {
  app.withTypeProvider<ZodTypeProvider>().get(
    '/quotes',
    {
      schema: {
        summary: 'Latest closes of assets, with their date',
        tags: ['market-data'],
        querystring: quotesQuerySchema,
        response: { 200: quotesResponseSchema },
      },
    },
    async (request): Promise<QuotesResponse> => ({
      quotes: await options.reader.read(request.query.assetIds),
    }),
  );
}

import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` compares the schema with the migrations folder: no
// database needed. Migrations are applied by `pnpm db:migrate` (src/db/migrate.ts).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
});

import { env } from '@filcdev/kernel/env';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dbCredentials: {
    ssl: false,
    url: env.databaseUrl,
  },
  dialect: 'postgresql',
  out: './src/database/migrations',
  // The shared identity/RBAC tables, plus whatever each module owns. A glob so
  // a new module's schema never has to be registered here.
  schema: [
    '../../packages/kernel/src/database/schema/*.ts',
    '../../packages/modules/*/src/server/schema.ts',
  ],

  strict: true,
  verbose: true,
});

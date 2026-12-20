import process from 'node:process';

/**
 * Baseline Chronos test environment so the unit suite runs without a developer
 * `.env` (CI has none). Values already present from the real environment or a
 * loaded `.env` win.
 */
const defaults: Record<string, string> = {
  CHRONOS_ADMIN_EMAIL: 'admin@example.test',
  CHRONOS_AUTH_SECRET: btoa('0'.repeat(32)),
  CHRONOS_BASE_URL: 'https://filc.test',
  CHRONOS_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/filc',
  CHRONOS_ENTRA_CLIENT_ID: 'test-client',
  CHRONOS_ENTRA_CLIENT_SECRET: 'test-client-secret',
  CHRONOS_ENTRA_TENANT_ID: 'test-tenant',
};

for (const [key, value] of Object.entries(defaults)) {
  process.env[key] ??= value;
}

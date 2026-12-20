import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test';
import path from 'node:path';

const noop = () => undefined;
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: noop,
    error: noop,
    info: noop,
    trace: noop,
    warn: noop,
    warning: noop,
  }),
}));

const databaseUrl = process.env.CHRONOS_CLI_AUDIT_TEST_DATABASE_URL;
const defaults: Record<string, string> = {
  CHRONOS_ADMIN_EMAIL: 'admin@example.test',
  CHRONOS_AUTH_SECRET: btoa('0'.repeat(32)),
  CHRONOS_BASE_URL: 'https://filc.test',
  CHRONOS_ENTRA_CLIENT_ID: 'test-client',
  CHRONOS_ENTRA_TENANT_ID: 'test-tenant',
};
if (databaseUrl) {
  process.env.CHRONOS_DATABASE_URL = databaseUrl;
  for (const [key, value] of Object.entries(defaults)) {
    process.env[key] ??= value;
  }
}

// Opt-in DB integration test: point CHRONOS_CLI_AUDIT_TEST_DATABASE_URL at a
// throwaway Postgres (see apps/e2e/compose.test.yml) to run it; otherwise it
// is skipped so the regular suite needs no database.
const describeDb = databaseUrl ? describe : describe.skip;

test('dev reset clears activity_log regardless of the auth choice', async () => {
  const { buildResetSchema } = await import('@/database/scripts/reset-schema');

  expect(Object.keys(buildResetSchema(false))).toContain('activityLog');
  expect(Object.keys(buildResetSchema(true))).toContain('activityLog');
});

describeDb('CLI audit persistence', () => {
  let db: typeof import('@filcdev/kernel/db').db;
  let activityLog: typeof import('@filcdev/module-activity-log/schema').activityLog;
  const ids: number[] = [];

  beforeAll(async () => {
    await import('@/database');
    await import('@filcdev/module-activity-log/public');
    const kernelDb = await import('@filcdev/kernel/db');
    await kernelDb.prepareDb(
      path.join(import.meta.dirname, '../database/migrations')
    );
    db = kernelDb.db;
    ({ activityLog } = await import('@filcdev/module-activity-log/schema'));
  });

  afterAll(async () => {
    if (ids.length > 0) {
      const { inArray } = await import('drizzle-orm');
      await db.delete(activityLog).where(inArray(activityLog.id, ids));
    }
  });

  test('persists system-actor success and failure rows for every CLI source', async () => {
    const { recordCliAudit } = await import('@/database/scripts/cli-audit');

    await recordCliAudit({
      action: 'seed',
      entityType: 'database',
      metadata: { modules: ['users'], token: 'secret' },
      outcome: 'success',
      source: 'cli.seed',
    });
    await recordCliAudit({
      action: 'reset',
      entityType: 'database',
      metadata: { errorName: 'Error' },
      outcome: 'failure',
      source: 'cli.reset',
    });
    await recordCliAudit({
      action: 'import',
      entityType: 'campus',
      metadata: { buildings: 2 },
      outcome: 'success',
      source: 'cli.import-navigator',
    });

    const { eq, or } = await import('drizzle-orm');
    const rows = await db
      .select()
      .from(activityLog)
      .where(
        or(
          eq(activityLog.source, 'cli.seed'),
          eq(activityLog.source, 'cli.reset'),
          eq(activityLog.source, 'cli.import-navigator')
        )
      );
    ids.push(...rows.map((row) => row.id));

    const bySource = new Map(rows.map((row) => [row.source, row]));
    const seed = bySource.get('cli.seed');
    const reset = bySource.get('cli.reset');
    const imported = bySource.get('cli.import-navigator');

    expect(seed).toMatchObject({
      action: 'seed',
      actorId: null,
      actorType: 'system',
      entityType: 'database',
      metadata: { modules: ['users'], token: '[redacted]' },
      outcome: 'success',
      source: 'cli.seed',
    });
    expect(reset).toMatchObject({
      action: 'reset',
      actorId: null,
      actorType: 'system',
      entityType: 'database',
      metadata: { errorName: 'Error' },
      outcome: 'failure',
      source: 'cli.reset',
    });
    expect(imported).toMatchObject({
      action: 'import',
      actorId: null,
      actorType: 'system',
      entityType: 'campus',
      metadata: { buildings: 2 },
      outcome: 'success',
      source: 'cli.import-navigator',
    });
  });
});

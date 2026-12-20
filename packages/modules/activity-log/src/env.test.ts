import { beforeAll, describe, expect, it } from 'bun:test';

import { configureEnv, parseEnv } from '@filcdev/kernel/env';

import { activityLogEnvFragment } from './env';

const baseArgs = {
  CHRONOS_ADMIN_EMAIL: 'admin@example.com',
  CHRONOS_AUTH_SECRET: 'A'.repeat(44),
  CHRONOS_BASE_URL: 'http://localhost:3001',
  CHRONOS_DATABASE_URL: 'postgres://user:pass@localhost:5432/filc_test',
  CHRONOS_ENTRA_CLIENT_ID: 'client-id',
  CHRONOS_ENTRA_CLIENT_SECRET: 'client-secret',
  CHRONOS_ENTRA_TENANT_ID: 'tenant-id',
};

beforeAll(() => {
  configureEnv([activityLogEnvFragment]);
});

describe('activity log env fragment', () => {
  it('defaults retention to 180 days', () => {
    const parsed = parseEnv(baseArgs) as Record<string, unknown>;
    expect(parsed.activityLogRetentionDays).toBe(180);
  });

  it('parses a custom retention window', () => {
    const parsed = parseEnv({
      ...baseArgs,
      CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: '30',
    }) as Record<string, unknown>;
    expect(parsed.activityLogRetentionDays).toBe(30);
  });

  it('rejects a non-positive or non-integer retention window', () => {
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: '0' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: '1.5' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: 'many' })
    ).toThrow();
  });
});

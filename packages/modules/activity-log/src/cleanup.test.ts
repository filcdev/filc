import { beforeEach, describe, expect, mock, test } from 'bun:test';

import { PgDialect } from 'drizzle-orm/pg-core';

const state: {
  deleted: { id: number }[];
  error: Error | null;
  logs: { level: string; args: unknown[] }[];
  capturedErrors: unknown[];
  whereCondition: unknown;
  retentionDays: number;
} = {
  capturedErrors: [],
  deleted: [],
  error: null,
  logs: [],
  retentionDays: 180,
  whereCondition: null,
};

await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: (...args: unknown[]) => state.logs.push({ args, level: 'debug' }),
    error: (...args: unknown[]) => state.logs.push({ args, level: 'error' }),
    info: (...args: unknown[]) => state.logs.push({ args, level: 'info' }),
    trace: (...args: unknown[]) => state.logs.push({ args, level: 'trace' }),
    warn: (...args: unknown[]) => state.logs.push({ args, level: 'warn' }),
    warning: (...args: unknown[]) => state.logs.push({ args, level: 'warn' }),
  }),
}));
await mock.module('@sentry/bun', () => ({
  captureException: (error: unknown) => {
    state.capturedErrors.push(error);
  },
}));
await mock.module('@filcdev/kernel/db', () => ({
  db: {
    delete: () => ({
      where: (condition: unknown) => {
        state.whereCondition = condition;
        return {
          returning: () => {
            if (state.error) {
              return Promise.reject(state.error);
            }
            return Promise.resolve(state.deleted);
          },
        };
      },
    }),
  },
}));
await mock.module('./env', () => ({
  activityLogEnv: {
    get activityLogRetentionDays() {
      return state.retentionDays;
    },
  },
}));

const { cleanUpActivityLogs } = await import('./cleanup');
const { activityLogJobs } = await import('./jobs');

const serializeWhere = () =>
  new PgDialect().sqlToQuery(state.whereCondition as never);

beforeEach(() => {
  state.capturedErrors = [];
  state.deleted = [];
  state.error = null;
  state.logs = [];
  state.retentionDays = 180;
  state.whereCondition = null;
});

describe('activity log retention', () => {
  test('schedules a daily cleanup job', () => {
    expect(activityLogJobs.map((job) => [job.name, job.cron])).toEqual([
      ['clean-up-activity-logs', '@daily'],
    ]);
  });

  test('deletes rows older than the retention cutoff', async () => {
    state.deleted = [{ id: 1 }, { id: 2 }];
    const before = Date.now();

    await cleanUpActivityLogs(30);

    const query = serializeWhere();
    expect(query.sql).toContain('"activity_log"."created_at" < $1');
    const cutoffMs = new Date(query.params[0] as string).getTime();
    expect(Number.isNaN(cutoffMs)).toBe(false);
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;
    expect(cutoffMs).toBeGreaterThanOrEqual(before - thirtyDays - 1000);
    expect(cutoffMs).toBeLessThanOrEqual(Date.now() - thirtyDays + 1000);
    expect(state.logs.at(-1)).toMatchObject({
      args: ['Cleaned up old activity logs', { count: 2, retentionDays: 30 }],
      level: 'info',
    });
  });

  test('defaults the retention window to the module env value', async () => {
    state.retentionDays = 180;

    await cleanUpActivityLogs();

    const query = serializeWhere();
    const cutoffMs = new Date(query.params[0] as string).getTime();
    const days = Math.round((Date.now() - cutoffMs) / (24 * 60 * 60 * 1000));
    expect(days).toBe(180);
  });

  test('logs and reports a failed cleanup without throwing', async () => {
    const failure = new Error('database down');
    state.error = failure;

    await cleanUpActivityLogs(90);

    expect(state.logs.at(-1)).toMatchObject({
      args: [
        'Failed to clean up activity logs',
        { error: failure, retentionDays: 90 },
      ],
      level: 'error',
    });
    expect(state.capturedErrors).toEqual([failure]);
  });
});

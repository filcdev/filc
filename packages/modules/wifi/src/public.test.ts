import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

const state: {
  deletedLogs: { id: number }[];
  wifiLinks: { id: string } | undefined;
} = {
  deletedLogs: [],
  wifiLinks: undefined,
};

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
await mock.module('@sentry/bun', () => ({ captureException: noop }));
await mock.module('@filcdev/kernel/db', () => ({
  db: {
    delete: () => ({
      where: () => ({
        returning: () => Promise.resolve(state.deletedLogs),
      }),
    }),
    select: () => ({
      from: () => {
        const builder = Object.assign(
          Promise.resolve([{ email: 'User@Example.com' }]),
          {
            limit: () => Promise.resolve([{ email: 'User@Example.com' }]),
            where: () => builder,
          }
        );
        return builder;
      },
    }),
    update: () => ({
      set: () => ({
        where: () => {
          const result = state.wifiLinks ? [state.wifiLinks] : [];
          return Object.assign(Promise.resolve(result), {
            returning: () => Promise.resolve(result),
          });
        },
      }),
    }),
  },
}));
await mock.module('@filcdev/kernel/module', () => ({
  isModuleEnabledFresh: () => Promise.resolve(true),
}));

const wifiPublic = await import('./public');

beforeEach(() => {
  state.deletedLogs = [];
  state.wifiLinks = undefined;
});
afterEach(() => {
  state.wifiLinks = undefined;
});

describe('wifi public surface', () => {
  test('exports the owned table, job callbacks and MAC helper', () => {
    expect(getTableName(wifiPublic.wifiUser)).toBe('wifi_user');
    expect(wifiPublic.canonicalizeMac('AA:BB:CC:DD:EE:FF')).toBe(
      'aabbccddeeff'
    );
    expect(wifiPublic.wifiJobs.map((job) => [job.name, job.cron])).toEqual([
      ['clean-up-wifi-auth-logs', '@monthly'],
      ['sync-wifi-speed-profiles', '@hourly'],
    ]);
  });

  test('cleanup deletes old auth logs', async () => {
    state.deletedLogs = [{ id: 1 }, { id: 2 }];
    await wifiPublic.cleanUpWifiAuthLogs();
    expect(state.deletedLogs).toHaveLength(2);
  });

  test('registers the session WiFi account link hook', async () => {
    const { resetAuthHooks, runAuthAfterHooks } =
      await import('@filcdev/kernel/auth-hooks');
    resetAuthHooks();
    wifiPublic.registerWifiAuthHooks();
    state.wifiLinks = { id: 'wifi-1' };

    await runAuthAfterHooks('session.create.after', { userId: 'user-1' });
    expect(state.wifiLinks).toEqual({ id: 'wifi-1' });
    resetAuthHooks();
  });
});

import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import {
  applyModulePreferencePatch,
  completeModulePreferences,
  registerPreferenceModules,
  resetPreferenceModules,
} from '@filcdev/kernel/preferences';

const rows = new Map<string, Record<string, Record<string, unknown>>>();
const touched: string[] = [];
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
await mock.module('@filcdev/kernel/db', () => ({ db: {} }));
await mock.module('@filcdev/kernel/env', () => ({
  env: { timeZone: 'Europe/Budapest' },
}));
await mock.module('./env', () => ({
  notificationsEnv: { enableTestNotifications: false },
}));
await mock.module('@filcdev/kernel/guards', () => ({
  requireAuthentication: ({
    context,
    next,
  }: {
    context: Record<string, unknown>;
    next: (options: { context: Record<string, unknown> }) => unknown;
  }) => next({ context }),
  requireAuthorization:
    () =>
    ({
      context,
      next,
    }: {
      context: Record<string, unknown>;
      next: (options: { context: Record<string, unknown> }) => unknown;
    }) =>
      next({ context }),
}));
await mock.module('./channel-defaults', () => ({
  channelDefaultsForUser: () => Promise.resolve({ email: false }),
}));
await mock.module('@filcdev/kernel/preferences-store', () => ({
  getStoredUserModulePreferences: (userId: string, moduleId: string) => {
    touched.push(`get:${moduleId}`);
    return Promise.resolve(rows.get(userId)?.[moduleId]);
  },
  getUserLanguage: () => Promise.resolve('hu'),
  updateUserModulePreferences: (
    userId: string,
    moduleId: string,
    patch: Record<string, unknown>
  ) => {
    touched.push(`update:${moduleId}`);
    const userRows = rows.get(userId) ?? {};
    const next = applyModulePreferencePatch(
      moduleId,
      userRows[moduleId],
      patch
    );
    userRows[moduleId] = next;
    rows.set(userId, userRows);
    return Promise.resolve(completeModulePreferences(moduleId, next));
  },
}));

const { call } = await import('@orpc/server');
const { getNotificationSettings, updateNotificationSettings } =
  await import('./handlers');
const { registerNotificationsPreferences } = await import('./preferences');
type ChronosContext = import('@filcdev/kernel/context').ChronosContext;

const context = {
  anonymousId: null,
  clientIp: '127.0.0.1',
  reqHeaders: new Headers(),
  requestId: 'test-request',
  session: {
    expiresAt: new Date('2030-01-01'),
    id: 'session-1',
    token: 'token',
    userId: 'user-1',
  },
  user: { id: 'user-1' },
} as ChronosContext;

beforeEach(() => {
  rows.clear();
  touched.length = 0;
  resetPreferenceModules();
  registerPreferenceModules([
    { defaults: { colorScheme: 'default' }, moduleId: 'theme' },
    { defaults: { timetableView: 'class' }, moduleId: 'timetable' },
  ]);
  registerNotificationsPreferences();
});

afterAll(() => {
  resetPreferenceModules();
  mock.restore();
});

describe('notification preference handlers', () => {
  test('reads the notification payload with completed defaults', async () => {
    const settings = await call(getNotificationSettings, undefined, {
      context,
      path: ['notifications', 'settings'],
    });

    expect(settings.notificationPreferences).toMatchObject({
      channelsEnabled: true,
      emailEnabled: false,
      substitution: true,
    });
    expect(touched).toEqual(['get:notifications']);
  });

  test('updates only notifications and keeps legacy channelsEnabled off', async () => {
    rows.set('user-1', {
      notifications: {
        notificationPreferences: { channelsEnabled: false },
      },
      theme: { colorScheme: 'nord' },
      timetable: { timetableView: 'card' },
    });
    const before = structuredClone(rows.get('user-1'));

    const updated = await call(
      updateNotificationSettings,
      { notificationPreferences: { blogPost: true } },
      { context, path: ['notifications', 'updateSettings'] }
    );

    expect(updated.notificationPreferences).toMatchObject({
      blogPost: true,
      channelsEnabled: true,
      emailEnabled: false,
    });
    expect(touched).toEqual(['get:notifications', 'update:notifications']);
    expect(rows.get('user-1')?.theme).toEqual(before?.theme);
    expect(rows.get('user-1')?.timetable).toEqual(before?.timetable);
  });
});

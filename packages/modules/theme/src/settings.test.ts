import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import {
  applyModulePreferencePatch,
  completeModulePreferences,
  registerPreferenceModules,
  resetPreferenceModules,
} from '@filcdev/kernel/preferences';

const rows = new Map<string, Record<string, Record<string, unknown>>>();
const touched: string[] = [];

await mock.module('@filcdev/kernel/preferences-store', () => ({
  getUserModulePreferences: (
    userId: string,
    moduleId: string
  ): Promise<Record<string, unknown>> => {
    touched.push(`get:${moduleId}`);
    return Promise.resolve(
      completeModulePreferences(moduleId, rows.get(userId)?.[moduleId])
    );
  },
  updateUserModulePreferences: (
    userId: string,
    moduleId: string,
    patch: Record<string, unknown>
  ): Promise<Record<string, unknown>> => {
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

const { call } = await import('@orpc/server');
const { getThemeSettings, updateThemeSettings } = await import('./settings');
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
    {
      defaults: {
        colorScheme: 'default',
        siteThemeAcknowledged: null,
        siteThemeEnabled: true,
        theme: 'system',
      },
      moduleId: 'theme',
      validate: (incoming) => {
        if (
          'colorScheme' in incoming &&
          incoming.colorScheme !== 'default' &&
          incoming.colorScheme !== 'nord'
        ) {
          throw new Error('bad color scheme');
        }
        return incoming;
      },
    },
    { defaults: { notificationPreferences: {} }, moduleId: 'notifications' },
    { defaults: { timetableView: 'class' }, moduleId: 'timetable' },
  ]);
});

afterAll(() => {
  resetPreferenceModules();
  mock.restore();
});

describe('theme preference handlers', () => {
  test('reads only the theme payload with its defaults', async () => {
    const settings = await call(getThemeSettings, undefined, {
      context,
      path: ['theme', 'settings'],
    });

    expect(settings).toEqual({
      colorScheme: 'default',
      siteThemeAcknowledged: null,
      siteThemeEnabled: true,
      theme: 'system',
    });
    expect(touched).toEqual(['get:theme']);
  });

  test('updating theme leaves notifications and timetable payloads untouched', async () => {
    rows.set('user-1', {
      notifications: { notificationPreferences: { blogPost: true } },
      timetable: { timetableView: 'card' },
    });
    const before = structuredClone(rows.get('user-1'));

    const updated = await call(
      updateThemeSettings,
      { colorScheme: 'nord', siteThemeEnabled: false },
      { context, path: ['theme', 'updateSettings'] }
    );

    expect(updated).toMatchObject({
      colorScheme: 'nord',
      siteThemeEnabled: false,
    });
    expect(touched).toEqual(['update:theme']);
    expect(rows.get('user-1')?.notifications).toEqual(before?.notifications);
    expect(rows.get('user-1')?.timetable).toEqual(before?.timetable);
  });
});

import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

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
await mock.module('@filcdev/kernel/db', () => ({ db: {} }));
await mock.module('@filcdev/kernel/env', () => ({
  env: {
    authSecret: 'test-auth-secret',
    baseUrl: 'https://filc.test',
    databaseUrl: 'postgres://localhost:5432/filc_test',
    drizzleDebug: false,
    entraClientId: '',
    entraClientSecret: '',
    entraTenantId: '',
    mode: 'test',
    timeZone: 'Europe/Budapest',
  },
}));
await mock.module('./env', () => ({
  notificationsEnv: {
    enableTestNotifications: false,
    fcmCredentials: undefined,
    fcmProjectId: undefined,
    mailTransport: 'smtp',
    smtpAuth: 'basic',
    smtpFromEmail: undefined,
    smtpFromName: undefined,
    smtpHost: undefined,
    smtpPort: 587,
    smtpSecure: false,
  },
}));

const notificationsPublic = await import('./public');
const { notificationsModule } = await import('./manifest');
const schoolModule = {
  dependsOn: [],
  id: 'school',
  required: false,
  routeKeys: [],
} as const;
const { applyModuleStateChanges, configureModules, resetModuleRuntime } =
  await import('@filcdev/kernel/module');
const { notificationsSchema } = await import('./server/schema');

beforeEach(() => {
  resetModuleRuntime();
  configureModules([
    {
      dependsOn: [],
      id: 'news',
      required: false,
      routeKeys: ['news'],
    },
    notificationsModule,
    schoolModule,
  ]);
});

afterAll(() => {
  resetModuleRuntime();
  mock.restore();
});

describe('notifications public surface', () => {
  test('exports the owned tables, jobs and preference helpers', () => {
    expect(Object.keys(notificationsSchema).sort()).toEqual([
      'fcmToken',
      'notification',
    ]);
    expect(getTableName(notificationsSchema.notification)).toBe('notification');
    expect(getTableName(notificationsSchema.fcmToken)).toBe('fcm_token');
    expect(
      notificationsPublic.notificationsJobs.map((job) => [job.name, job.cron])
    ).toEqual([['clean-up-old-notifications', '@daily']]);
    expect(
      notificationsPublic.completePreferences({ substitution: false })
        .substitution
    ).toBe(false);
  });

  test('resolves registered previews and rejects missing providers', async () => {
    notificationsPublic.registerNotificationPreview(
      'announcement',
      {
        resolve: (entityId, locale) =>
          Promise.resolve({
            content: `${entityId}:${locale}`,
            title: 'Preview',
          }),
      },
      'news'
    );

    const resolved = await notificationsPublic.resolveNotificationPreview(
      'announcement',
      'entity-1',
      'en'
    );
    expect(resolved).toEqual({
      content: 'entity-1:en',
      title: 'Preview',
    });

    await expect(
      notificationsPublic.resolveNotificationPreview('test', 'entity-1', 'en')
    ).rejects.toThrow('No records to preview for this notification type');
  });

  test('fails clearly when the owning module is disabled or record is missing', async () => {
    notificationsPublic.registerNotificationPreview(
      'system_message',
      {
        notFoundMessage: 'System message not found',
        resolve: () => Promise.resolve(null),
      },
      'news'
    );

    applyModuleStateChanges([{ enabled: false, moduleId: 'news' }]);
    await expect(
      notificationsPublic.resolveNotificationPreview(
        'system_message',
        'missing',
        'en'
      )
    ).rejects.toMatchObject({
      code: 'MODULE_DISABLED',
      data: { moduleId: 'news' },
    });

    applyModuleStateChanges([{ enabled: true, moduleId: 'news' }]);
    await expect(
      notificationsPublic.resolveNotificationPreview(
        'system_message',
        'missing',
        'en'
      )
    ).rejects.toThrow('System message not found');
  });
});

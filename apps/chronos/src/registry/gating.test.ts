import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';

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

const { configureModules, applyModuleStateChanges, resetModuleRuntime } =
  await import('@filcdev/kernel/module');
const { call } = await import('@orpc/server');
const { base } = await import('@/orpc');
const { moduleGate } = await import('@/middleware/module-gate');
const { createAuditedJob } = await import('@/registry/cron-job');
type ChronosContext = import('@filcdev/kernel/context').ChronosContext;

const manifests = [
  { dependsOn: [], id: 'core', required: true, routeKeys: ['health'] },
  { dependsOn: [], id: 'test-module', required: false, routeKeys: ['ping'] },
] as const;

const context = {
  anonymousId: null,
  clientIp: '127.0.0.1',
  reqHeaders: new Headers(),
  requestId: 'test-request',
  session: null,
  user: null,
} as ChronosContext;

const procedure = base.ping.ping.use(moduleGate).handler(() => ({
  message: 'pong',
}));

beforeEach(() => {
  resetModuleRuntime();
  configureModules(manifests);
});

afterEach(() => {
  resetModuleRuntime();
});

const caughtError = async (
  fn: () => Promise<unknown>
): Promise<{ code?: string; data?: unknown; message?: string } | null> => {
  try {
    await fn();
  } catch (error) {
    return error as { code?: string; data?: unknown; message?: string };
  }
  return null;
};

describe('moduleGate middleware', () => {
  it('lets procedures of an enabled module through', async () => {
    const result = await call(procedure, undefined, {
      context,
      path: ['ping', 'ping'],
    });
    expect(result).toEqual({ message: 'pong' });
  });

  it('rejects procedures of a disabled module with MODULE_DISABLED', async () => {
    applyModuleStateChanges([{ enabled: false, moduleId: 'test-module' }]);

    const caught = await caughtError(() =>
      call(procedure, undefined, { context, path: ['ping', 'ping'] })
    );

    expect(caught?.code).toBe('MODULE_DISABLED');
    expect(caught?.data).toEqual({ moduleId: 'test-module' });
    expect(caught?.message).toContain('test-module');
  });

  it('picks up a toggle made on another replica before gating a request', async () => {
    let enabled = true;
    let loads = 0;
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => {
        loads += 1;
        return Promise.resolve(new Map([['test-module', enabled]]));
      },
      refreshTtlMs: 0,
    });

    expect(
      await call(procedure, undefined, {
        context,
        path: ['ping', 'ping'],
      })
    ).toEqual({ message: 'pong' });

    enabled = false;
    const caught = await caughtError(() =>
      call(procedure, undefined, { context, path: ['ping', 'ping'] })
    );
    expect(caught?.code).toBe('MODULE_DISABLED');
    expect(loads).toBe(2);
  });

  it('keeps theme settings available while notifications is disabled', async () => {
    resetModuleRuntime();
    configureModules([
      {
        dependsOn: [],
        id: 'notifications',
        required: false,
        routeKeys: ['notifications'],
      },
      { dependsOn: [], id: 'theme', required: false, routeKeys: ['theme'] },
      { dependsOn: [], id: 'users', required: true, routeKeys: ['users'] },
    ]);
    applyModuleStateChanges([{ enabled: false, moduleId: 'notifications' }]);

    const themeSettings = base.theme.settings.use(moduleGate).handler(() => ({
      colorScheme: 'default',
      siteThemeAcknowledged: null,
      siteThemeEnabled: true,
      theme: 'system',
    }));
    const notificationSettings = base.notifications.settings
      .use(moduleGate)
      .handler(() => ({
        notificationPreferences: {
          announcement: true,
          announcementEmail: false,
          blogPost: false,
          channelsEnabled: true,
          doorlockCardUsed: false,
          emailEnabled: true,
          movedLesson: true,
          substitution: true,
          systemMessage: true,
        },
      }));

    expect(
      await call(themeSettings, undefined, {
        context,
        path: ['theme', 'settings'],
      })
    ).toMatchObject({ colorScheme: 'default' });

    const caught = await caughtError(() =>
      call(notificationSettings, undefined, {
        context,
        path: ['notifications', 'settings'],
      })
    );
    expect(caught?.code).toBe('MODULE_DISABLED');
    expect(caught?.data).toEqual({ moduleId: 'notifications' });
  });
});

describe('createAuditedJob module gating', () => {
  it('skips the callback while its module is disabled and runs again after enabling', async () => {
    let runs = 0;
    const job = createAuditedJob('test-module', {
      callback: () => {
        runs += 1;
      },
      cron: '@daily',
      name: 'test-job',
    });

    applyModuleStateChanges([{ enabled: false, moduleId: 'test-module' }]);
    await job.callback();
    expect(runs).toBe(0);

    applyModuleStateChanges([{ enabled: true, moduleId: 'test-module' }]);
    await job.callback();
    expect(runs).toBe(1);
  });

  it('reads shared module state on every tick so another replica can stop it', async () => {
    let enabled = true;
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () =>
        Promise.resolve(new Map([['test-module', enabled]])),
      refreshTtlMs: 0,
    });

    let runs = 0;
    const job = createAuditedJob('test-module', {
      callback: () => {
        runs += 1;
      },
      cron: '@daily',
      name: 'remote-toggle-job',
    });

    await job.callback();
    expect(runs).toBe(1);

    enabled = false;
    await job.callback();
    expect(runs).toBe(1);

    enabled = true;
    await job.callback();
    expect(runs).toBe(2);
  });
});

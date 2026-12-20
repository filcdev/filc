import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';

import { type AuditEvent, registerAuditSink } from '@filcdev/kernel/audit';
import type { ChronosContext } from '@filcdev/kernel/context';

await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: () => undefined,
    error: () => undefined,
    info: () => undefined,
    trace: () => undefined,
    warn: () => undefined,
    warning: () => undefined,
  }),
}));

await mock.module('@filcdev/kernel/guards', () => ({
  requireAuthentication: () => (options: { next: () => Promise<unknown> }) =>
    options.next(),
  requireAuthorization: () => (options: { next: () => Promise<unknown> }) =>
    options.next(),
}));

await mock.module('@filcdev/kernel/module-toggle', () => ({
  toggleModule: async ({
    enabled,
    id,
  }: {
    enabled: boolean;
    id: string;
    updatedBy: string | null;
  }) => {
    const runtime = await import('@filcdev/kernel/module');
    const plan = runtime.planModuleToggle(id, enabled);
    runtime.applyModuleStateChanges(plan.changes);
    return {
      changes: plan.changes,
      state: runtime.getModuleState(id),
    };
  },
}));

const { call } = await import('@orpc/server');
const { updateModule } = await import('./router');

const manifests = [
  { dependsOn: [], id: 'core', required: true, routeKeys: ['health'] },
  { dependsOn: [], id: 'news', required: false, routeKeys: ['news'] },
  { dependsOn: ['news'], id: 'kiosk', required: false, routeKeys: ['kiosk'] },
] as const;

const context = {
  anonymousId: null,
  clientIp: '127.0.0.1',
  reqHeaders: new Headers(),
  requestId: 'req-module-audit',
  session: null,
  user: { id: 'user-1' },
} as unknown as ChronosContext;

let events: AuditEvent[] = [];
let unregister: (() => void) | null = null;

beforeEach(async () => {
  events = [];
  unregister = registerAuditSink((event) => {
    events.push(event);
    return Promise.resolve();
  });
  const runtime = await import('@filcdev/kernel/module');
  runtime.resetModuleRuntime();
  runtime.configureModules(manifests);
});

afterEach(() => {
  unregister?.();
  unregister = null;
});

describe('modules.update audit', () => {
  it('records explicit before/after module state and actor on success', async () => {
    const state = await call(
      updateModule,
      { enabled: false, id: 'kiosk' },
      { context }
    );

    expect(state.enabled).toBe(false);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'update',
      actorId: 'user-1',
      actorType: 'user',
      entityId: 'kiosk',
      entityType: 'module',
      outcome: 'success',
    });
    expect(events[0]?.metadata).toMatchObject({
      before: { enabled: true },
      after: { enabled: false },
      changes: [{ enabled: false, moduleId: 'kiosk' }],
      moduleId: 'kiosk',
      requestedEnabled: false,
    });
  });

  it('records explicit failure details for missing-dependency refusal', async () => {
    const runtime = await import('@filcdev/kernel/module');
    runtime.resetModuleRuntime();
    runtime.configureModules(manifests, {
      storedEnabled: new Map([
        ['news', false],
        ['kiosk', false],
      ]),
    });

    let caught: { code?: string } | null = null;
    try {
      await call(updateModule, { enabled: true, id: 'kiosk' }, { context });
    } catch (error) {
      caught = error as { code?: string };
    }

    expect(caught?.code).toBe('CONFLICT');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'update',
      actorId: 'user-1',
      entityId: 'kiosk',
      entityType: 'module',
      metadata: {
        before: { enabled: false },
        error: { code: 'CONFLICT' },
        moduleId: 'kiosk',
        requestedEnabled: true,
      },
      outcome: 'failure',
    });
  });

  it('records explicit failure details for an unknown module', async () => {
    await expect(
      call(updateModule, { enabled: true, id: 'missing' }, { context })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      entityId: 'missing',
      metadata: {
        before: null,
        error: { code: 'NOT_FOUND' },
        moduleId: 'missing',
      },
      outcome: 'failure',
    });
  });
});

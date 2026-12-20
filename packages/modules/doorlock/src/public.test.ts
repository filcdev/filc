import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

const noop = () => undefined;

const objectContaining = (
  expected: Record<string, unknown>
): Record<string, unknown> =>
  expect.objectContaining(expected) as Record<string, unknown>;

const state = {
  audit: [] as Record<string, unknown>[],
  enabled: false,
  published: [] as Array<{ data: string; subject: string }>,
};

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
await mock.module('@filcdev/kernel/audit', () => ({
  recordActivity: () => Promise.resolve(undefined),
  recordAuditEvent: (event: Record<string, unknown>) => {
    state.audit.push(event);
    return Promise.resolve();
  },
  withAuditCommit: async <T>(run: () => Promise<T>) => run(),
}));
await mock.module('@filcdev/kernel/module', () => ({
  isModuleEnabled: () => state.enabled,
  refreshModuleState: () => Promise.resolve(undefined),
}));
await mock.module('@filcdev/kernel/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([]),
        }),
      }),
    }),
  },
}));
await mock.module('@filcdev/module-notifications/public', () => ({
  createTranslator: () => (key: string, options?: Record<string, unknown>) =>
    options ? `${key} ${Object.values(options).join(' ')}` : key,
  dispatchImmediateNotification: () => Promise.resolve(undefined),
  resolveAudienceForUser: () => Promise.resolve([]),
}));

const publicSurface = await import('./public');
const { sendMessage } = await import('./device-socket');
const { auditLog, card, cardDevice, device, deviceHealth } =
  await import('./server/schema');

afterAll(() => {
  mock.restore();
});

beforeEach(() => {
  state.audit = [];
  state.enabled = false;
  state.published = [];
});

describe('doorlock schema and jobs public surface', () => {
  test('owns the doorlock tables', () => {
    expect(
      [auditLog, card, cardDevice, device, deviceHealth]
        .map((table) => getTableName(table))
        .sort()
    ).toEqual(['audit_log', 'card', 'card_device', 'device', 'device_health']);
  });

  test('exports the monthly audit-log cleanup job', () => {
    expect(
      publicSurface.doorlockJobs.map((job) => [job.name, job.cron])
    ).toEqual([['clean-up-old-card-audit-logs', '@monthly']]);
    expect(typeof publicSurface.doorlockJobs[0]?.callback).toBe('function');
  });
});

describe('doorlock notifications', () => {
  test('registers the card-used handler behind the doorlock preference', () => {
    const handler = publicSurface.doorlockNotifications[0];
    expect(handler?.type).toBe('doorlock_card_used');
    expect(handler?.preferenceKey).toBe('doorlockCardUsed');
    expect(handler?.getDelay()).toBe(0);
    const withDevice = handler?.buildContent(
      { deviceName: 'Front door' },
      'en'
    );
    expect(withDevice?.content).toContain('Front door');
    const withoutDevice = handler?.buildContent({}, 'en');
    expect(withoutDevice?.content.length).toBeGreaterThan(0);
    expect(withoutDevice?.title.length).toBeGreaterThan(0);
  });
});

describe('doorlock device WebSocket', () => {
  test('exposes the path, handlers and upgrade entry point', () => {
    expect(publicSurface.DOORLOCK_SOCKET_PATH).toBe('/api/doorlock/ws');
    expect(typeof publicSurface.upgradeDoorlockSocket).toBe('function');
    expect(typeof publicSurface.doorlockSocketHandlers.open).toBe('function');
    expect(typeof publicSurface.doorlockSocketHandlers.message).toBe(
      'function'
    );
    expect(typeof publicSurface.doorlockSocketHandlers.close).toBe('function');
  });

  test('rejects upgrade attempts with 403 and audits while disabled', async () => {
    const response = await publicSurface.upgradeDoorlockSocket(
      new Request('http://localhost/api/doorlock/ws'),
      {} as never,
      'req-disabled'
    );
    expect(response?.status).toBe(403);
    expect(state.audit).toEqual([
      objectContaining({
        action: 'connect',
        metadata: { reason: 'module_disabled' },
        outcome: 'denied',
        requestId: 'req-disabled',
        source: 'doorlock.websocket',
      }),
    ]);
  });

  test('requires the device token and audits missing/invalid tokens', async () => {
    state.enabled = true;
    const missing = await publicSurface.upgradeDoorlockSocket(
      new Request('http://localhost/api/doorlock/ws'),
      {} as never,
      'req-missing'
    );
    expect(missing?.status).toBe(401);
    expect(state.audit.at(-1)).toEqual(
      objectContaining({
        metadata: { reason: 'missing_token' },
        outcome: 'denied',
        requestId: 'req-missing',
      })
    );

    const invalid = await publicSurface.upgradeDoorlockSocket(
      new Request('http://localhost/api/doorlock/ws', {
        headers: { 'X-Aegis-Device-Token': 'wrong' },
      }),
      {} as never,
      'req-invalid'
    );
    expect(invalid?.status).toBe(401);
    expect(state.audit.at(-1)).toEqual(
      objectContaining({
        metadata: { reason: 'invalid_token' },
        outcome: 'denied',
        requestId: 'req-invalid',
      })
    );
  });

  test('ignores socket messages while the module is disabled', async () => {
    let sends = 0;
    const ws = {
      data: { device: { id: 'd1', name: 'Door' }, requestId: 'req-1' },
      send: () => {
        sends += 1;
      },
    };
    await publicSurface.doorlockSocketHandlers.message?.(
      ws as never,
      'not-json'
    );
    expect(sends).toBe(0);
  });

  test('reports an invalid message once enabled', async () => {
    state.enabled = true;
    const sent: string[] = [];
    const ws = {
      data: { device: { id: 'd1', name: 'Door' }, requestId: 'req-2' },
      send: (value: string) => {
        sent.push(value);
      },
    };
    await publicSurface.doorlockSocketHandlers.message?.(
      ws as never,
      JSON.stringify({ bogus: true })
    );
    expect(JSON.parse(sent[0] ?? '{}')).toEqual(
      objectContaining({ error: 'INVALID_MESSAGE_FORMAT' })
    );
  });

  test('publishes outgoing messages through the registered server publisher', () => {
    publicSurface.registerDoorlockSocketServer({
      publish: (subject, data) => {
        state.published.push({ data, subject });
      },
    });

    sendMessage({ name: 'Kőműves Ádám', type: 'open-door' }, 'device-1');
    sendMessage(
      { type: 'update', url: 'https://example.com/fw.bin' },
      'device-2'
    );

    expect(state.published).toHaveLength(2);
    expect(state.published[0]?.subject).toBe('device-device-1');
    expect(JSON.parse(state.published[0]?.data ?? '{}')).toEqual({
      name: 'Komuves Adam',
      type: 'open-door',
    });
    expect(state.published[1]).toEqual({
      data: JSON.stringify({
        type: 'update',
        url: 'https://example.com/fw.bin',
      }),
      subject: 'device-device-2',
    });
  });
});

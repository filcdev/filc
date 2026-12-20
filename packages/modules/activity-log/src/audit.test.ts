import { describe, expect, test } from 'bun:test';

import {
  auditContextFromRequest,
  type AuditEvent,
  markAuditRecorded,
  recordActivity,
  recordAuditEvent,
  registerAuditSink,
  sanitizeAuditMetadata,
  wasAuditRecorded,
  withAuditCommit,
  withAuditContext,
} from '@filcdev/kernel/audit';

import {
  deriveAuditAction,
  deriveAuditEntityType,
  deriveAuditOutcome,
  deriveAuditSource,
  extractAuditError,
  extractEntityId,
  isMutationMethod,
} from './audit';
import { createAuditMiddleware } from './middleware-core';

const captureEvents = () => {
  const events: AuditEvent[] = [];
  const unregister = registerAuditSink((event) => {
    events.push(event);
    return Promise.resolve();
  });
  return { events, unregister };
};

describe('automatic audit derivation', () => {
  test('only non-GET methods are mutations', () => {
    expect(isMutationMethod('GET')).toBe(false);
    expect(isMutationMethod('HEAD')).toBe(false);
    expect(isMutationMethod('POST')).toBe(true);
    expect(isMutationMethod('patch')).toBe(true);
    expect(isMutationMethod('DELETE')).toBe(true);
  });

  test('maps methods to audit actions', () => {
    expect(deriveAuditAction('POST')).toBe('create');
    expect(deriveAuditAction('PUT')).toBe('update');
    expect(deriveAuditAction('PATCH')).toBe('update');
    expect(deriveAuditAction('DELETE')).toBe('delete');
  });

  test('uses the first procedure segment as entity type and source', () => {
    expect(deriveAuditEntityType(['wifi', 'users', 'create'])).toBe('wifi');
    expect(deriveAuditEntityType([])).toBe('unknown');
    expect(deriveAuditSource(['doorlock', 'cards', 'create'])).toBe('doorlock');
    expect(deriveAuditSource([])).toBe('unknown');
  });

  test('derives outcomes from thrown errors', () => {
    expect(deriveAuditOutcome(undefined)).toBe('failure');
    expect(deriveAuditOutcome({ status: 500 })).toBe('failure');
    expect(deriveAuditOutcome({ status: 400 })).toBe('failure');
    expect(deriveAuditOutcome({ status: 403 })).toBe('denied');
    expect(deriveAuditOutcome({ status: 401 })).toBe('denied');
    expect(deriveAuditOutcome({ code: 'FORBIDDEN' })).toBe('denied');
    expect(deriveAuditOutcome({ code: 'UNAUTHORIZED' })).toBe('denied');
  });

  test('extracts a safe error summary without the raw message', () => {
    const error = Object.assign(new Error('secret body'), {
      code: 'CONFLICT',
      status: 409,
    });
    expect(extractAuditError(error)).toEqual({
      code: 'CONFLICT',
      name: 'Error',
      status: 409,
    });
    expect(extractAuditError('nope')).toEqual({ name: 'UnknownError' });
  });

  test('extracts an entity id from output, then input', () => {
    expect(extractEntityId({ name: 'x' }, { id: 'out-1' })).toBe('out-1');
    expect(extractEntityId({ id: 'in-1' }, { ok: true })).toBe('in-1');
    expect(extractEntityId({ name: 'role' }, null)).toBe('role');
    expect(extractEntityId(null, null)).toBeNull();
  });
});

describe('kernel audit port and redaction', () => {
  test('redacts secrets, bodies and binary metadata', () => {
    expect(
      sanitizeAuditMetadata({
        apiToken: 'secret',
        cardData: 'card-secret',
        nested: { password: 'pw', safe: 'visible' },
        body: 'raw body',
        bytes: new Uint8Array([1, 2]),
        list: [{ secret: 'hidden' }, 'ok'],
      })
    ).toEqual({
      apiToken: '[redacted]',
      body: '[redacted]',
      bytes: '[binary]',
      cardData: '[redacted]',
      list: [{ secret: '[redacted]' }, 'ok'],
      nested: { password: '[redacted]', safe: 'visible' },
    });
  });

  test('recordAuditEvent normalizes system/device events and sanitizes metadata', async () => {
    const { events, unregister } = captureEvents();
    try {
      await recordAuditEvent({
        action: 'card_read',
        actorId: 'device-1',
        actorType: 'device',
        entityId: 'device-1',
        entityType: 'device',
        metadata: { cardData: 'raw-uid', cardId: 'card-1' },
        outcome: 'denied',
        requestId: 'req-device',
        source: 'doorlock.device',
      });
    } finally {
      unregister();
    }

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'card_read',
      actorId: 'device-1',
      actorType: 'device',
      entityId: 'device-1',
      entityType: 'device',
      outcome: 'denied',
      requestId: 'req-device',
      source: 'doorlock.device',
    });
    expect(events[0]?.metadata).toEqual({
      cardData: '[redacted]',
      cardId: 'card-1',
    });
  });

  test('recordActivity derives actor/request context and marks the request', async () => {
    const { events, unregister } = captureEvents();
    try {
      const context = {
        clientIp: '203.0.113.10',
        reqHeaders: new Headers({ 'user-agent': 'test-agent' }),
        requestId: 'req-1',
        user: { id: 'user-1' },
      } as Parameters<typeof recordActivity>[0];

      await withAuditContext(
        {
          actorId: 'user-1',
          actorType: 'user',
          ipAddress: '203.0.113.10',
          requestId: 'req-1',
          source: 'doorlock',
          userAgent: 'test-agent',
        },
        async () => {
          await recordActivity(context, {
            action: 'update',
            entityId: 'card-1',
            entityType: 'card',
            metadata: { name: 'Card', token: 'secret' },
          });
          expect(wasAuditRecorded()).toBe(true);
        }
      );
    } finally {
      unregister();
    }

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'update',
      actorId: 'user-1',
      actorType: 'user',
      entityId: 'card-1',
      entityType: 'card',
      ipAddress: '203.0.113.10',
      outcome: 'success',
      requestId: 'req-1',
      source: 'doorlock',
      userAgent: 'test-agent',
    });
    expect(events[0]?.metadata).toEqual({
      name: 'Card',
      token: '[redacted]',
    });
  });

  test('auditContextFromRequest uses service for anonymous requests', () => {
    expect(
      auditContextFromRequest({
        clientIp: '127.0.0.1',
        reqHeaders: new Headers(),
        requestId: 'req-anon',
        user: null,
      })
    ).toEqual({
      actorId: null,
      actorType: 'service',
      ipAddress: '127.0.0.1',
      requestId: 'req-anon',
      source: null,
      userAgent: null,
    });
  });
});

describe('automatic mutation middleware', () => {
  const makeOptions = (
    method: string,
    next: () => Promise<unknown>,
    context: Record<string, unknown> = {}
  ): unknown => ({
    context,
    next,
    path: ['things', 'create'],
    procedure: {
      '~orpc': {
        route: { method, operationId: 'createThing', path: '/things' },
      },
    },
  });

  const asRunner = (
    middleware: ReturnType<typeof createAuditMiddleware>
  ): ((options: unknown, input: unknown) => Promise<{ output: unknown }>) =>
    middleware as unknown as (
      options: unknown,
      input: unknown
    ) => Promise<{ output: unknown }>;

  test('logs a generic success row with outcome, source and request context', async () => {
    const calls: unknown[] = [];
    const middleware = createAuditMiddleware((_context, log) => {
      calls.push(log);
      return Promise.resolve();
    });
    const run = asRunner(middleware);
    const context = {
      clientIp: '198.51.100.1',
      reqHeaders: new Headers({ 'user-agent': 'agent-x' }),
      requestId: 'req-success',
      user: { id: 'user-1' },
    };

    const result = await run(
      makeOptions(
        'POST',
        () => Promise.resolve({ output: { id: 'new-1' }, context: {} }),
        context
      ),
      { name: 'thing' }
    );

    expect(result.output).toEqual({ id: 'new-1' });
    expect(calls).toEqual([
      {
        action: 'create',
        entityId: 'new-1',
        entityType: 'things',
        metadata: {
          automatic: true,
          method: 'POST',
          operationId: 'createThing',
          path: 'things.create',
          route: '/things',
        },
        outcome: 'success',
        source: 'things',
      },
    ]);
  });

  test('logs denied authorization failures and rethrows the error', async () => {
    const calls: unknown[] = [];
    const middleware = createAuditMiddleware((_context, log) => {
      calls.push(log);
      return Promise.resolve();
    });
    const run = asRunner(middleware);
    const denied = Object.assign(new Error('Forbidden'), {
      code: 'FORBIDDEN',
      status: 403,
    });

    await expect(
      run(
        makeOptions('DELETE', () => Promise.reject(denied)),
        { id: 'entity-1' }
      )
    ).rejects.toBe(denied);

    expect(calls).toEqual([
      {
        action: 'delete',
        entityId: 'entity-1',
        entityType: 'things',
        metadata: {
          automatic: true,
          error: { code: 'FORBIDDEN', name: 'Error', status: 403 },
          method: 'DELETE',
          operationId: 'createThing',
          path: 'things.create',
          route: '/things',
        },
        outcome: 'denied',
        source: 'things',
      },
    ]);
  });

  test('logs failed mutations as failure without raw error messages', async () => {
    const calls: unknown[] = [];
    const middleware = createAuditMiddleware((_context, log) => {
      calls.push(log);
      return Promise.resolve();
    });
    const run = asRunner(middleware);
    const failure = new Error('raw database detail');

    await expect(
      run(
        makeOptions('PATCH', () => Promise.reject(failure)),
        { id: 'entity-2' }
      )
    ).rejects.toBe(failure);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      action: 'update',
      entityId: 'entity-2',
      outcome: 'failure',
      source: 'things',
    });
    expect(JSON.stringify(calls[0])).not.toContain('raw database detail');
  });

  test('keeps a manual record instead of adding a duplicate', async () => {
    const calls: unknown[] = [];
    const middleware = createAuditMiddleware((_context, log) => {
      calls.push(log);
      return Promise.resolve();
    });
    const run = asRunner(middleware);

    await run(
      makeOptions('PATCH', () => {
        markAuditRecorded();
        return Promise.resolve({ output: { id: '1' }, context: {} });
      }),
      { id: '1' }
    );

    expect(calls).toEqual([]);
  });

  test('logs the automatic fallback row when the explicit audit sink write fails', async () => {
    const events: AuditEvent[] = [];
    let attempts = 0;
    const unregister = registerAuditSink((event) => {
      attempts += 1;
      if (attempts === 1) {
        return Promise.reject(new Error('sink unavailable'));
      }
      events.push(event);
      return Promise.resolve();
    });
    const middleware = createAuditMiddleware();
    const run = asRunner(middleware);
    const context = {
      clientIp: '198.51.100.1',
      reqHeaders: new Headers(),
      requestId: 'req-sink-failure',
      user: { id: 'user-1' },
    };
    let recordedAfterFailure = true;
    try {
      await run(
        makeOptions(
          'PATCH',
          async () => {
            await recordActivity(
              context as Parameters<typeof recordActivity>[0],
              {
                action: 'update',
                entityId: 'entity-1',
                entityType: 'thing',
                metadata: { changed: true },
              }
            );
            recordedAfterFailure = wasAuditRecorded();
            return { output: { id: 'entity-1' }, context: {} };
          },
          context
        ),
        { id: 'entity-1' }
      );
    } finally {
      unregister();
    }

    expect(recordedAfterFailure).toBe(false);
    expect(attempts).toBe(2);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'update',
      entityId: 'entity-1',
      entityType: 'things',
      metadata: {
        automatic: true,
        method: 'PATCH',
        operationId: 'createThing',
        path: 'things.create',
        route: '/things',
      },
      outcome: 'success',
      requestId: 'req-sink-failure',
      source: 'things',
    });
  });

  test('keeps a manual record on the failing branch instead of adding a duplicate', async () => {
    const calls: unknown[] = [];
    const middleware = createAuditMiddleware((_context, log) => {
      calls.push(log);
      return Promise.resolve();
    });
    const run = asRunner(middleware);

    await expect(
      run(
        makeOptions('POST', () => {
          markAuditRecorded();
          return Promise.reject(new Error('after explicit record'));
        }),
        {}
      )
    ).rejects.toThrow('after explicit record');

    expect(calls).toEqual([]);
  });

  test('marks a committed transaction record and skips the generic duplicate', async () => {
    const txEvents: AuditEvent[] = [];
    const events: AuditEvent[] = [];
    const unregister = registerAuditSink((event, tx) => {
      if (tx) {
        txEvents.push(event);
      } else {
        events.push(event);
      }
      return Promise.resolve();
    });
    const middleware = createAuditMiddleware();
    const run = asRunner(middleware);
    const context = {
      clientIp: '198.51.100.1',
      reqHeaders: new Headers(),
      requestId: 'req-tx-commit',
      user: { id: 'user-1' },
    };
    try {
      await run(
        makeOptions(
          'PATCH',
          async () => {
            await withAuditCommit(async () => {
              await recordActivity(
                context as Parameters<typeof recordActivity>[0],
                {
                  action: 'update',
                  entityId: 'entity-1',
                  entityType: 'thing',
                  metadata: { changed: true },
                },
                { tx: true }
              );
            });
            return { output: { id: 'entity-1' }, context: {} };
          },
          context
        ),
        { id: 'entity-1' }
      );
    } finally {
      unregister();
    }

    expect(txEvents).toHaveLength(1);
    expect(txEvents[0]).toMatchObject({
      action: 'update',
      entityId: 'entity-1',
      outcome: 'success',
    });
    expect(events).toEqual([]);
  });

  test('a rolled-back transaction leaves no success row and keeps the failure row', async () => {
    const txEvents: AuditEvent[] = [];
    const events: AuditEvent[] = [];
    const unregister = registerAuditSink((event, tx) => {
      if (tx) {
        txEvents.push(event);
      } else {
        events.push(event);
      }
      return Promise.resolve();
    });
    const middleware = createAuditMiddleware();
    const run = asRunner(middleware);
    const context = {
      clientIp: '198.51.100.1',
      reqHeaders: new Headers(),
      requestId: 'req-tx-rollback',
      user: { id: 'user-1' },
    };
    const rollbackError = new Error('constraint failed');
    try {
      await expect(
        run(
          makeOptions(
            'POST',
            async () => {
              try {
                await withAuditCommit(async () => {
                  await recordActivity(
                    context as Parameters<typeof recordActivity>[0],
                    {
                      action: 'create',
                      entityId: 'entity-2',
                      entityType: 'thing',
                      metadata: { changed: true },
                    },
                    { tx: true }
                  );
                  throw rollbackError;
                });
              } catch (error) {
                // A rolled-back transaction discards the writes it made.
                txEvents.length = 0;
                throw error;
              }
            },
            context
          ),
          { id: 'entity-2' }
        )
      ).rejects.toBe(rollbackError);
    } finally {
      unregister();
    }

    expect(txEvents).toEqual([]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'create',
      entityId: 'entity-2',
      entityType: 'things',
      outcome: 'failure',
      requestId: 'req-tx-rollback',
    });
  });

  test('ignores read-only procedures', async () => {
    let called = false;
    const middleware = createAuditMiddleware(() => {
      called = true;
      return Promise.resolve();
    });
    const run = asRunner(middleware);

    await run(
      makeOptions('GET', () =>
        Promise.resolve({ output: { ok: true }, context: {} })
      ),
      undefined
    );

    expect(called).toBe(false);
  });
});

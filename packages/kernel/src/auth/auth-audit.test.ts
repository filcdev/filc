import { afterEach, describe, expect, mock, test } from 'bun:test';

import { type AuditEvent, registerAuditSink } from '@filcdev/kernel/audit';

let handler: (request: Request) => Promise<Response> = () =>
  Promise.resolve(new Response(null, { status: 200 }));
let sessionUser: { id: string } | null = null;
let lookupSession: (headers: Headers) => { id: string } | null = () =>
  sessionUser ? sessionUser : null;
let sessionRequests: Headers[] = [];
const debugLogs: unknown[][] = [];
const errorLogs: unknown[][] = [];

await mock.module('./server', () => ({
  auth: {
    api: {
      getSession: ({ headers }: { headers: Headers }) => {
        sessionRequests.push(headers);
        const user = lookupSession(headers);
        return Promise.resolve(user ? { user } : null);
      },
    },
    handler: (request: Request) => handler(request),
  },
}));
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: (...args: unknown[]) => {
      debugLogs.push(args);
    },
    error: (...args: unknown[]) => {
      errorLogs.push(args);
    },
    info: () => undefined,
    trace: () => undefined,
    warn: () => undefined,
    warning: () => undefined,
  }),
}));

const { handleAuditedAuth } = await import('./auth-audit');

const capture = () => {
  const events: AuditEvent[] = [];
  const unregister = registerAuditSink((event) => {
    events.push(event);
    return Promise.resolve();
  });
  return { events, unregister };
};

let unregister: (() => void) | null = null;
afterEach(() => {
  unregister?.();
  unregister = null;
  sessionUser = null;
  lookupSession = () => (sessionUser ? sessionUser : null);
  sessionRequests = [];
  debugLogs.length = 0;
  errorLogs.length = 0;
});

describe('handleAuditedAuth', () => {
  test('audits a mutation without storing request secrets and passes responses through', async () => {
    const captured = capture();
    unregister = captured.unregister;
    sessionUser = { id: 'user-1' };
    handler = () =>
      Promise.resolve(new Response('{"token":"secret"}', { status: 200 }));

    const request = new Request('https://filc.test/api/auth/api-key/create', {
      body: JSON.stringify({ password: 'secret' }),
      headers: { 'user-agent': 'test-agent' },
      method: 'POST',
    });
    const response = await handleAuditedAuth(request, 'req-auth-1', '10.0.0.1');

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"token":"secret"}');
    expect(sessionRequests).toHaveLength(1);
    expect(captured.events).toHaveLength(1);
    expect(captured.events[0]).toMatchObject({
      action: 'api-key.create',
      actorId: 'user-1',
      actorType: 'user',
      entityId: 'user-1',
      entityType: 'auth',
      ipAddress: '10.0.0.1',
      outcome: 'success',
      requestId: 'req-auth-1',
      source: 'auth',
      userAgent: 'test-agent',
    });
    expect(captured.events[0]?.metadata).toEqual({
      method: 'POST',
      path: '/api/auth/api-key/create',
      status: 200,
    });
    expect(JSON.stringify(captured.events[0])).not.toContain('secret');
  });

  test('enriches a pre-session mutation from response cookies without consuming the body', async () => {
    const captured = capture();
    unregister = captured.unregister;
    lookupSession = (headers) =>
      headers.get('cookie')?.includes('filc.session_token=new-token')
        ? { id: 'new-user' }
        : null;
    handler = () => {
      const response = new Response('{"ok":true}', { status: 200 });
      response.headers.append(
        'set-cookie',
        'filc.state=state-value; Path=/; HttpOnly'
      );
      response.headers.append(
        'set-cookie',
        'filc.session_token=new-token; Path=/; HttpOnly'
      );
      return Promise.resolve(response);
    };

    const request = new Request('https://filc.test/api/auth/sign-in/email', {
      body: JSON.stringify({ email: 'u@example.test', password: 'secret' }),
      headers: { cookie: 'legacy=keep-me' },
      method: 'POST',
    });
    const response = await handleAuditedAuth(request, 'req-auth-cookie');

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"ok":true}');
    expect(sessionRequests).toHaveLength(2);
    const postHeaders = sessionRequests[1];
    expect(postHeaders?.get('cookie')).toBe(
      'legacy=keep-me; filc.state=state-value; filc.session_token=new-token'
    );
    expect(captured.events).toHaveLength(1);
    expect(captured.events[0]).toMatchObject({
      action: 'sign-in.email',
      actorId: 'new-user',
      actorType: 'user',
      entityId: 'new-user',
      outcome: 'success',
      source: 'auth',
    });
    expect(JSON.stringify(captured.events[0])).not.toContain('new-token');
    expect(JSON.stringify(captured.events[0])).not.toContain('state-value');
  });

  test('keeps the service actor for redirects and session-less successes', async () => {
    const captured = capture();
    unregister = captured.unregister;

    handler = () => {
      const response = new Response(null, {
        headers: { location: 'https://idp.example.test/login' },
        status: 302,
      });
      response.headers.append(
        'set-cookie',
        'filc.state=redirect-state; Path=/'
      );
      return Promise.resolve(response);
    };
    await handleAuditedAuth(
      new Request('https://filc.test/api/auth/sign-in/social', {
        method: 'POST',
      }),
      'req-auth-redirect'
    );
    expect(sessionRequests).toHaveLength(1);

    handler = () => {
      const response = new Response(null, { status: 200 });
      response.headers.append('set-cookie', 'filc.state=start-state; Path=/');
      return Promise.resolve(response);
    };
    await handleAuditedAuth(
      new Request('https://filc.test/api/auth/sign-in/social', {
        method: 'POST',
      }),
      'req-auth-start'
    );
    expect(sessionRequests).toHaveLength(3);

    expect(captured.events.map((event) => event.actorType)).toEqual([
      'service',
      'service',
    ]);
    expect(captured.events[0]).toMatchObject({
      action: 'sign-in.social',
      actorId: null,
      outcome: 'success',
    });
  });

  test('falls back to service when the post-handler session lookup fails and logs it', async () => {
    const captured = capture();
    unregister = captured.unregister;
    let calls = 0;
    lookupSession = () => {
      calls += 1;
      if (calls === 1) {
        return null;
      }
      throw new Error('lookup failed');
    };
    handler = () => {
      const response = new Response(null, { status: 200 });
      response.headers.append('set-cookie', 'filc.session_token=tok; Path=/');
      return Promise.resolve(response);
    };

    await handleAuditedAuth(
      new Request('https://filc.test/api/auth/sign-in/email', {
        method: 'POST',
      }),
      'req-auth-lookup-fail'
    );

    expect(captured.events).toHaveLength(1);
    expect(captured.events[0]).toMatchObject({
      actorId: null,
      actorType: 'service',
      outcome: 'success',
    });
    expect(debugLogs.length).toBeGreaterThanOrEqual(1);
  });

  test('records denied and failed auth responses', async () => {
    const captured = capture();
    unregister = captured.unregister;

    handler = () => Promise.resolve(new Response(null, { status: 401 }));
    await handleAuditedAuth(
      new Request('https://filc.test/api/auth/sign-in/social', {
        method: 'POST',
      }),
      'req-auth-2'
    );
    handler = () => Promise.resolve(new Response(null, { status: 500 }));
    await handleAuditedAuth(
      new Request('https://filc.test/api/auth/sign-out', { method: 'POST' }),
      'req-auth-3'
    );

    expect(captured.events.map((event) => event.outcome)).toEqual([
      'denied',
      'failure',
    ]);
    expect(captured.events[0]).toMatchObject({
      action: 'sign-in.social',
      actorType: 'service',
    });
  });

  test('records a thrown auth handler, logs it and rethrows', async () => {
    const captured = capture();
    unregister = captured.unregister;
    const boom = new Error('boom');
    handler = () => Promise.reject(boom);

    await expect(
      handleAuditedAuth(
        new Request('https://filc.test/api/auth/sign-out', { method: 'POST' }),
        'req-auth-4'
      )
    ).rejects.toBe(boom);

    expect(captured.events).toHaveLength(1);
    expect(captured.events[0]).toMatchObject({
      action: 'sign-out',
      metadata: {
        errorName: 'Error',
        method: 'POST',
        path: '/api/auth/sign-out',
      },
      outcome: 'failure',
      requestId: 'req-auth-4',
    });
    expect(errorLogs).toHaveLength(1);
    expect(JSON.stringify(errorLogs[0])).toContain('sign-out');
  });

  test('does not audit read-only auth requests', async () => {
    const captured = capture();
    unregister = captured.unregister;
    handler = () => Promise.resolve(new Response('{}', { status: 200 }));

    await handleAuditedAuth(
      new Request('https://filc.test/api/auth/get-session', { method: 'GET' }),
      'req-auth-5'
    );

    expect(captured.events).toEqual([]);
  });
});

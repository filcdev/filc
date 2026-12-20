import { afterEach, describe, expect, it } from 'bun:test';

import {
  registerAuthHook,
  resetAuthHooks,
  runAuthAfterHooks,
  runAuthBeforeHooks,
} from './auth-hooks';

afterEach(() => {
  resetAuthHooks();
});

describe('kernel auth hook registry', () => {
  it('runs after-hooks in registration order and supports unregistering', async () => {
    const calls: string[] = [];
    registerAuthHook('session.create.after', (session) => {
      calls.push(`first:${session.userId}`);
    });
    const unregister = registerAuthHook('session.create.after', (session) => {
      calls.push(`second:${session.userId}`);
    });
    registerAuthHook('session.create.after', (session) => {
      calls.push(`third:${session.userId}`);
    });

    await runAuthAfterHooks('session.create.after', { userId: 'user-1' });
    expect(calls).toEqual(['first:user-1', 'second:user-1', 'third:user-1']);

    calls.length = 0;
    unregister();
    await runAuthAfterHooks('session.create.after', { userId: 'user-1' });
    expect(calls).toEqual(['first:user-1', 'third:user-1']);
  });

  it('isolates a failing after-hook so later hooks still run', async () => {
    const calls: string[] = [];
    registerAuthHook('user.create.after', () => {
      throw new Error('boom');
    });
    registerAuthHook('user.create.after', (user) => {
      calls.push(String(user.id));
    });

    await runAuthAfterHooks('user.create.after', { id: 'user-1' });
    expect(calls).toEqual(['user-1']);
  });

  it('composes before-hook data sequentially over the user record', async () => {
    const seen: (string | null | undefined)[] = [];
    const unregister = registerAuthHook('user.create.before', (user) => {
      seen.push(user.image);
      return { data: { image: 'stored.png' } };
    });
    registerAuthHook('user.create.before', (user) => {
      seen.push(user.image);
      return { data: { roles: ['user'] } };
    });

    const result = await runAuthBeforeHooks('user.create.before', {
      email: 'user@example.com',
      id: 'user-1',
      image: 'data:image/png;base64,abc',
    });

    expect(seen).toEqual(['data:image/png;base64,abc', 'stored.png']);
    expect(result).toEqual({
      data: { image: 'stored.png', roles: ['user'] },
    });

    unregister();
    expect(
      await runAuthBeforeHooks('user.create.before', { id: 'user-2' })
    ).toEqual({ data: { roles: ['user'] } });
  });

  it('returns undefined when before-hooks produce no data', async () => {
    registerAuthHook('user.update.before', () => undefined);
    expect(
      await runAuthBeforeHooks('user.update.before', { id: 'user-1' })
    ).toBeUndefined();
  });
});

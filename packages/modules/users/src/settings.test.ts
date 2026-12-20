import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

const languages = new Map<string, string>();
const moduleWrites: string[] = [];

await mock.module('@filcdev/kernel/preferences-store', () => ({
  getUserLanguage: (userId: string) => Promise.resolve(languages.get(userId)),
  updateUserLanguage: (userId: string, language: string) => {
    moduleWrites.push('language');
    languages.set(userId, language);
    return Promise.resolve(language);
  },
  getUserModulePreferences: () => {
    throw new Error('core settings must not read module payloads');
  },
  updateUserModulePreferences: () => {
    throw new Error('core settings must not write module payloads');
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
const { getUsersSettings, updateUsersSettings } = await import('./settings');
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
  languages.clear();
  moduleWrites.length = 0;
});

afterAll(() => {
  mock.restore();
});

describe('users core preference handlers', () => {
  test('reads the default language when no core row exists', async () => {
    const settings = await call(getUsersSettings, undefined, {
      context,
      path: ['users', 'settings'],
    });

    expect(settings).toEqual({ language: 'hu' });
    expect(moduleWrites).toEqual([]);
  });

  test('updates only the core language', async () => {
    const settings = await call(
      updateUsersSettings,
      { language: 'en' },
      { context, path: ['users', 'updateSettings'] }
    );

    expect(settings).toEqual({ language: 'en' });
    expect(
      await call(getUsersSettings, undefined, {
        context,
        path: ['users', 'settings'],
      })
    ).toEqual({ language: 'en' });
    expect(moduleWrites).toEqual(['language']);
  });
});

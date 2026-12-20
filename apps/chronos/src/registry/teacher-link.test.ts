import { afterEach, beforeEach, expect, mock, test } from 'bun:test';

import { type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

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
await mock.module('@filcdev/module-navigator/public', () => ({
  registerNavigatorKioskKind: noop,
}));
await mock.module('@filcdev/module-news/public', () => ({
  registerNewsNotificationPreviews: noop,
}));
await mock.module('@filcdev/module-timetable/public', () => ({
  registerTimetableNotificationPreviews: noop,
}));
await mock.module('@/registry/auth-hooks', () => ({
  registerModuleAuthHooks: noop,
}));
await mock.module('@/registry/preferences', () => ({
  registerModulePreferences: noop,
}));

const schoolCalls = { isTeacherUser: [] as string[], linked: 0 };
await mock.module('@filcdev/module-school/public', () => ({
  isTeacherUser: (userId: string) => {
    schoolCalls.isTeacherUser.push(userId);
    return Promise.resolve(true);
  },
  linkedTeacherExists: (userId: SQLWrapper) => {
    schoolCalls.linked += 1;
    return sql<boolean>`${userId} is not null`;
  },
}));

type RegisteredResolver = {
  isTeacherUser: (userId: string) => Promise<boolean>;
  linkedTeacherExists: (userId: string | SQLWrapper) => SQL<boolean>;
};
let registered: RegisteredResolver | null = null;
await mock.module('@filcdev/module-notifications/public', () => ({
  registerTeacherLinkResolver: (resolver: RegisteredResolver | null) => {
    registered = resolver;
  },
}));

const { registerModuleExtensions } = await import('./extensions');
const { applyModuleStateChanges, configureModules, resetModuleRuntime } =
  await import('@filcdev/kernel/module');

const manifests = [
  { dependsOn: [], id: 'notifications', required: false, routeKeys: [] },
  { dependsOn: [], id: 'school', required: false, routeKeys: [] },
] as const;

const dialect = new PgDialect();
const render = (expression: SQL) => dialect.sqlToQuery(expression);

beforeEach(() => {
  registered = null;
  schoolCalls.isTeacherUser.length = 0;
  schoolCalls.linked = 0;
  resetModuleRuntime();
  configureModules(manifests);
  registerModuleExtensions();
});

afterEach(() => {
  resetModuleRuntime();
});

test('app composition registers the school-backed teacher link resolver', () => {
  expect(registered).not.toBeNull();
});

test('delegates teacher checks to school while the school module is enabled', async () => {
  const resolver = registered;
  if (!resolver) {
    throw new Error('resolver not registered');
  }
  expect(await resolver.isTeacherUser('teacher-1')).toBe(true);
  expect(schoolCalls.isTeacherUser).toEqual(['teacher-1']);
  expect(render(resolver.linkedTeacherExists('user-1')).sql).toContain(
    'is not null'
  );
  expect(schoolCalls.linked).toBe(1);
});

test('falls back to non-teacher defaults while the school module is disabled', async () => {
  const resolver = registered;
  if (!resolver) {
    throw new Error('resolver not registered');
  }
  applyModuleStateChanges([{ enabled: false, moduleId: 'school' }]);

  expect(await resolver.isTeacherUser('teacher-1')).toBe(false);
  expect(schoolCalls.isTeacherUser).toEqual([]);
  expect(render(resolver.linkedTeacherExists('user-1'))).toEqual({
    params: [],
    sql: 'false',
  });
  expect(schoolCalls.linked).toBe(0);
});

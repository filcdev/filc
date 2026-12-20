import { afterEach, beforeEach, expect, mock, test } from 'bun:test';

import { type SQL, type SQLWrapper } from 'drizzle-orm';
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

const state = { selects: 0, teacherFound: false };
await mock.module('@filcdev/kernel/db', () => ({
  db: {
    select: () => {
      state.selects += 1;
      const rows = state.teacherFound ? [{ id: 't1' }] : [];
      return {
        from: () => ({
          where: () => {
            const builder = Object.assign(Promise.resolve(rows), {
              limit: () => Promise.resolve(rows),
            });
            return builder;
          },
        }),
      };
    },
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

const { schoolRuntime } = await import('@filcdev/module-school/runtime');
await mock.module('@/registry/generated-runtime', () => ({
  moduleRuntimes: [{ id: 'school', runtime: schoolRuntime }],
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
  state.selects = 0;
  state.teacherFound = false;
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
  state.teacherFound = true;
  expect(await resolver.isTeacherUser('teacher-1')).toBe(true);
  expect(state.selects).toBeGreaterThan(0);
  const rendered = render(resolver.linkedTeacherExists('user-1'));
  expect(rendered.sql).not.toBe('false');
});

test('falls back to non-teacher defaults while the school module is disabled', async () => {
  const resolver = registered;
  if (!resolver) {
    throw new Error('resolver not registered');
  }
  state.teacherFound = true;
  applyModuleStateChanges([{ enabled: false, moduleId: 'school' }]);

  expect(await resolver.isTeacherUser('teacher-1')).toBe(false);
  expect(render(resolver.linkedTeacherExists('user-1'))).toEqual({
    params: [],
    sql: 'false',
  });
  expect(state.selects).toBe(0);
});

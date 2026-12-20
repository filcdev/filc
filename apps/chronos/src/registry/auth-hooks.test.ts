import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';

import { user as userTable } from '@filcdev/kernel/database/schema/authentication';
import { userPreferences } from '@filcdev/kernel/preferences';
import { registerWifiAuthHooks, wifiUser } from '@filcdev/module-wifi/public';

/**
 * App auth hooks read module tables through `@filcdev/kernel/db`. The database,
 * env and avatar helpers are stubbed before the hook modules are dynamically
 * imported; this keeps the test focused on the registration wiring and link
 * decisions rather than a live Postgres.
 */

type UserRow = { email: string; id: string; name: string };

const state: {
  inserts: { table: unknown; values: Record<string, unknown> }[];
  teacherCandidates: { id: string }[];
  updates: { table: unknown; values: Record<string, unknown> }[];
  userRows: UserRow[];
  wifiLink: { id: string } | undefined;
} = {
  inserts: [],
  teacherCandidates: [],
  updates: [],
  userRows: [],
  wifiLink: undefined,
};

const select = (fields: Record<string, unknown>) => ({
  from: (table: unknown) => {
    let result: unknown[] = [];
    if (table === userTable) {
      result = state.userRows;
    } else if (table === teacher && 'id' in fields) {
      result = state.teacherCandidates;
    }
    const builder: Promise<unknown[]> & {
      limit: (count: number) => Promise<unknown[]>;
      where: () => typeof builder;
    } = Object.assign(Promise.resolve(result), {
      limit: (count: number) => Promise.resolve(result.slice(0, count)),
      where: () => builder,
    });
    return builder;
  },
});

const update = (table: unknown) => ({
  set: (values: Record<string, unknown>) => {
    state.updates.push({ table, values });
    return {
      where: () => {
        const result =
          table === wifiUser && state.wifiLink ? [state.wifiLink] : [];
        return Object.assign(Promise.resolve(result), {
          returning: () => Promise.resolve(result),
        });
      },
    };
  },
});

const fakeDb = {
  insert: (table: unknown) => ({
    values: (values: Record<string, unknown>) => {
      state.inserts.push({ table, values });
      return {
        onConflictDoNothing: () => Promise.resolve(),
        returning: () => Promise.resolve([{ id: 'pref-1', ...values }]),
      };
    },
  }),
  select,
  update,
};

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
await mock.module('@filcdev/kernel/db', () => ({ db: fakeDb }));
await mock.module('@filcdev/kernel/env', () => ({
  env: { adminEmail: 'admin@example.com' },
}));
await mock.module('@filcdev/kernel/auth/avatars', () => ({
  isInlineImage: (value: unknown) =>
    typeof value === 'string' && value.startsWith('data:'),
  withStoredImage: (user: Record<string, unknown>, event: string) => {
    if (typeof user.image !== 'string' || !user.image.startsWith('data:')) {
      return Promise.resolve(user);
    }
    return Promise.resolve({ ...user, image: `stored:${event}` });
  },
}));

const { registerSchoolAuthHooks, teacher } =
  await import('@filcdev/module-school/public');
const { registerModuleAuthHooks } = await import('@/registry/auth-hooks');
const { resetAuthHooks, runAuthAfterHooks, runAuthBeforeHooks } =
  await import('@filcdev/kernel/auth-hooks');

beforeEach(() => {
  state.inserts.length = 0;
  state.teacherCandidates.length = 0;
  state.updates.length = 0;
  state.userRows.length = 0;
  state.wifiLink = undefined;
  resetAuthHooks();
  registerSchoolAuthHooks();
  registerWifiAuthHooks();
  registerModuleAuthHooks();
});

afterAll(() => {
  resetAuthHooks();
});

describe('module auth hooks', () => {
  it('creates the preferences row when a user is created', async () => {
    await runAuthAfterHooks('user.create.after', {
      email: 'new@example.com',
      id: 'user-1',
      name: 'New User',
    });

    expect(state.inserts).toEqual([
      { table: userPreferences, values: { userId: 'user-1' } },
    ]);
  });

  it('links a teacher by email and unique full name and claims a WiFi account on session create', async () => {
    state.userRows.push({
      email: 'Teacher@Example.com',
      id: 'user-1',
      name: 'Jane Doe',
    });
    state.teacherCandidates.push({ id: 'teacher-1' });
    state.wifiLink = { id: 'wifi-1' };

    await runAuthAfterHooks('session.create.after', { userId: 'user-1' });

    const teacherUpdates = state.updates.filter(
      (entry) => entry.table === teacher
    );
    expect(teacherUpdates).toHaveLength(2);
    expect(teacherUpdates[0]?.values.userId).toBe('user-1');
    expect(teacherUpdates[1]?.values.userId).toBe('user-1');

    const wifiUpdates = state.updates.filter(
      (entry) => entry.table === wifiUser
    );
    expect(wifiUpdates).toHaveLength(1);
    expect(wifiUpdates[0]?.values).toEqual({
      createdBy: 'user-1',
      userId: 'user-1',
    });
  });

  it('skips the full-name teacher link when the name is ambiguous', async () => {
    state.userRows.push({
      email: 'teacher@example.com',
      id: 'user-1',
      name: 'Jane Doe',
    });
    state.teacherCandidates.push({ id: 'teacher-1' }, { id: 'teacher-2' });

    await runAuthAfterHooks('session.create.after', { userId: 'user-1' });

    const teacherUpdates = state.updates.filter(
      (entry) => entry.table === teacher
    );
    // Only the exact email match updated a teacher row; the two same-name
    // candidates were left alone.
    expect(teacherUpdates).toHaveLength(1);
  });

  it('does nothing when the session user has no email or name', async () => {
    await runAuthAfterHooks('session.create.after', { userId: 'missing' });

    expect(state.updates).toHaveLength(0);
    expect(state.inserts).toHaveLength(0);
  });

  it('stores inline images and assigns the admin role on user create', async () => {
    const result = await runAuthBeforeHooks('user.create.before', {
      email: 'admin@example.com',
      id: 'user-1',
      image: 'data:image/png;base64,abc',
    });

    expect(result).toEqual({
      data: {
        email: 'admin@example.com',
        id: 'user-1',
        image: 'stored:user.create',
        roles: ['user', 'admin'],
      },
    });

    const regular = await runAuthBeforeHooks('user.create.before', {
      email: 'user@example.com',
      id: 'user-2',
    });
    expect(regular).toEqual({
      data: { email: 'user@example.com', id: 'user-2', roles: ['user'] },
    });
  });

  it('replaces an inline image on user update only', async () => {
    const updated = await runAuthBeforeHooks('user.update.before', {
      id: 'user-1',
      image: 'data:image/png;base64,abc',
    });
    expect(updated).toEqual({
      data: { id: 'user-1', image: 'stored:user.update' },
    });

    const untouched = await runAuthBeforeHooks('user.update.before', {
      id: 'user-1',
      image: 'https://cdn.example.com/avatar.png',
    });
    expect(untouched).toBeUndefined();
  });
});

import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from 'bun:test';

import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import {
  userModulePreferences,
  userPreferences,
} from './database/schema/preferences';
import {
  registerPreferenceModule,
  resetPreferenceModules,
} from './preferences';

type CoreRow = typeof userPreferences.$inferSelect;
type ModuleRow = typeof userModulePreferences.$inferSelect;

const state: { core: CoreRow[]; modules: ModuleRow[] } = {
  core: [],
  modules: [],
};

const collectConditions = (
  node: unknown,
  out: Array<[unknown, unknown]>
): void => {
  if (!node || typeof node !== 'object') {
    return;
  }
  const chunks = (node as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) {
    return;
  }
  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index] as {
      name?: string;
      table?: unknown;
      value?: string;
    };
    if (chunk?.table && typeof chunk.name === 'string') {
      const rawOp = (chunks[index + 1] as { value?: unknown })?.value;
      let op = '';
      if (typeof rawOp === 'string') {
        op = rawOp;
      } else if (Array.isArray(rawOp)) {
        op = rawOp
          .map((part) => (typeof part === 'string' ? part : ''))
          .join('');
      }
      const value = chunks[index + 2];
      if (op.includes('=') && value && typeof value === 'object') {
        out.push([chunk, (value as { value?: unknown }).value]);
      } else if (op.includes('in') && Array.isArray(value)) {
        out.push([
          chunk,
          value.map((param) => (param as { value?: unknown }).value),
        ]);
      }
      continue;
    }
    collectConditions(chunk, out);
  }
};

const matching = <T extends Record<string, unknown>>(
  rows: T[],
  condition: unknown,
  table: unknown
): T[] => {
  if (!condition) {
    return rows;
  }
  const conditions: Array<[unknown, unknown]> = [];
  collectConditions(condition, conditions);
  const tableEntries =
    table && typeof table === 'object' ? Object.entries(table) : [];
  return rows.filter((row) =>
    conditions.every(([column, value]) => {
      const key = tableEntries.find(
        ([, candidate]) => candidate === column
      )?.[0];
      if (!key) {
        return true;
      }
      return Array.isArray(value)
        ? value.includes(row[key])
        : row[key] === value;
    })
  );
};

const now = () => new Date('2026-01-01T00:00:00.000Z');

const insertRow = (table: unknown, values: Record<string, unknown>) => {
  if (table === userPreferences) {
    const existing = state.core.find((row) => row.userId === values.userId);
    if (existing) {
      return { conflict: true as const, row: existing };
    }
    const row: CoreRow = {
      createdAt: now(),
      id: crypto.randomUUID(),
      language: typeof values.language === 'string' ? values.language : 'hu',
      updatedAt: now(),
      userId: String(values.userId),
    };
    state.core.push(row);
    return { conflict: false as const, row };
  }
  if (table === userModulePreferences) {
    const existing = state.modules.find(
      (row) => row.userId === values.userId && row.moduleId === values.moduleId
    );
    if (existing) {
      return { conflict: true as const, row: existing };
    }
    const row: ModuleRow = {
      createdAt: now(),
      id: crypto.randomUUID(),
      moduleId: String(values.moduleId),
      preferences: (values.preferences ?? {}) as Record<string, unknown>,
      updatedAt: now(),
      userId: String(values.userId),
    };
    state.modules.push(row);
    return { conflict: false as const, row };
  }
  throw new Error('Unexpected table in fake db');
};

const tableRows = (table: unknown): Record<string, unknown>[] => {
  if (table === userPreferences) {
    return state.core;
  }
  if (table === userModulePreferences) {
    return state.modules;
  }
  return [];
};

const cloneRows = <T extends Record<string, unknown>>(rows: T[]): T[] =>
  rows.map((row) => structuredClone(row));

const locks: unknown[] = [];
let transactionCount = 0;
let lockTail: Promise<void> = Promise.resolve();

const insertMethod = (table: unknown) => ({
  values: (values: Record<string, unknown>) => {
    const insert = () => insertRow(table, values);
    return {
      onConflictDoNothing: () => {
        insert();
        return Promise.resolve();
      },
      onConflictDoUpdate: ({ set }: { set: Record<string, unknown> }) => {
        const result = insert();
        if (result.conflict) {
          Object.assign(result.row, set);
        }
        return Promise.resolve();
      },
      returning: () => {
        const result = insert();
        return Promise.resolve([structuredClone(result.row)]);
      },
    };
  },
});

const selectMethod = () => ({
  from: (table: unknown) => ({
    where: (condition?: unknown) => {
      const result = cloneRows(matching(tableRows(table), condition, table));
      return Object.assign(Promise.resolve(result), {
        limit: (count: number) => Promise.resolve(result.slice(0, count)),
      });
    },
  }),
});

const updateMethod = (table: unknown) => ({
  set: (values: Record<string, unknown>) => ({
    where: (condition: unknown) => ({
      returning: () => {
        const rows = matching(tableRows(table), condition, table);
        for (const row of rows) {
          Object.assign(row, values, { updatedAt: now() });
        }
        return Promise.resolve(cloneRows(rows));
      },
    }),
  }),
});

const fakeDb = {
  insert: insertMethod,
  select: selectMethod,
  update: updateMethod,
  transaction: async <T>(
    callback: (tx: {
      execute: (query: unknown) => Promise<void>;
      insert: typeof insertMethod;
      select: typeof selectMethod;
      update: typeof updateMethod;
    }) => Promise<T>
  ): Promise<T> => {
    transactionCount += 1;
    const snapshot = structuredClone(state);
    let releaseLock: () => void = () => undefined;
    const tx = {
      execute: async (query: unknown) => {
        locks.push(query);
        const previous = lockTail;
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        lockTail = previous.then(() => gate);
        await previous;
        releaseLock = release;
        await Promise.resolve();
      },
      insert: insertMethod,
      select: selectMethod,
      update: updateMethod,
    };
    try {
      return await callback(tx);
    } catch (error) {
      state.core.splice(0, state.core.length, ...snapshot.core);
      state.modules.splice(0, state.modules.length, ...snapshot.modules);
      throw error;
    } finally {
      releaseLock();
    }
  },
};

await mock.module('./db', () => ({ db: fakeDb }));

const store = await import('./preferences-store');
const preferences = await import('./preferences');

beforeEach(() => {
  state.core.length = 0;
  state.modules.length = 0;
  locks.length = 0;
  transactionCount = 0;
  lockTail = Promise.resolve();
  resetPreferenceModules();
  registerPreferenceModule({
    defaults: {
      colorScheme: 'default',
      siteThemeEnabled: true,
      theme: 'system',
    },
    moduleId: 'theme',
    validate: (incoming) => {
      if ('theme' in incoming && typeof incoming.theme !== 'string') {
        throw new Error('Expected a string theme');
      }
      return incoming;
    },
  });
  registerPreferenceModule({
    defaults: { timetableView: 'class' },
    moduleId: 'timetable',
  });
  registerPreferenceModule({
    defaults: { notificationPreferences: {} },
    merge: (stored, incoming) => ({
      notificationPreferences: {
        ...(stored.notificationPreferences as Record<string, boolean>),
        ...(incoming.notificationPreferences as Record<string, boolean>),
      },
    }),
    moduleId: 'notifications',
    parse: (stored) => {
      const storedPrefs = stored.notificationPreferences as
        Record<string, boolean> | undefined;
      const emailEnabled =
        storedPrefs?.channelsEnabled === false
          ? false
          : (storedPrefs?.emailEnabled ?? true);
      return {
        notificationPreferences: {
          announcement: true,
          ...storedPrefs,
          channelsEnabled: true,
          emailEnabled,
        },
      };
    },
    validate: (incoming) => {
      if (
        typeof incoming.notificationPreferences !== 'object' ||
        incoming.notificationPreferences === null
      ) {
        throw new Error('Expected an object');
      }
      return incoming;
    },
  });
});

afterEach(() => {
  resetPreferenceModules();
});

afterAll(() => {
  mock.restore();
});

describe('kernel preferences store', () => {
  it('reads defaults without creating module rows (lazy creation)', async () => {
    await store.ensureUserPreferences('u1');

    const prefs = await store.getUserPreferences('u1');

    expect(prefs?.language).toBe('hu');
    expect(prefs?.theme).toBe('system');
    expect(prefs?.timetableView).toBe('class');
    expect(prefs).toBeDefined();
    expect(prefs?.notificationPreferences).toEqual({
      announcement: true,
      channelsEnabled: true,
      emailEnabled: true,
    });
    expect(state.modules).toHaveLength(0);
  });

  it('updates core language and each module payload in its own scoped row', async () => {
    await store.updateUserPreferences('u1', {
      colorScheme: 'nord',
      language: 'en',
      theme: 'dark',
      timetableView: 'teacher',
    });

    expect(state.core).toHaveLength(1);
    expect(state.core[0]?.language).toBe('en');
    const moduleEntries: Array<[string, Record<string, unknown>]> =
      state.modules.map((row) => [row.moduleId, row.preferences]);
    expect(moduleEntries.sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['theme', { colorScheme: 'nord', siteThemeEnabled: true, theme: 'dark' }],
      ['timetable', { timetableView: 'teacher' }],
    ]);

    const prefs = await store.getUserPreferences('u1');
    expect(prefs?.language).toBe('en');
    expect(prefs?.colorScheme).toBe('nord');
    expect(prefs?.timetableView).toBe('teacher');
  });

  it('upserts lazily on the first write and keeps module patches scoped', async () => {
    await store.updateUserPreferences('u1', { timetableView: 'teacher' });
    await store.updateUserPreferences('u1', { theme: 'dark' });

    expect(state.modules).toHaveLength(2);
    const timetable = state.modules.find((row) => row.moduleId === 'timetable');
    expect(timetable?.preferences).toEqual({ timetableView: 'teacher' });
    const theme = state.modules.find((row) => row.moduleId === 'theme');
    expect(theme?.preferences).toEqual({
      colorScheme: 'default',
      siteThemeEnabled: true,
      theme: 'dark',
    });
  });

  it('keeps legacy notification channelsEnabled:false resolving to email off', async () => {
    await store.updateUserPreferences('u1', {
      notificationPreferences: { blogPost: true },
    });
    const row = state.modules.find(
      (entry) => entry.moduleId === 'notifications'
    );
    if (!row) {
      throw new Error('expected a notifications preferences row');
    }
    state.modules.length = 0;
    state.modules.push({
      ...row,
      preferences: {
        notificationPreferences: {
          channelsEnabled: false,
          substitution: false,
        },
      },
    });

    const updated = await store.updateUserPreferences('u1', {
      notificationPreferences: { blogPost: true },
    });

    expect(updated.notificationPreferences).toMatchObject({
      blogPost: true,
      channelsEnabled: true,
      emailEnabled: false,
      substitution: false,
    });
  });

  it('supports module-scoped get/ensure/update and rejects unknown modules or keys', async () => {
    await expect(
      store.getUserModulePreferences('u1', 'missing')
    ).rejects.toThrow(/not registered/);
    await expect(
      store.ensureUserModulePreferences('u1', 'missing')
    ).rejects.toThrow(/not registered/);
    await expect(
      store.updateUserModulePreferences('u1', 'missing', {})
    ).rejects.toThrow(/not registered/);

    const ensured = await store.ensureUserModulePreferences('u1', 'theme');
    expect(ensured).toEqual({
      colorScheme: 'default',
      siteThemeEnabled: true,
      theme: 'system',
    });
    expect(state.modules).toHaveLength(1);

    const updated = await store.updateUserModulePreferences('u1', 'theme', {
      colorScheme: 'nord',
    });
    expect(updated).toEqual({
      colorScheme: 'nord',
      siteThemeEnabled: true,
      theme: 'system',
    });
    expect(state.modules[0]?.preferences).toEqual(updated);

    await expect(
      store.updateUserModulePreferences('u1', 'theme', { timetableView: 'x' })
    ).rejects.toThrow(/not registered/);
    await expect(
      store.updateUserModulePreferences('u1', 'theme', { theme: 42 })
    ).rejects.toThrow(/string theme/);
  });

  it('updates only the core language row and leaves module payloads untouched', async () => {
    await store.updateUserModulePreferences('u1', 'theme', {
      colorScheme: 'nord',
    });
    await store.updateUserModulePreferences('u1', 'notifications', {
      notificationPreferences: { blogPost: true },
    });
    const before = structuredClone(state.modules);

    expect(await store.updateUserLanguage('u1', 'en')).toBe('en');
    expect(state.core[0]?.language).toBe('en');
    expect(state.modules).toEqual(before);
    expect(await store.getUserLanguage('u1')).toBe('en');
  });

  it('updates one module payload without changing sibling module rows', async () => {
    await store.updateUserModulePreferences('u1', 'theme', {
      colorScheme: 'nord',
    });
    await store.updateUserModulePreferences('u1', 'timetable', {
      timetableView: 'card',
    });
    await store.updateUserModulePreferences('u1', 'notifications', {
      notificationPreferences: { blogPost: true },
    });
    const before = new Map(
      state.modules.map((row) => [
        row.moduleId,
        structuredClone(row.preferences),
      ])
    );

    await store.updateUserModulePreferences('u1', 'theme', { theme: 'dark' });

    for (const row of state.modules) {
      if (row.moduleId === 'theme') {
        expect(row.preferences).toMatchObject({
          colorScheme: 'nord',
          theme: 'dark',
        });
      } else {
        expect(row.preferences).toEqual(before.get(row.moduleId) ?? {});
      }
    }
  });

  it('reads raw and completed module payloads for one user and many users', async () => {
    state.core.push(
      {
        createdAt: now(),
        id: crypto.randomUUID(),
        language: 'en',
        updatedAt: now(),
        userId: 'u1',
      },
      {
        createdAt: now(),
        id: crypto.randomUUID(),
        language: 'hu',
        updatedAt: now(),
        userId: 'u2',
      }
    );
    state.modules.push({
      createdAt: now(),
      id: crypto.randomUUID(),
      moduleId: 'notifications',
      preferences: { notificationPreferences: { blogPost: true } },
      updatedAt: now(),
      userId: 'u1',
    });

    expect(
      await store.getStoredUserModulePreferences('u1', 'notifications')
    ).toEqual({ notificationPreferences: { blogPost: true } });
    expect(
      await store.getStoredUserModulePreferences('u2', 'notifications')
    ).toBeUndefined();
    expect(
      await store.getStoredUserModulePreferencesForUsers(
        ['u1', 'u2'],
        'notifications'
      )
    ).toEqual(
      new Map([['u1', { notificationPreferences: { blogPost: true } }]])
    );
    expect(await store.getUserLanguages(['u1', 'u2'])).toEqual(
      new Map([
        ['u1', 'en'],
        ['u2', 'hu'],
      ])
    );
    expect(await store.getUserLanguage('u2')).toBe('hu');
  });

  it('returns undefined for missing core rows and preserves core defaults on insert', async () => {
    expect(await store.getUserPreferences('missing')).toBeUndefined();

    const created = await store.updateUserPreferences('u1', {
      timetableView: 'teacher',
    });
    expect(created.language).toBe('hu');
    expect(created.userId).toBe('u1');
    expect(created.id).toBeTruthy();

    // Guard against accidental imports of unused helpers.
    expect(typeof preferences.completeUserPreferences).toBe('function');
  });

  it('serializes concurrent module updates with an advisory transaction lock', async () => {
    const [, second] = await Promise.all([
      store.updateUserModulePreferences('u1', 'theme', {
        colorScheme: 'nord',
      }),
      store.updateUserModulePreferences('u1', 'theme', { theme: 'dark' }),
    ]);

    expect(second).toEqual({
      colorScheme: 'nord',
      siteThemeEnabled: true,
      theme: 'dark',
    });
    expect(state.modules).toHaveLength(1);
    expect(state.modules[0]?.preferences).toEqual(second);
    expect(transactionCount).toBe(2);
    expect(locks).toHaveLength(2);

    const dialect = new PgDialect();
    const rendered = dialect.sqlToQuery(locks[0] as SQL);
    expect(rendered.sql).toContain('pg_advisory_xact_lock');
    expect(rendered.params).toContain('u1');
  });

  it('serializes concurrent flat updates without losing a sibling key', async () => {
    const [, second] = await Promise.all([
      store.updateUserPreferences('u1', { colorScheme: 'nord' }),
      store.updateUserPreferences('u1', { theme: 'dark' }),
    ]);

    expect(second).toMatchObject({ colorScheme: 'nord', theme: 'dark' });
    expect(
      state.modules.find((row) => row.moduleId === 'theme')?.preferences
    ).toEqual({
      colorScheme: 'nord',
      siteThemeEnabled: true,
      theme: 'dark',
    });
    expect(transactionCount).toBe(2);
    expect(locks).toHaveLength(2);
  });

  it('releases the lock when a module patch fails validation', async () => {
    await expect(
      store.updateUserModulePreferences('u1', 'theme', { theme: 42 })
    ).rejects.toThrow(/string theme/);

    const updated = await store.updateUserModulePreferences('u1', 'theme', {
      theme: 'dark',
    });
    expect(updated.theme).toBe('dark');
    expect(locks).toHaveLength(2);
  });
});

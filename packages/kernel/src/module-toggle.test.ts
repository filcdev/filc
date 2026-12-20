import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from 'bun:test';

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

type FakeRow = { enabled: boolean; updatedBy: string | null };

const rows = new Map<string, FakeRow>();
let lockTail: Promise<void> = Promise.resolve();

const fakeDb = {
  transaction: async <T>(
    callback: (tx: {
      execute: () => Promise<void>;
      insert: (table: unknown) => {
        values: (values: FakeRow & { moduleId: string }) => {
          onConflictDoUpdate: (options: {
            set: { enabled: boolean; updatedBy: string | null };
          }) => Promise<void>;
        };
      };
      select: () => { from: (table: unknown) => Promise<unknown[]> };
    }) => Promise<T>
  ): Promise<T> => {
    let release: () => void = () => undefined;
    let acquired = false;
    const tx = {
      execute: async () => {
        const previous = lockTail;
        let releaseGate: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => {
          releaseGate = resolve;
        });
        lockTail = previous.then(() => gate);
        await previous;
        release = releaseGate;
        acquired = true;
      },
      insert: () => ({
        values: (values: FakeRow & { moduleId: string }) => ({
          onConflictDoUpdate: async ({
            set,
          }: {
            set: { enabled: boolean; updatedBy: string | null };
          }) => {
            await Promise.resolve();
            rows.set(values.moduleId, {
              enabled: set.enabled,
              updatedBy: set.updatedBy,
            });
          },
        }),
      }),
      select: () => ({
        from: async () => {
          await Promise.resolve();
          return [...rows.entries()].map(([moduleId, row]) => ({
            enabled: row.enabled,
            moduleId,
          }));
        },
      }),
    };
    try {
      return await callback(tx);
    } finally {
      if (acquired) {
        release();
      }
    }
  },
};

await mock.module('./db', () => ({ db: fakeDb }));

const { toggleModule } = await import('./module-toggle');
const { configureModules, isModuleEnabled, resetModuleRuntime } =
  await import('./module');

const manifests = [
  { dependsOn: [], id: 'core', required: true, routeKeys: ['core'] },
  { dependsOn: [], id: 'db', required: false, routeKeys: ['db'] },
  { dependsOn: ['db'], id: 'app', required: false, routeKeys: ['app'] },
] as const;

const setRow = (moduleId: string, enabled: boolean) => {
  rows.set(moduleId, { enabled, updatedBy: null });
};

beforeEach(() => {
  rows.clear();
  lockTail = Promise.resolve();
  resetModuleRuntime();
  configureModules(manifests);
});

afterEach(() => {
  resetModuleRuntime();
});

afterAll(() => {
  mock.restore();
});

describe('toggleModule concurrency', () => {
  it('serializes racing dependent toggles so a broken dependency invariant cannot commit', async () => {
    setRow('db', true);
    setRow('app', false);
    configureModules(manifests, {
      storedEnabled: new Map([
        ['app', false],
        ['db', true],
      ]),
    });

    // Replica A enables app (db is enabled); replica B disables db (app looks
    // disabled). Without serialization both plans validate against the same
    // snapshot and commit db=false + app=true.
    const results = await Promise.allSettled([
      toggleModule({ enabled: true, id: 'app', updatedBy: 'replica-a' }),
      toggleModule({ enabled: false, id: 'db', updatedBy: 'replica-b' }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toMatchObject({
      code: 'CONFLICT',
    });

    const dbEnabled = rows.get('db')?.enabled ?? true;
    const appEnabled = rows.get('app')?.enabled ?? false;
    expect(appEnabled && !dbEnabled).toBe(false);
    expect(isModuleEnabled('db')).toBe(dbEnabled);
    expect(isModuleEnabled('app')).toBe(appEnabled);
  });

  it('keeps dependency validation inside the transaction and persists nothing on refusal', async () => {
    setRow('db', false);
    setRow('app', false);
    configureModules(manifests, {
      storedEnabled: new Map([
        ['app', false],
        ['db', false],
      ]),
    });

    await expect(
      toggleModule({ enabled: true, id: 'app', updatedBy: 'admin' })
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    expect(rows.get('db')?.enabled).toBe(false);
    expect(rows.get('app')?.enabled).toBe(false);
    expect(isModuleEnabled('app')).toBe(false);
  });

  it('mirrors the committed snapshot into the local cache', async () => {
    setRow('db', true);
    setRow('app', false);
    configureModules(manifests, {
      storedEnabled: new Map([
        ['app', false],
        ['db', false],
      ]),
    });

    await toggleModule({ enabled: true, id: 'app', updatedBy: 'admin' });

    expect(rows.get('app')?.enabled).toBe(true);
    expect(isModuleEnabled('db')).toBe(true);
    expect(isModuleEnabled('app')).toBe(true);
  });
});

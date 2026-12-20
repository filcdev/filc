import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setSystemTime,
} from 'bun:test';

import {
  applyModuleStateChanges,
  configureModules,
  getModuleIdForRouteKey,
  getModuleState,
  isModuleEnabled,
  isModuleEnabledFresh,
  listModuleStates,
  listModuleStatesFresh,
  MODULE_STATE_REFRESH_TTL_MS,
  type ModuleManifest,
  planModuleToggle,
  refreshModuleState,
  resetModuleRuntime,
  validateModuleManifests,
} from './module';

const manifests = [
  { dependsOn: [], id: 'core', required: true, routeKeys: ['core'] },
  { dependsOn: [], id: 'db', required: false, routeKeys: ['db'] },
  { dependsOn: ['db'], id: 'app', required: false, routeKeys: ['app'] },
  { dependsOn: ['app'], id: 'ui', required: false, routeKeys: ['ui'] },
  { dependsOn: [], id: 'wifi', required: false, routeKeys: ['wifi'] },
] as const satisfies readonly ModuleManifest[];

const errorCode = (fn: () => unknown): { code: string; message: string } => {
  try {
    fn();
  } catch (error) {
    const err = error as { code?: string; message?: string };
    return { code: err.code ?? '', message: err.message ?? '' };
  }
  throw new Error('Expected function to throw');
};

const toggle = (id: string, enabled: boolean) => {
  const plan = planModuleToggle(id, enabled);
  applyModuleStateChanges(plan.changes);
  return plan;
};

beforeEach(() => {
  resetModuleRuntime();
  configureModules(manifests);
});

afterEach(() => {
  resetModuleRuntime();
});

describe('validateModuleManifests', () => {
  it('accepts a valid registry and expected route keys', () => {
    expect(
      validateModuleManifests(manifests, ['core', 'db', 'app', 'ui', 'wifi'])
    ).toEqual([]);
  });

  it('validates that every manifest has the canonical field set', () => {
    const withExtra = [
      {
        dependsOn: [],
        extra: true,
        id: 'extra',
        required: false,
        routeKeys: ['extra'],
      },
    ] as unknown as readonly ModuleManifest[];
    const issues = validateModuleManifests(withExtra);
    expect(
      issues.some(
        (issue) =>
          issue.includes('manifest fields must be exactly') &&
          issue.includes('extra')
      )
    ).toBe(true);
  });

  it('reports duplicate ids, route ownership, unknown dependencies and cycles', () => {
    const invalid = [
      { dependsOn: [], id: 'dup', required: false, routeKeys: ['one'] },
      { dependsOn: [], id: 'dup', required: false, routeKeys: ['two'] },
      { dependsOn: ['b'], id: 'a', required: false, routeKeys: ['three'] },
      { dependsOn: ['a'], id: 'b', required: false, routeKeys: ['four'] },
      {
        dependsOn: ['missing'],
        id: 'c',
        required: false,
        routeKeys: ['three'],
      },
    ] as const satisfies readonly ModuleManifest[];

    const issues = validateModuleManifests(invalid, ['one', 'missing-key']);
    expect(
      issues.some((issue) => issue.includes('Duplicate module id "dup"'))
    ).toBe(true);
    expect(
      issues.some((issue) => issue.includes('Route key "three" is owned by 2'))
    ).toBe(true);
    expect(
      issues.some((issue) =>
        issue.includes('Route key "missing-key" is not owned')
      )
    ).toBe(true);
    expect(
      issues.some((issue) => issue.includes('unknown module "missing"'))
    ).toBe(true);
    expect(issues.some((issue) => issue.includes('dependency cycle'))).toBe(
      true
    );
  });
});

describe('module runtime state', () => {
  it('defaults absent persisted rows to enabled and maps route keys', () => {
    for (const manifest of manifests) {
      expect(isModuleEnabled(manifest.id)).toBe(true);
    }
    expect(getModuleIdForRouteKey('app')).toBe('app');
    expect(getModuleIdForRouteKey('unknown')).toBeNull();
  });

  it('keeps persisted state per module without a dependency cascade', () => {
    configureModules(manifests, {
      storedEnabled: new Map([
        ['db', false],
        ['app', true],
        ['ui', true],
      ]),
    });
    expect(isModuleEnabled('db')).toBe(false);
    expect(isModuleEnabled('app')).toBe(true);
    expect(isModuleEnabled('ui')).toBe(true);
    expect(isModuleEnabled('core')).toBe(true);
  });

  it('refuses disabling a module while enabled dependents exist', () => {
    const error = errorCode(() => toggle('db', false));
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toContain('app');
    expect(error.message).toContain('ui');
  });

  it('blocks enabling while dependencies are disabled and enables without cascading', () => {
    toggle('ui', false);
    toggle('app', false);
    toggle('db', false);
    expect(isModuleEnabled('db')).toBe(false);
    expect(isModuleEnabled('app')).toBe(false);
    expect(isModuleEnabled('ui')).toBe(false);

    const blockedUi = errorCode(() => toggle('ui', true));
    expect(blockedUi.code).toBe('CONFLICT');
    expect(blockedUi.message).toContain('app');
    expect(blockedUi.message).toContain('db');
    expect(isModuleEnabled('ui')).toBe(false);

    const blockedApp = errorCode(() => toggle('app', true));
    expect(blockedApp.code).toBe('CONFLICT');
    expect(blockedApp.message).toContain('db');
    expect(blockedApp.message).not.toContain('ui');

    expect(toggle('db', true).changes).toEqual([
      { enabled: true, moduleId: 'db' },
    ]);
    expect(isModuleEnabled('app')).toBe(false);
    expect(isModuleEnabled('ui')).toBe(false);

    expect(toggle('app', true).changes).toEqual([
      { enabled: true, moduleId: 'app' },
    ]);
    expect(toggle('ui', true).changes).toEqual([
      { enabled: true, moduleId: 'ui' },
    ]);
    expect(isModuleEnabled('db')).toBe(true);
    expect(isModuleEnabled('app')).toBe(true);
    expect(isModuleEnabled('ui')).toBe(true);
  });

  it('keeps required modules enabled and locked', () => {
    const error = errorCode(() => toggle('core', false));
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toContain('required');
    expect(toggle('core', true).changes).toEqual([]);
    expect(getModuleState('core')).toMatchObject({
      enabled: true,
      required: true,
      togglable: false,
    });
  });

  it('forces unavailable modules off and non-togglable', () => {
    resetModuleRuntime();
    configureModules(manifests, { unavailable: ['wifi'] });
    expect(isModuleEnabled('wifi')).toBe(false);
    expect(getModuleState('wifi')).toMatchObject({
      available: false,
      enabled: false,
      togglable: false,
    });
    const error = errorCode(() => toggle('wifi', true));
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toContain('unavailable');
    expect(errorCode(() => toggle('wifi', false)).code).toBe('CONFLICT');
  });

  it('lists states with manifest metadata and direct dependents', () => {
    const states = listModuleStates();
    expect(states.map((state) => state.id)).toEqual([
      'app',
      'core',
      'db',
      'ui',
      'wifi',
    ]);
    expect(states.find((state) => state.id === 'db')).toMatchObject({
      dependsOn: [],
      dependents: ['app'],
      enabled: true,
      togglable: true,
    });
  });
});

describe('shared module state refresh', () => {
  it('caches loader reads for the ttl and applies forced refreshes', async () => {
    let calls = 0;
    let rows = new Map([
      ['app', true],
      ['db', true],
    ]);
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => {
        calls += 1;
        return Promise.resolve(new Map(rows));
      },
      refreshTtlMs: 60_000,
    });

    await refreshModuleState();
    expect(calls).toBe(1);
    expect(isModuleEnabled('app')).toBe(true);

    await refreshModuleState();
    expect(calls).toBe(1);

    rows = new Map([
      ['app', false],
      ['db', true],
    ]);
    await refreshModuleState();
    expect(isModuleEnabled('app')).toBe(true);

    await refreshModuleState({ force: true });
    expect(calls).toBe(2);
    expect(isModuleEnabled('app')).toBe(false);
  });

  it('deduplicates concurrent refreshes into one loader call', async () => {
    let calls = 0;
    const pending: {
      resolve?: (rows: ReadonlyMap<string, boolean>) => void;
    } = {};
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => {
        calls += 1;
        return new Promise((resolve) => {
          pending.resolve = resolve;
        });
      },
      refreshTtlMs: 0,
    });

    const first = refreshModuleState();
    const second = refreshModuleState();
    expect(calls).toBe(1);
    pending.resolve?.(new Map([['wifi', false]]));
    await Promise.all([first, second]);
    expect(isModuleEnabled('wifi')).toBe(false);

    // A local change marks the cache current, so a fresh refresh within the
    // same process does not need to hit the database.
    let afterCalls = 0;
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => {
        afterCalls += 1;
        return Promise.resolve(new Map());
      },
      refreshTtlMs: 60_000,
    });
    applyModuleStateChanges([{ enabled: false, moduleId: 'app' }]);
    await refreshModuleState();
    expect(afterCalls).toBe(0);
    expect(isModuleEnabled('app')).toBe(false);
  });

  it('picks up another replica change after the ttl expires', async () => {
    let rows = new Map([['app', true]]);
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => Promise.resolve(new Map(rows)),
      refreshTtlMs: 10,
    });

    await refreshModuleState();
    expect(isModuleEnabled('app')).toBe(true);

    rows = new Map([['app', false]]);
    await Bun.sleep(20);
    await refreshModuleState();
    expect(isModuleEnabled('app')).toBe(false);
    expect(await isModuleEnabledFresh('app')).toBe(false);
    expect(
      (await listModuleStatesFresh()).find((state) => state.id === 'app')
        ?.enabled
    ).toBe(false);
  });

  it('does not let an in-flight refresh overwrite a newer local toggle', async () => {
    let resolveLoader: (value: ReadonlyMap<string, boolean>) => void = () =>
      undefined;
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () =>
        new Promise((resolve) => {
          resolveLoader = resolve;
        }),
      refreshTtlMs: 60_000,
    });

    const refresh = refreshModuleState();
    applyModuleStateChanges([{ enabled: false, moduleId: 'app' }]);
    resolveLoader(new Map([['app', true]]));
    await refresh;

    expect(isModuleEnabled('app')).toBe(false);
  });

  it('bounds another replica change by the default 1s ttl', async () => {
    expect(MODULE_STATE_REFRESH_TTL_MS).toBe(1000);
    const start = new Date('2026-01-01T00:00:00Z');
    setSystemTime(start);
    try {
      let rows = new Map([['app', true]]);
      resetModuleRuntime();
      configureModules(manifests, {
        loadStoredState: () => Promise.resolve(new Map(rows)),
      });

      await refreshModuleState();
      rows = new Map([['app', false]]);

      setSystemTime(new Date(start.getTime() + 999));
      await refreshModuleState();
      expect(isModuleEnabled('app')).toBe(true);

      setSystemTime(new Date(start.getTime() + 1000));
      await refreshModuleState();
      expect(isModuleEnabled('app')).toBe(false);
    } finally {
      setSystemTime();
    }
  });

  it('keeps the last known state when the shared read fails', async () => {
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => Promise.reject(new Error('database unavailable')),
      refreshTtlMs: 0,
      storedEnabled: new Map([['app', false]]),
    });

    await refreshModuleState({ force: true });
    expect(isModuleEnabled('app')).toBe(false);
    expect(isModuleEnabled('core')).toBe(true);
  });

  it('checks toggle dependencies against freshly refreshed replica state', async () => {
    let rows = new Map([
      ['app', true],
      ['db', true],
      ['ui', true],
    ]);
    resetModuleRuntime();
    configureModules(manifests, {
      loadStoredState: () => Promise.resolve(new Map(rows)),
      refreshTtlMs: 60_000,
      storedEnabled: new Map(rows),
    });

    // Another replica disabled the whole chain.
    rows = new Map([
      ['app', false],
      ['db', false],
      ['ui', false],
    ]);
    await refreshModuleState({ force: true });
    expect(isModuleEnabled('ui')).toBe(false);

    const error = errorCode(() => planModuleToggle('ui', true));
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toContain('app');
    expect(error.message).toContain('db');
  });
});

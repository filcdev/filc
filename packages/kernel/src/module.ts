import { getLogger } from '@logtape/logtape';
import type { SQL, SQLWrapper } from 'drizzle-orm';

import type { registerAuthHook } from './auth-hooks';
import { conflict, notFound } from './http';
import type { PreferenceModuleDefinition } from './preferences';

const logger = getLogger(['chronos', 'modules']);

export const MODULE_MANIFEST_FIELDS = [
  'dependsOn',
  'id',
  'required',
  'routeKeys',
] as const;

/**
 * One module's static declaration: identity, whether the deployment requires
 * it, the module ids it needs enabled, and the top-level RPC router keys it
 * owns. Every module package exports its manifest through
 * `@filcdev/module-<id>/manifest`; there are no app-local modules and every
 * manifest carries exactly the same fields.
 */
export type ModuleManifest = {
  readonly id: string;
  readonly required: boolean;
  readonly dependsOn: readonly string[];
  readonly routeKeys: readonly string[];
};

/**
 * One piece of scheduled work a module contributes to the shared cron baker.
 * Matches the shape `baker.add` takes, narrowed to the three fields a scheduled
 * job needs.
 */
export type ModuleJob = {
  callback: () => Promise<void> | void;
  cron: string;
  name: string;
};

/**
 * Structural view of a notification handler. The notifications module owns
 * the concrete `NotificationHandler` type (payload, audience and content);
 * kernel only needs enough shape to collect runtime descriptors without
 * importing a module package.
 */
export type ModuleNotificationHandler = {
  buildContent: (
    payload: never,
    locale: string
  ) => { title: string; content: string };
  getAudience: (payload: never) => Promise<readonly unknown[]>;
  getDelay: () => number;
  preferenceKey?: string;
  type: string;
};

export type ModuleAuthHookRegistrar = typeof registerAuthHook;

/**
 * Structural view of the school-backed teacher link resolver owned by the
 * notifications module. School registers it through `ModuleHost`, so school
 * does not need a package dependency on notifications.
 */
export type ModuleTeacherLinkResolver = {
  isTeacherUser: (userId: string) => Promise<boolean>;
  linkedTeacherExists: (userId: string | SQLWrapper) => SQL<boolean>;
};

/**
 * App-provided extension points modules may call from their runtime
 * `serverExtensions`, keeping the module dependency graph acyclic. Modules
 * that already declare another module in `dependsOn` call that module's
 * `./public` surface directly instead.
 */
export type ModuleHost = {
  registerTeacherLinkResolver: (
    resolver: ModuleTeacherLinkResolver | null
  ) => void;
};

/**
 * Optional runtime descriptor a module exports from `./runtime` (`src/runtime.ts`).
 * Chronos collects every descriptor through the generated runtime registry and
 * invokes the callbacks at boot, so adding a backend module needs no edits to
 * the app's registry files. Tables and routers stay separate so `db` and
 * `env-config` never load runtime behaviour early.
 */
export type ModuleRuntime = {
  /**
   * Deployment-level availability (for example a module-owned env kill switch).
   * When present and returning false, the module is forced off and cannot be
   * toggled on, regardless of persisted `module_state`.
   */
  available?: () => boolean;
  /** Scheduled work, registered on the shared cronbake baker at boot. */
  jobs?: readonly ModuleJob[];
  /** Notification handlers, registered on the notification engine at boot. */
  notifications?: readonly ModuleNotificationHandler[];
  /** Module-scoped preference payload definitions registered at boot. */
  preferences?: readonly PreferenceModuleDefinition[];
  /** Install auth lifecycle hooks (called before auth handles requests). */
  authHooks?: (register: ModuleAuthHookRegistrar) => void;
  /** Register server extension points through the app-provided host. */
  serverExtensions?: (host: ModuleHost) => void;
};

export type ModuleStateView = {
  id: string;
  enabled: boolean;
  required: boolean;
  dependsOn: string[];
  dependents: string[];
  available: boolean;
  togglable: boolean;
};

export type ModuleStateChange = {
  moduleId: string;
  enabled: boolean;
};

export type ModuleTogglePlan = {
  moduleId: string;
  enabled: boolean;
  changes: ModuleStateChange[];
};

/**
 * Validate a module registry without touching the database or environment.
 * Returns human-readable issues; an empty array means the registry is sound.
 */
export const validateModuleManifests = (
  manifests: readonly ModuleManifest[],
  expectedRouteKeys?: readonly string[]
): string[] => {
  const issues: string[] = [];

  const idCounts = new Map<string, number>();
  for (const manifest of manifests) {
    if (!manifest.id.trim()) {
      issues.push('Module id must not be empty');
    }
    idCounts.set(manifest.id, (idCounts.get(manifest.id) ?? 0) + 1);

    const actualFields = Object.keys(manifest).sort();
    const expectedFields = [...MODULE_MANIFEST_FIELDS].sort();
    if (actualFields.join(',') !== expectedFields.join(',')) {
      issues.push(
        `Module "${manifest.id}" manifest fields must be exactly ${expectedFields.join(', ')} (found ${actualFields.join(', ') || 'none'})`
      );
    }
  }
  for (const [id, count] of idCounts) {
    if (count > 1) {
      issues.push(`Duplicate module id "${id}" (${count} modules)`);
    }
  }

  const routeOwners = new Map<string, string[]>();
  for (const manifest of manifests) {
    for (const key of manifest.routeKeys) {
      if (!key.trim()) {
        issues.push(`Module "${manifest.id}" has an empty route key`);
      }
      const owners = routeOwners.get(key) ?? [];
      owners.push(manifest.id);
      routeOwners.set(key, owners);
    }
  }
  for (const [key, owners] of routeOwners) {
    if (owners.length !== 1) {
      issues.push(
        `Route key "${key}" is owned by ${owners.length} modules: ${owners.join(', ')}`
      );
    }
  }

  if (expectedRouteKeys) {
    const expected = new Set(expectedRouteKeys);
    for (const key of expected) {
      if (!routeOwners.has(key)) {
        issues.push(`Route key "${key}" is not owned by any module`);
      }
    }
    for (const key of routeOwners.keys()) {
      if (!expected.has(key)) {
        issues.push(`Module route key "${key}" is not an app router key`);
      }
    }
  }

  const byId = new Map<string, ModuleManifest>();
  for (const manifest of manifests) {
    if (!byId.has(manifest.id)) {
      byId.set(manifest.id, manifest);
    }
  }

  for (const manifest of manifests) {
    const seen = new Set<string>();
    for (const dependency of manifest.dependsOn) {
      if (seen.has(dependency)) {
        issues.push(
          `Module "${manifest.id}" lists dependency "${dependency}" more than once`
        );
      }
      seen.add(dependency);
      if (dependency === manifest.id) {
        issues.push(`Module "${manifest.id}" depends on itself`);
      } else if (!byId.has(dependency)) {
        issues.push(
          `Module "${manifest.id}" depends on unknown module "${dependency}"`
        );
      }
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];
  const visit = (id: string) => {
    if (visited.has(id)) {
      return;
    }
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      const cycle = [...stack.slice(start), id].join(' -> ');
      issues.push(`Module dependency cycle: ${cycle}`);
      return;
    }
    const manifest = byId.get(id);
    if (!manifest) {
      return;
    }
    visiting.add(id);
    stack.push(id);
    for (const dependency of manifest.dependsOn) {
      if (byId.has(dependency)) {
        visit(dependency);
      }
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of byId.keys()) {
    visit(id);
  }

  return issues;
};

export const assertValidModuleManifests = (
  manifests: readonly ModuleManifest[],
  expectedRouteKeys?: readonly string[]
): void => {
  const issues = validateModuleManifests(manifests, expectedRouteKeys);
  if (issues.length > 0) {
    throw new Error(`Invalid module registry:\n- ${issues.join('\n- ')}`);
  }
};

/** Default maximum age of one replica's cached module state. */
export const MODULE_STATE_REFRESH_TTL_MS = 1000;

export type ModuleStateLoader = () => Promise<ReadonlyMap<string, boolean>>;

type ConfigureOptions = {
  expectedRouteKeys?: readonly string[];
  storedEnabled?: ReadonlyMap<string, boolean>;
  unavailable?: Iterable<string>;
  /** Shared-state read used to refresh this replica's cache after the TTL. */
  loadStoredState?: ModuleStateLoader;
  refreshTtlMs?: number;
};

type RuntimeState = {
  configured: boolean;
  manifests: readonly ModuleManifest[];
  byId: Map<string, ModuleManifest>;
  routeKeyToId: Map<string, string>;
  dependents: Map<string, string[]>;
  storedEnabled: Map<string, boolean>;
  unavailable: Set<string>;
  effective: Map<string, boolean>;
  loader: ModuleStateLoader | null;
  refreshTtlMs: number;
  lastLoadedAt: number;
  refreshPromise: Promise<void> | null;
  version: number;
};

const emptyState = (): RuntimeState => ({
  byId: new Map(),
  configured: false,
  dependents: new Map(),
  effective: new Map(),
  lastLoadedAt: 0,
  loader: null,
  manifests: [],
  refreshPromise: null,
  refreshTtlMs: MODULE_STATE_REFRESH_TTL_MS,
  routeKeyToId: new Map(),
  storedEnabled: new Map(),
  unavailable: new Set(),
  version: 0,
});

let state = emptyState();

const recomputeEffective = () => {
  const effective = new Map<string, boolean>();
  for (const manifest of state.manifests) {
    // Each module's own stored state is authoritative: there is deliberately
    // no dependency cascade. Enabling a module with a disabled dependency is
    // rejected by `planModuleToggle`, and disabling a module with an enabled
    // dependent is rejected there too.
    if (manifest.required) {
      effective.set(manifest.id, true);
    } else if (state.unavailable.has(manifest.id)) {
      effective.set(manifest.id, false);
    } else {
      effective.set(manifest.id, state.storedEnabled.get(manifest.id) ?? true);
    }
  }
  state.effective = effective;
};

/**
 * Install the manifests and loaded persisted state. Absent persisted rows mean
 * enabled. `unavailable` is the deployment-level kill switch list (for example
 * wifi when `CHRONOS_WIFI_ENABLED=false`): those modules are always disabled
 * and non-togglable.
 *
 * Consistency model: the database is the source of truth. Each replica keeps
 * this read-through cache and refreshes it at most once per `refreshTtlMs`
 * (default 1s) when a gated surface calls `refreshModuleState`; concurrent
 * refreshes share one in-flight read, and a local toggle applies immediately.
 * A toggle on another replica is therefore visible after at most the TTL,
 * without a DB round-trip on every request. Failed refreshes keep the last
 * known state and retry after the TTL.
 */
export const configureModules = (
  manifests: readonly ModuleManifest[],
  options: ConfigureOptions = {}
): void => {
  assertValidModuleManifests(manifests, options.expectedRouteKeys);

  const byId = new Map<string, ModuleManifest>();
  const routeKeyToId = new Map<string, string>();
  const dependents = new Map<string, string[]>();
  for (const manifest of manifests) {
    byId.set(manifest.id, manifest);
    for (const key of manifest.routeKeys) {
      routeKeyToId.set(key, manifest.id);
    }
  }
  for (const manifest of manifests) {
    for (const dependency of manifest.dependsOn) {
      const list = dependents.get(dependency) ?? [];
      list.push(manifest.id);
      dependents.set(dependency, list);
    }
  }

  state = {
    byId,
    configured: true,
    dependents,
    effective: new Map(),
    lastLoadedAt: options.storedEnabled ? Date.now() : 0,
    loader: options.loadStoredState ?? null,
    manifests,
    refreshPromise: null,
    refreshTtlMs: Math.max(
      0,
      options.refreshTtlMs ?? MODULE_STATE_REFRESH_TTL_MS
    ),
    routeKeyToId,
    storedEnabled: new Map(options.storedEnabled ?? []),
    unavailable: new Set(options.unavailable ?? []),
    version: 0,
  };
  recomputeEffective();
};

/** Restore the unconfigured permissive default; intended for tests. */
export const resetModuleRuntime = (): void => {
  state = emptyState();
};

/**
 * Refresh the cached persisted state from the configured shared loader unless
 * it is still within the TTL (or `force` is set). No-op when no loader is
 * configured, which keeps unit tests and single-process callers synchronous.
 */
export const refreshModuleState = async (
  options: { force?: boolean } = {}
): Promise<void> => {
  const current = state;
  const loader = current.loader;
  if (!current.configured || !loader) {
    return;
  }
  if (current.refreshPromise) {
    await current.refreshPromise;
    return;
  }
  if (
    !options.force &&
    current.lastLoadedAt > 0 &&
    Date.now() - current.lastLoadedAt < current.refreshTtlMs
  ) {
    return;
  }

  const startVersion = current.version;
  let refreshPromise: Promise<void> | null = null;
  refreshPromise = (async () => {
    try {
      const storedEnabled = await loader();
      if (state !== current) {
        return;
      }
      // A local toggle may have committed while the loader was in flight;
      // never overwrite newer local state with an older read.
      if (current.version !== startVersion) {
        return;
      }
      current.storedEnabled = new Map(storedEnabled);
      recomputeEffective();
      current.lastLoadedAt = Date.now();
    } catch (error) {
      if (state !== current) {
        return;
      }
      // Keep serving the last known state, but wait a TTL before retrying so
      // a database outage does not trigger a query on every gated call.
      current.lastLoadedAt = Date.now();
      logger.warn('Failed to refresh module state; keeping cached state', {
        error,
        moduleCount: current.manifests.length,
      });
    } finally {
      if (current.refreshPromise === refreshPromise) {
        current.refreshPromise = null;
      }
    }
  })();
  current.refreshPromise = refreshPromise;
  await refreshPromise;
};

const isEnabledFrom = (
  storedEnabled: ReadonlyMap<string, boolean>,
  id: string
): boolean => {
  if (!state.configured) {
    return true;
  }
  const manifest = state.byId.get(id);
  if (!manifest) {
    return false;
  }
  if (manifest.required) {
    return true;
  }
  if (state.unavailable.has(id)) {
    return false;
  }
  return storedEnabled.get(id) ?? true;
};

const isEnabledInternal = (id: string): boolean => {
  if (!state.configured) {
    return true;
  }
  return state.effective.get(id) ?? false;
};

/**
 * Synchronous read of this replica's cache. Gated production surfaces call
 * `refreshModuleState` (or the `*Fresh` helpers) first so another replica's
 * toggle is picked up after the TTL.
 */
export const isModuleEnabled = (id: string): boolean => isEnabledInternal(id);

export const isModuleEnabledFresh = async (id: string): Promise<boolean> => {
  await refreshModuleState();
  return isEnabledInternal(id);
};

export const isModuleAvailable = (id: string): boolean =>
  !state.configured || !state.unavailable.has(id);

export const hasModule = (id: string): boolean => state.byId.has(id);

export const getModuleIdForRouteKey = (routeKey: string): string | null =>
  state.routeKeyToId.get(routeKey) ?? null;

const dependsTransitivelyOn = (
  id: string,
  target: string,
  visited = new Set<string>()
): boolean => {
  if (visited.has(id)) {
    return false;
  }
  visited.add(id);
  const manifest = state.byId.get(id);
  if (!manifest) {
    return false;
  }
  for (const dependency of manifest.dependsOn) {
    if (
      dependency === target ||
      dependsTransitivelyOn(dependency, target, visited)
    ) {
      return true;
    }
  }
  return false;
};

const directDependents = (id: string): string[] =>
  [...(state.dependents.get(id) ?? [])].sort();

const enabledDependents = (
  id: string,
  storedEnabled: ReadonlyMap<string, boolean> = state.storedEnabled
): string[] =>
  state.manifests
    .filter(
      (manifest) =>
        manifest.id !== id &&
        isEnabledFrom(storedEnabled, manifest.id) &&
        dependsTransitivelyOn(manifest.id, id)
    )
    .map((manifest) => manifest.id)
    .sort();

const toView = (manifest: ModuleManifest): ModuleStateView => {
  const available = isModuleAvailable(manifest.id);
  return {
    available,
    dependsOn: [...manifest.dependsOn],
    dependents: directDependents(manifest.id),
    enabled: isEnabledInternal(manifest.id),
    id: manifest.id,
    required: manifest.required,
    togglable: !manifest.required && available,
  };
};

export const getModuleState = (id: string): ModuleStateView => {
  const manifest = state.byId.get(id);
  if (!manifest) {
    throw notFound(`Module "${id}" not found`);
  }
  return toView(manifest);
};

export const getModuleStateFresh = async (
  id: string
): Promise<ModuleStateView> => {
  await refreshModuleState();
  return getModuleState(id);
};

export const listModuleStates = (): ModuleStateView[] =>
  [...state.manifests].sort((a, b) => a.id.localeCompare(b.id)).map(toView);

export const listModuleStatesFresh = async (): Promise<ModuleStateView[]> => {
  await refreshModuleState();
  return listModuleStates();
};

const dependencyClosure = (id: string): string[] => {
  const seen = new Set<string>();
  const visit = (current: string) => {
    const manifest = state.byId.get(current);
    if (!manifest) {
      return;
    }
    for (const dependency of manifest.dependsOn) {
      if (!seen.has(dependency)) {
        seen.add(dependency);
        visit(dependency);
      }
    }
  };
  visit(id);
  return [...seen];
};

/**
 * Validate a toggle and compute the persisted state changes it requires.
 * Enabling is refused while any dependency is disabled (the error lists every
 * missing dependency) and never auto-enables anything. Disabling is refused
 * while any enabled module depends on it. The caller persists `changes` first,
 * then calls `applyModuleStateChanges` so memory only changes after the commit.
 */
export const planModuleToggle = (
  id: string,
  enabled: boolean,
  storedEnabled: ReadonlyMap<string, boolean> = state.storedEnabled
): ModuleTogglePlan => {
  const manifest = state.byId.get(id);
  if (!manifest) {
    throw notFound(`Module "${id}" not found`);
  }

  if (manifest.required) {
    if (!enabled) {
      throw conflict(`Module "${id}" is required and cannot be disabled`);
    }
    return { changes: [], enabled: true, moduleId: id };
  }

  if (!isModuleAvailable(id)) {
    throw conflict(`Module "${id}" is unavailable in this deployment`);
  }

  if (enabled) {
    const missing = dependencyClosure(id).filter(
      (dependency) => !isEnabledFrom(storedEnabled, dependency)
    );
    if (missing.length > 0) {
      missing.sort();
      throw conflict(
        `Cannot enable module "${id}": dependencies are disabled: ${missing.join(', ')}`
      );
    }

    const changes: ModuleStateChange[] = [];
    if (!(storedEnabled.get(id) ?? true)) {
      changes.push({ enabled: true, moduleId: id });
    }
    return { changes, enabled: true, moduleId: id };
  }

  const blockers = enabledDependents(id, storedEnabled);
  if (blockers.length > 0) {
    throw conflict(
      `Cannot disable module "${id}": enabled dependent modules must be disabled first: ${blockers.join(', ')}`
    );
  }

  const changes: ModuleStateChange[] = [];
  if (storedEnabled.get(id) ?? true) {
    changes.push({ enabled: false, moduleId: id });
  }
  return { changes, enabled: false, moduleId: id };
};

export const applyModuleStateChanges = (
  changes: readonly ModuleStateChange[]
): void => {
  for (const change of changes) {
    state.storedEnabled.set(change.moduleId, change.enabled);
  }
  state.version += 1;
  recomputeEffective();
  // This replica just wrote the values, so its cache is current.
  state.lastLoadedAt = Date.now();
};

/** Replace the cached persisted state with a fresh full snapshot. */
export const applyModuleStateSnapshot = (
  storedEnabled: ReadonlyMap<string, boolean>
): void => {
  state.storedEnabled = new Map(storedEnabled);
  state.version += 1;
  recomputeEffective();
  state.lastLoadedAt = Date.now();
};

export const getEnabledModuleIds = (): string[] =>
  state.manifests
    .filter((manifest) => isEnabledInternal(manifest.id))
    .map((manifest) => manifest.id)
    .sort();

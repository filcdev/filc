import type {
  userModulePreferences,
  userPreferences,
} from './database/schema/preferences';

export {
  preferencesSchema,
  userModulePreferences,
  userPreferences,
} from './database/schema/preferences';

export type UserPreferencesRow = typeof userPreferences.$inferSelect;
export type UserModulePreferencesRow =
  typeof userModulePreferences.$inferSelect;
export type UserPreferencesWithModules = UserPreferencesRow &
  Record<string, unknown>;

/** Core preference keys kernel owns directly, outside module payloads. */
export const CORE_PREFERENCE_DEFAULTS = { language: 'hu' } as const;

/**
 * One module's declaration for its preference payload. The row in
 * `user_module_preferences` stores an opaque JSON object; the module declares
 * the keys it owns through `defaults` (also the fallback values), plus how to
 * parse stored payloads, validate incoming patches and merge them.
 */
export type PreferenceModuleDefinition = {
  moduleId: string;
  /** Default payload; its keys are the flat keys this module owns. */
  defaults: Record<string, unknown>;
  /** Normalize/validate a stored payload on read. */
  parse?: (stored: Record<string, unknown>) => Record<string, unknown>;
  /** Validate an incoming patch before merging. */
  validate?: (incoming: Record<string, unknown>) => Record<string, unknown>;
  /** Merge a validated patch into the completed stored payload. */
  merge?: (
    stored: Record<string, unknown>,
    incoming: Record<string, unknown>
  ) => Record<string, unknown>;
  /** Set to `false` to reject updates through the kernel API. */
  updatable?: boolean;
};

const modules = new Map<string, PreferenceModuleDefinition>();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const moduleKeys = (definition: PreferenceModuleDefinition): string[] =>
  Object.keys(definition.defaults);

const pickKeys = (
  record: Record<string, unknown>,
  keys: readonly string[]
): Record<string, unknown> => {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in record) {
      picked[key] = record[key];
    }
  }
  return picked;
};

/**
 * Register a module's preference payload definition. Re-registering the same
 * module id replaces its definition so hot reload and repeated setup stay
 * idempotent. Returns an unregister callback for the definition it installed.
 */
export function registerPreferenceModule(
  definition: PreferenceModuleDefinition
): () => void {
  if (!definition.moduleId) {
    throw new Error('A preference module needs a moduleId');
  }
  if (!isRecord(definition.defaults)) {
    throw new Error(
      `Preference module "${definition.moduleId}" needs a defaults object`
    );
  }
  const ownKeys = new Set(moduleKeys(definition));
  for (const existing of modules.values()) {
    if (existing.moduleId === definition.moduleId) {
      continue;
    }
    for (const key of moduleKeys(existing)) {
      if (ownKeys.has(key)) {
        throw new Error(
          `Preference field "${key}" is already owned by module "${existing.moduleId}"`
        );
      }
    }
  }
  modules.set(definition.moduleId, definition);
  return () => {
    if (modules.get(definition.moduleId) === definition) {
      modules.delete(definition.moduleId);
    }
  };
}

export function registerPreferenceModules(
  definitions: readonly PreferenceModuleDefinition[]
): () => void {
  const unregister = definitions.map((definition) =>
    registerPreferenceModule(definition)
  );
  return () => {
    for (const remove of unregister) {
      remove();
    }
  };
}

/** Test/setup cleanup for the process-wide preference registry. */
export function resetPreferenceModules(): void {
  modules.clear();
}

export function getPreferenceModule(
  moduleId: string
): PreferenceModuleDefinition | undefined {
  return modules.get(moduleId);
}

export function listPreferenceModules(): PreferenceModuleDefinition[] {
  return [...modules.values()];
}

function requirePreferenceModule(moduleId: string): PreferenceModuleDefinition {
  const definition = modules.get(moduleId);
  if (!definition) {
    throw new Error(`Preference module "${moduleId}" is not registered`);
  }
  return definition;
}

function findModuleForKey(key: string): PreferenceModuleDefinition | undefined {
  for (const definition of modules.values()) {
    if (Object.hasOwn(definition.defaults, key)) {
      return definition;
    }
  }
  return undefined;
}

function completeModulePayload(
  definition: PreferenceModuleDefinition,
  stored: unknown
): Record<string, unknown> {
  const base = {
    ...definition.defaults,
    ...(isRecord(stored) ? stored : {}),
  };
  const parsed = definition.parse ? definition.parse(base) : base;
  const result = isRecord(parsed)
    ? { ...definition.defaults, ...parsed }
    : base;
  return pickKeys(result, moduleKeys(definition));
}

/** Complete one module's stored payload with its defaults and read parser. */
export function completeModulePreferences(
  moduleId: string,
  stored?: unknown
): Record<string, unknown> {
  return completeModulePayload(requirePreferenceModule(moduleId), stored);
}

function applyModulePatch(
  definition: PreferenceModuleDefinition,
  stored: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const keys = moduleKeys(definition);
  for (const key of Object.keys(patch)) {
    if (patch[key] === undefined) {
      continue;
    }
    if (!keys.includes(key)) {
      throw new Error(`Preference field "${key}" is not registered`);
    }
  }
  if (definition.updatable === false) {
    throw new Error(`Preference module "${definition.moduleId}" is read-only`);
  }
  const filtered = pickKeys(patch, keys);
  for (const key of Object.keys(filtered)) {
    if (filtered[key] === undefined) {
      delete filtered[key];
    }
  }
  const validated = definition.validate
    ? definition.validate(filtered)
    : filtered;
  if (!isRecord(validated)) {
    throw new Error(
      `Preference module "${definition.moduleId}" validate must return an object`
    );
  }
  const merged = definition.merge
    ? definition.merge(stored, validated)
    : { ...stored, ...validated };
  return completeModulePayload(definition, merged);
}

/** Validate and merge one module-scoped payload patch over its stored value. */
export function applyModulePreferencePatch(
  moduleId: string,
  stored: Record<string, unknown> | undefined,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const definition = requirePreferenceModule(moduleId);
  const current = completeModulePayload(definition, stored);
  return applyModulePatch(definition, current, patch);
}

/**
 * Apply registered defaults and read parsers to a flat preference record:
 * core language plus every registered module payload spread into one object.
 * Unregistered keys are returned untouched.
 */
export function completeUserPreferences<T extends Record<string, unknown>>(
  row: T
): T & Record<string, unknown> {
  const completed: Record<string, unknown> = { ...row };
  completed.language =
    typeof completed.language === 'string'
      ? completed.language
      : CORE_PREFERENCE_DEFAULTS.language;
  for (const definition of modules.values()) {
    const keys = moduleKeys(definition);
    const payload = completeModulePayload(
      definition,
      pickKeys(completed, keys)
    );
    Object.assign(completed, payload);
  }
  return completed as T & Record<string, unknown>;
}

/**
 * Validate and transform an incoming flat preference patch into completed
 * values, routed to the core language field and each registered module's
 * payload. Unregistered or read-only fields are rejected.
 */
export function applyPreferencePatch(
  current: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const completedCurrent = completeUserPreferences(
    isRecord(current) ? current : {}
  );
  const values: Record<string, unknown> = {};
  const modulePatches = new Map<string, Record<string, unknown>>();

  for (const [key, incoming] of Object.entries(patch)) {
    if (incoming === undefined) {
      continue;
    }
    if (key in CORE_PREFERENCE_DEFAULTS) {
      if (typeof incoming !== 'string') {
        throw new Error('Expected a language string');
      }
      values.language = incoming;
      continue;
    }
    const definition = findModuleForKey(key);
    if (!definition) {
      throw new Error(`Preference field "${key}" is not registered`);
    }
    if (definition.updatable === false) {
      throw new Error(`Preference field "${key}" is read-only`);
    }
    const group = modulePatches.get(definition.moduleId) ?? {};
    group[key] = incoming;
    modulePatches.set(definition.moduleId, group);
  }

  for (const [moduleId, modulePatch] of modulePatches) {
    const definition = requirePreferenceModule(moduleId);
    const keys = moduleKeys(definition);
    const storedPayload = completeModulePayload(
      definition,
      pickKeys(completedCurrent, keys)
    );
    const merged = applyModulePatch(definition, storedPayload, modulePatch);
    Object.assign(values, merged);
  }

  return values;
}

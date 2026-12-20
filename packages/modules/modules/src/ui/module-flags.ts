import type { ModuleState } from '../schemas';

export type ModuleBlocker =
  | { kind: 'required' }
  | { kind: 'unavailable' }
  | { kind: 'missingDependencies'; modules: string[] }
  | { kind: 'enabledDependents'; modules: string[] };

export type ModuleToggleAction =
  | { allowed: true; nextEnabled: boolean }
  | { allowed: false; blocker: ModuleBlocker; nextEnabled: boolean };

const byId = (states: readonly ModuleState[]) =>
  new Map(states.map((state) => [state.id, state]));

/**
 * Whether a shell navigation entry owned by `moduleId` should be shown. Until
 * the module list has loaded (or when it is unavailable to the caller) entries
 * stay visible; once loaded, only enabled modules keep their navigation.
 */
export const isModuleNavVisible = (
  states: readonly ModuleState[] | undefined,
  moduleId?: string
): boolean =>
  !moduleId ||
  !states ||
  states.some((state) => state.id === moduleId && state.enabled);

const transitive = (
  id: string,
  states: ReadonlyMap<string, ModuleState>,
  edge: 'dependOn' | 'dependents'
): string[] => {
  const seen = new Set<string>();
  const visit = (current: string) => {
    const state = states.get(current);
    if (!state) {
      return;
    }
    const nextIds = edge === 'dependOn' ? state.dependsOn : state.dependents;
    for (const nextId of nextIds) {
      if (!seen.has(nextId)) {
        seen.add(nextId);
        visit(nextId);
      }
    }
  };
  visit(id);
  return [...seen].sort();
};

/**
 * Decide whether the UI should allow toggling a module, and if not, which
 * kernel rule blocks it. The server still enforces these rules; computing them
 * here lets the page disable the action and explain why.
 */
export const getModuleToggleAction = (
  module: ModuleState,
  allModules: readonly ModuleState[]
): ModuleToggleAction => {
  const nextEnabled = !module.enabled;

  if (module.required) {
    return { allowed: false, blocker: { kind: 'required' }, nextEnabled };
  }

  if (!module.available) {
    return { allowed: false, blocker: { kind: 'unavailable' }, nextEnabled };
  }

  const states = byId(allModules);

  if (nextEnabled) {
    const missing = transitive(module.id, states, 'dependOn').filter(
      (id) => !states.get(id)?.enabled
    );
    if (missing.length > 0) {
      return {
        allowed: false,
        blocker: { kind: 'missingDependencies', modules: missing },
        nextEnabled,
      };
    }
  } else {
    const enabled = transitive(module.id, states, 'dependents').filter(
      (id) => states.get(id)?.enabled
    );
    if (enabled.length > 0) {
      return {
        allowed: false,
        blocker: { kind: 'enabledDependents', modules: enabled },
        nextEnabled,
      };
    }
  }

  return { allowed: true, nextEnabled };
};

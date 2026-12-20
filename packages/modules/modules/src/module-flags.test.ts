import { describe, expect, test } from 'bun:test';

import type { ModuleState } from './schemas';
import { getModuleToggleAction, isModuleNavVisible } from './ui/module-flags';

const state = (
  overrides: Partial<ModuleState> & { id: string }
): ModuleState => ({
  available: true,
  dependsOn: [],
  dependents: [],
  enabled: true,
  required: false,
  togglable: true,
  ...overrides,
});

describe('getModuleToggleAction', () => {
  test('allows toggling an available optional module', () => {
    const mod = state({ id: 'news' });
    expect(getModuleToggleAction(mod, [mod])).toEqual({
      allowed: true,
      nextEnabled: false,
    });
  });

  test('blocks disabling required and unavailable modules', () => {
    const required = state({ id: 'roles', required: true, togglable: false });
    expect(getModuleToggleAction(required, [required])).toEqual({
      allowed: false,
      blocker: { kind: 'required' },
      nextEnabled: false,
    });

    const unavailable = state({
      available: false,
      enabled: false,
      id: 'wifi',
    });
    expect(getModuleToggleAction(unavailable, [unavailable])).toEqual({
      allowed: false,
      blocker: { kind: 'unavailable' },
      nextEnabled: true,
    });
  });

  test('blocks enabling while a transitive dependency is disabled', () => {
    const base = state({ enabled: false, id: 'base' });
    const middle = state({ dependsOn: ['base'], enabled: false, id: 'middle' });
    const top = state({
      dependsOn: ['middle'],
      enabled: false,
      id: 'top',
    });
    expect(getModuleToggleAction(top, [base, middle, top])).toEqual({
      allowed: false,
      blocker: { kind: 'missingDependencies', modules: ['base', 'middle'] },
      nextEnabled: true,
    });
  });

  test('blocks disabling while an enabled transitive dependent exists', () => {
    const base = state({ dependents: ['middle'], id: 'base' });
    const middle = state({
      dependsOn: ['base'],
      dependents: ['top'],
      enabled: false,
      id: 'middle',
    });
    const top = state({ dependsOn: ['middle'], id: 'top' });
    expect(getModuleToggleAction(base, [base, middle, top])).toEqual({
      allowed: false,
      blocker: { kind: 'enabledDependents', modules: ['top'] },
      nextEnabled: false,
    });
  });

  test('filters module-owned navigation by enabled state once loaded', () => {
    const states = [
      state({ id: 'news' }),
      state({ enabled: false, id: 'theme' }),
    ];
    expect(isModuleNavVisible(undefined, 'theme')).toBe(true);
    expect(isModuleNavVisible(states, undefined)).toBe(true);
    expect(isModuleNavVisible(states, 'news')).toBe(true);
    expect(isModuleNavVisible(states, 'theme')).toBe(false);
    expect(isModuleNavVisible(states, 'missing')).toBe(false);
  });

  test('allows disabling once dependents are disabled', () => {
    const base = state({ dependents: ['dependent'], id: 'base' });
    const dependent = state({
      dependents: [],
      dependsOn: ['base'],
      enabled: false,
      id: 'dependent',
    });
    expect(getModuleToggleAction(base, [base, dependent])).toEqual({
      allowed: true,
      nextEnabled: false,
    });
  });
});

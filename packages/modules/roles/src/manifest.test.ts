import { describe, expect, test } from 'bun:test';

import { rolesModule } from './manifest';

describe('roles module manifest', () => {
  test('declares the canonical fields', () => {
    expect(rolesModule.id).toBe('roles');
    expect(rolesModule.required).toBe(true);
    expect(rolesModule.routeKeys).toEqual(['roles']);
  });
});

import { describe, expect, test } from 'bun:test';

import { usersModule } from './manifest';

describe('users module manifest', () => {
  test('declares the canonical fields', () => {
    expect(usersModule.id).toBe('users');
    expect(usersModule.required).toBe(true);
    expect(usersModule.routeKeys).toEqual(['users']);
  });
});

import { describe, expect, test } from 'bun:test';

import { apiKeysModule } from './manifest';

describe('api-keys module manifest', () => {
  test('declares the canonical fields', () => {
    expect(apiKeysModule.id).toBe('api-keys');
    expect(apiKeysModule.required).toBe(false);
    expect(apiKeysModule.routeKeys).toEqual(['adminApiKeys']);
  });
});

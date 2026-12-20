import { expect, test } from 'bun:test';

import { kioskModule } from './manifest';

test('kiosk manifest owns the kiosk route key and has no dependencies', () => {
  expect(kioskModule.id).toBe('kiosk');
  expect(kioskModule.required).toBe(false);
  expect(kioskModule.dependsOn).toEqual([]);
  expect(kioskModule.routeKeys).toEqual(['kiosk']);
});

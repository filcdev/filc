import { expect, test } from 'bun:test';

import { isKioskKindAvailable } from './kiosk-kinds';

test('kinds without an owning module stay available', () => {
  expect(isKioskKindAvailable({}, undefined)).toBe(true);
  expect(isKioskKindAvailable({}, [{ enabled: false, id: 'navigator' }])).toBe(
    true
  );
});

test('kinds owned by a module follow its enabled state', () => {
  const definition = { moduleId: 'navigator' };

  expect(isKioskKindAvailable(definition, undefined)).toBe(true);
  expect(
    isKioskKindAvailable(definition, [{ enabled: true, id: 'navigator' }])
  ).toBe(true);
  expect(
    isKioskKindAvailable(definition, [{ enabled: false, id: 'navigator' }])
  ).toBe(false);
});

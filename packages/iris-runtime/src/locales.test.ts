import { expect, test } from 'bun:test';

import { mergeModuleLocales } from './locales';

test('merges module fragments into both languages and keeps sibling keys', () => {
  const merged = mergeModuleLocales(
    {
      en: { admin: { users: 'Users' }, shared: 'base' },
      hu: { admin: { users: 'Felhasználók' }, shared: 'alap' },
    },
    [
      {
        en: { admin: { bugReports: 'Bug reports' }, module: { title: 'M' } },
        hu: { admin: { bugReports: 'Hibajelentések' }, module: { title: 'M' } },
      },
    ]
  );

  expect(merged.en).toEqual({
    admin: { users: 'Users', bugReports: 'Bug reports' },
    module: { title: 'M' },
    shared: 'base',
  });
  expect(merged.hu).toEqual({
    admin: { users: 'Felhasználók', bugReports: 'Hibajelentések' },
    module: { title: 'M' },
    shared: 'alap',
  });
});

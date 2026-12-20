import { expect, test } from 'bun:test';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import navigatorLocales from '../locales';

const leafKeys = (tree: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object'
      ? leafKeys(value as Record<string, unknown>, path)
      : [path];
  });

test('navigator locales cover both languages including kiosk config labels', () => {
  const enKeys = leafKeys(navigatorLocales.en).sort();
  expect(leafKeys(navigatorLocales.hu).sort()).toEqual(enKeys);

  for (const key of [
    'admin.navigator',
    'navigator.overview.title',
    'navigator.kiosk.kind',
    'navigator.kiosk.fields.petrikNewsFeedUrl',
    'navigator.kiosk.fields.building',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { admin: { users: 'Users' }, navigator: { keep: 'Keep' } },
      hu: { admin: { users: 'Felhasználók' }, navigator: { keep: 'Megtart' } },
    },
    [navigatorLocales]
  );
  expect((merged.en as { admin: { navigator: string } }).admin.navigator).toBe(
    'Navigator'
  );
});

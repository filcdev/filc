import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import kioskLocales from '../locales';

const read = (lng: 'en' | 'hu') =>
  JSON.parse(
    readFileSync(new URL(`../locales/${lng}.json`, import.meta.url), 'utf8')
  ) as Record<string, unknown>;

const leafKeys = (tree: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object'
      ? leafKeys(value as Record<string, unknown>, path)
      : [path];
  });

test('kiosk locales have the same en/hu keys and merge into Iris trees', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'admin.kiosks',
    'kiosk.title',
    'kiosk.description',
    'kiosk.create',
    'kiosk.deleteConfirmDescription',
    'kiosk.configError',
    'kiosk.fields.machineId',
    'kiosk.kindTv',
    'kiosk.kindModuleDisabled',
    'kiosk.kindModuleDisabledError',
    'kiosk.fields.groupLabel',
    'kiosk.fields.lastSeen',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { admin: { users: 'Users' } },
      hu: { admin: { users: 'Felhasználók' } },
    },
    [kioskLocales]
  );
  expect(merged.en.admin).toEqual({ kiosks: 'Kiosks', users: 'Users' });
  const mergedHu = merged.hu as { kiosk: { title: string } };
  expect(mergedHu.kiosk.title).toBe('Kijelzők');
});

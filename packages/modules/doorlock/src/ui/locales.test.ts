import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import doorlockLocales from '../locales';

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

test('doorlock locales have en/hu parity and merge into Iris trees', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'doorlock.dashboard',
    'doorlock.selfCards.title',
    'doorlockCards.title',
    'doorlockDevices.title',
    'doorlockDashboard.title',
    'doorlockLogs.export',
    'admin.doorlock',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { admin: { users: 'Users' }, shared: 'base' },
      hu: { admin: { users: 'Felhasználók' }, shared: 'alap' },
    },
    [doorlockLocales]
  ) as unknown as {
    en: {
      admin: { doorlock: string; users: string };
      doorlock: { dashboard: string };
    };
  };
  expect(merged.en.admin.users).toBe('Users');
  expect(merged.en.admin.doorlock).toBe('Doorlock');
  expect(merged.en.doorlock.dashboard).toBe('Dashboard');
});

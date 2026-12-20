import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import wifiLocales from '../locales';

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

test('wifi locales have the same en/hu keys and merge into Iris trees', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'wifi.title',
    'wifi.createAccount',
    'wifi.passwordChangeSuccess',
    'wifiAdminDashboard.title',
    'wifiAdminUsers.title',
    'wifiAdminNas.title',
    'wifiAdminProfiles.title',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { admin: { wifi: 'WiFi' } },
      hu: { admin: { wifi: 'WiFi' } },
    },
    [wifiLocales]
  );
  expect(merged.en.admin).toEqual({ wifi: 'WiFi' });
  const mergedEn = merged.en as { wifi: { title: string } };
  expect(mergedEn.wifi.title).toBe('Wi‑Fi');
});

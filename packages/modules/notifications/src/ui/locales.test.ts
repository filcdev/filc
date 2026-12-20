import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import notificationsLocales from '../locales';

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

test('notifications locales have en/hu parity and merge into Iris trees', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'notifications.title',
    'notifications.types.substitution',
    'unsubscribe.title',
    'devNotifications.title',
    'devNotifications.moduleDisabled',
    'navbar.notifications',
    'preferences.notifications',
    'preferences.emailEnabled',
    'preferences.systemMessageAlwaysOn',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { preferences: { title: 'Preferences' }, common: { save: 'Save' } },
      hu: { preferences: { title: 'Beállítások' }, common: { save: 'Mentés' } },
    },
    [notificationsLocales]
  ) as unknown as {
    en: {
      notifications: { title: string };
      preferences: { title: string; notifications: string };
    };
  };
  expect(merged.en.notifications.title).toBe('Notifications');
  expect(merged.en.preferences.title).toBe('Preferences');
  expect(merged.en.preferences.notifications).toBe('Notifications');
});

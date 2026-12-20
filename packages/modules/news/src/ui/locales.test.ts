import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import newsLocales from '../locales';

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

test('news locales have the same en/hu keys and merge into Iris trees', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'news.title',
    'announcements.title',
    'announcements.create',
    'announcements.imageRemoveError',
    'systemMessages.title',
    'systemMessages.deleteConfirm',
    'systemMessagesBanner.dismiss',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { admin: { communications: 'Communications' } },
      hu: { admin: { communications: 'Kommunikáció' } },
    },
    [newsLocales]
  );
  expect(merged.en.admin).toEqual({ communications: 'Communications' });
  const mergedHu = merged.hu as { announcements: { title: string } };
  expect(mergedHu.announcements.title).toBe('Hírek');
});

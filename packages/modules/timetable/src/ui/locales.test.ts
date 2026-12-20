import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { mergeModuleLocales } from '@filcdev/iris-runtime/locales';

import timetableLocales from '../locales';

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

test('timetable locales have en/hu parity and merge into Iris trees', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'timetable.manage',
    'substitution.title',
    'movedLesson.title',
    'teachers.title',
    'export.subjects',
    'schedule',
    'substitutions',
    'admin.timetable',
    'PageTitles.timetable',
    'PageTitles.substitutions',
    'preferences.timetableView',
    'preferences.timetableNowHighlight',
    'preferences.groupDisplay',
    'preferences.myGroups',
  ]) {
    expect(enKeys).toContain(key);
  }

  const merged = mergeModuleLocales(
    {
      en: { PageTitles: { adminPanel: 'Admin Panel | Filc' } },
      hu: { PageTitles: { adminPanel: 'Admin felület | Filc' } },
    },
    [timetableLocales]
  ) as unknown as {
    en: { PageTitles: { adminPanel: string; timetable: string } };
  };
  expect(merged.en.PageTitles.adminPanel).toBe('Admin Panel | Filc');
  expect(merged.en.PageTitles.timetable).toBe('Timetable | Filc');
});

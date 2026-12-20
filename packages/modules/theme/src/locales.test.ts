import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (lng: 'en' | 'hu') =>
  JSON.parse(
    readFileSync(new URL(`./locales/${lng}.json`, import.meta.url), 'utf8')
  ) as Record<string, unknown>;

const leafKeys = (tree: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object'
      ? leafKeys(value as Record<string, unknown>, path)
      : [path];
  });

test('theme locales have the same en/hu keys and every UI key exists', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  const huKeys = leafKeys(hu).sort();
  expect(huKeys).toEqual(enKeys);

  for (const key of [
    'siteTheme.title',
    'siteTheme.heroTitle',
    'siteTheme.default.name',
    'siteTheme.default.description',
    'siteTheme.christmas.name',
    'siteTheme.active',
    'siteTheme.apply',
    'siteTheme.saved',
    'siteTheme.saveError',
    'siteTheme.schedule.add',
    'siteTheme.schedule.override',
    'siteTheme.schedule.deleteConfirmDescription',
    'siteTheme.schedule.overlapError',
    'siteTheme.notice.title',
    'preferences.theme',
    'preferences.colorSchemeDescription',
    'preferences.colorSchemeId.nord',
    'preferences.seasonalThemes',
  ]) {
    expect(enKeys).toContain(key);
  }
});

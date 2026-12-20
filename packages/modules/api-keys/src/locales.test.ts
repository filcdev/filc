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

test('api-keys locales own the self-service key namespace', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  expect(leafKeys(hu).sort()).toEqual(enKeys);

  for (const key of [
    'apiKeys.title',
    'apiKeys.copySuccess',
    'apiKeys.createError',
    'apiKeys.deleteConfirm',
    'adminApiKeys.title',
  ]) {
    expect(enKeys).toContain(key);
  }
});

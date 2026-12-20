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

test('bug-report locales have the same en/hu keys and every UI key exists', () => {
  const en = read('en');
  const hu = read('hu');
  const enKeys = leafKeys(en).sort();
  const huKeys = leafKeys(hu).sort();
  expect(huKeys).toEqual(enKeys);

  for (const key of [
    'admin.bugReports',
    'bugReport.button',
    'bugReport.dialogDescription',
    'bugReport.subjectTooShort',
    'bugReport.success',
    'bugReports.title',
    'bugReports.statusUpdateError',
    'bugReports.deleteSuccess',
    'bugReports.listDescription',
    'bugReports.inProgress',
    'bugReports.loadErrorMessage',
    'bugReports.anonymous',
  ]) {
    expect(enKeys).toContain(key);
  }
});

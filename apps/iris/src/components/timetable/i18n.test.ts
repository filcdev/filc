import { describe, expect, test } from 'bun:test';

import { CONSTRAINT_KINDS } from '@filcdev/timetable';

const load = async (lang: 'en' | 'hu') =>
  (await Bun.file(
    new URL(`../../../public/locales/${lang}/translation.json`, import.meta.url)
  ).json()) as Record<string, unknown>;

function keys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>)
    .flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key))
    .sort();
}

const inherent = [
  'block.broken',
  'clash.cohort',
  'clash.room',
  'clash.teacher',
  'overplaced',
  'pin.unsatisfied',
  'room.unsuitable',
  'timeOff.forbidden',
  'timeOff.maybe',
  'unplaced',
];

const diagnostics = [
  'diag.teacherOverbooked',
  'diag.classOverbooked',
  'diag.roomOverbooked',
  'diag.noTeacher',
  'diag.noRoomRule',
  'diag.divisionMismatch',
  'diag.stalePin',
];

describe('timetable i18n', () => {
  test('en and hu have identical key sets', async () => {
    expect(keys(await load('hu'))).toEqual(keys(await load('en')));
  });

  test('every violation code has a translation key', async () => {
    const lookup = (tree: unknown, path: string): unknown =>
      path
        .split('.')
        .reduce<unknown>(
          (current, key) =>
            current && typeof current === 'object'
              ? (current as Record<string, unknown>)[key]
              : undefined,
          tree
        );

    for (const lang of ['en', 'hu'] as const) {
      const translation = await load(lang);
      const violation = (
        translation.timetable as { violation: Record<string, unknown> }
      ).violation;
      for (const code of [...inherent, ...CONSTRAINT_KINDS, ...diagnostics]) {
        expect(lookup(violation, code)).toBeString();
      }
    }
  });
});

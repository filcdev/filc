import { expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

import { schoolSchema } from './server/schema';

const rowsByTable: Record<string, { id: string }[]> = {};

await mock.module('@filcdev/kernel/db', () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          const rows =
            rowsByTable[
              getTableName(table as Parameters<typeof getTableName>[0])
            ] ?? [];
          return Object.assign(Promise.resolve(rows), {
            limit: (count: number) => Promise.resolve(rows.slice(0, count)),
          });
        },
      }),
    }),
  },
}));
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: () => undefined,
    error: () => undefined,
    info: () => undefined,
    trace: () => undefined,
    warn: () => undefined,
    warning: () => undefined,
  }),
}));

const school = await import('./public');

test('school public surface exports the six owned tables', () => {
  expect(Object.keys(schoolSchema).sort()).toEqual([
    'building',
    'classroom',
    'classroomType',
    'cohort',
    'cohortGroup',
    'teacher',
  ]);
  expect(school.building).toBe(schoolSchema.building);
  expect(school.cohortGroup).toBe(schoolSchema.cohortGroup);
});

test('findMissing* helpers return missing ids in caller order', async () => {
  rowsByTable[getTableName(school.cohort)] = [{ id: 'c2' }];
  rowsByTable[getTableName(school.teacher)] = [{ id: 't1' }];
  rowsByTable[getTableName(school.classroom)] = [];
  rowsByTable[getTableName(school.building)] = [{ id: 'b1' }];
  rowsByTable[getTableName(school.classroomType)] = [{ id: 'ct1' }];

  expect(await school.findMissingCohortIds(['c1', 'c2', 'c3'])).toEqual([
    'c1',
    'c3',
  ]);
  expect(await school.findMissingCohortIds([])).toEqual([]);
  expect(await school.findMissingTeacherIds(['t2', 't1'])).toEqual(['t2']);
  expect(await school.findMissingClassroomIds(['room1'])).toEqual(['room1']);
  expect(await school.findMissingBuildingIds(['b1'])).toEqual([]);
  expect(await school.findMissingClassroomTypeIds(['ct2'])).toEqual(['ct2']);
});

test('isTeacherUser answers whether the account links to a teacher row', async () => {
  rowsByTable[getTableName(school.teacher)] = [{ id: 't1' }];
  expect(await school.isTeacherUser('user-1')).toBe(true);
  rowsByTable[getTableName(school.teacher)] = [];
  expect(await school.isTeacherUser('user-1')).toBe(false);
});

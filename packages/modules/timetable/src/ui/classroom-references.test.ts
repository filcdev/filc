import { afterAll, expect, mock, test } from 'bun:test';

let rowsByTable = new Map<unknown, unknown[]>();

await mock.module('@filcdev/kernel/db', () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: () => Promise.resolve(rowsByTable.get(table) ?? []),
        }),
      }),
    }),
  },
}));

const { lesson, movedLesson } = await import('../server/schema');
const { cohort } = await import('@filcdev/module-school/public');
const { findClassroomTimetableReference } =
  await import('../utils/classroom-references');

afterAll(() => {
  mock.restore();
});

test('reports references in moved-lesson, lesson, cohort priority order', async () => {
  rowsByTable = new Map<unknown, unknown[]>([
    [movedLesson, [{ id: 'm' }]],
    [lesson, [{ id: 'l' }]],
    [cohort, [{ id: 'c' }]],
  ]);
  expect(await findClassroomTimetableReference('room-1')).toBe('movedLesson');

  rowsByTable = new Map<unknown, unknown[]>([
    [lesson, [{ id: 'l' }]],
    [cohort, [{ id: 'c' }]],
  ]);
  expect(await findClassroomTimetableReference('room-1')).toBe('lesson');

  rowsByTable = new Map<unknown, unknown[]>([[cohort, [{ id: 'c' }]]]);
  expect(await findClassroomTimetableReference('room-1')).toBe('cohort');

  rowsByTable = new Map();
  expect(await findClassroomTimetableReference('room-1')).toBeNull();
});

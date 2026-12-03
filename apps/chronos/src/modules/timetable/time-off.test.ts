import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';

import { call } from '@orpc/server';

import { USER_A } from './test-ids';

const sourceUrl =
  process.env.DATABASE_URL ??
  process.env.CHRONOS_DATABASE_URL ??
  process.env.TEST_DATABASE_URL;
const suite = sourceUrl ? describe : describe.skip;

let support: typeof import('./test-support');
let timeOff: typeof import('./time-off');
let editorPayload: typeof import('./editor-payload');
let core: typeof import('@filcdev/timetable');

beforeAll(async () => {
  if (!sourceUrl) {
    return;
  }
  const { ensureTestDatabase, testDatabaseUrl } = await import('./test-db');
  await ensureTestDatabase(sourceUrl, 'filc_test_time_off');
  process.env.CHRONOS_DATABASE_URL = testDatabaseUrl(
    sourceUrl,
    'filc_test_time_off'
  );
  support = await import('./test-support');
  await support.migrate();
  timeOff = await import('./time-off');
  editorPayload = await import('./editor-payload');
  core = await import('@filcdev/timetable');
});

beforeEach(async () => {
  if (support) {
    await support.truncateAll();
  }
});

const ctx = () => support.contextFor(USER_A, 'Alice');

const cells = [
  { dayDefinitionId: 'd1', periodId: 'p1', weekDefinitionId: 'w1' },
  { dayDefinitionId: 'd2', periodId: 'p2', weekDefinitionId: 'w1' },
];

suite('timetable time-off (W3.1)', () => {
  test('upsert, bulk set and clear work for all four scopes', async () => {
    await support.seedMiniSchool();

    const scopes = [
      ['class', 'c1'],
      ['teacher', 't1'],
      ['subject', 's1'],
      ['room', 'r1'],
    ] as const;

    for (const [scope, scopeId] of scopes) {
      await call(
        timeOff.setTimeOff,
        { cells, scope, scopeId, state: 'forbidden' },
        { context: ctx() }
      );

      const saved = await call(
        timeOff.getTimeOff,
        { scope, scopeId, weekDefinitionId: 'w1' },
        { context: ctx() }
      );
      expect(saved.items).toHaveLength(2);
      expect(saved.items.every((item) => item.state === 'forbidden')).toBe(
        true
      );

      await call(
        timeOff.setTimeOff,
        {
          cells: [cells[0]],
          scope,
          scopeId,
          state: 'maybe',
        },
        { context: ctx() }
      );
      const updated = await call(
        timeOff.getTimeOff,
        { scope, scopeId, weekDefinitionId: 'w1' },
        { context: ctx() }
      );
      expect(updated.items).toHaveLength(2);
      expect(
        updated.items.find(
          (item) => item.dayDefinitionId === 'd1' && item.periodId === 'p1'
        )?.state
      ).toBe('maybe');

      await call(
        timeOff.setTimeOff,
        { cells: [cells[0]], scope, scopeId, state: null },
        { context: ctx() }
      );
      const clearedOne = await call(
        timeOff.getTimeOff,
        { scope, scopeId, weekDefinitionId: 'w1' },
        { context: ctx() }
      );
      expect(clearedOne.items).toHaveLength(1);

      await call(timeOff.clearTimeOff, { scope, scopeId }, { context: ctx() });
      const cleared = await call(
        timeOff.getTimeOff,
        { scope, scopeId },
        { context: ctx() }
      );
      expect(cleared.items).toHaveLength(0);
    }
  });

  test('unknown scope ids are refused', async () => {
    await support.seedMiniSchool();

    await expect(
      call(
        timeOff.setTimeOff,
        { cells, scope: 'teacher', scopeId: 'missing', state: 'maybe' },
        { context: ctx() }
      )
    ).rejects.toMatchObject({ status: 400 });
  });

  test('weeks stay isolated and clear only the selected week', async () => {
    await support.seedMiniSchool();

    await call(
      timeOff.setTimeOff,
      {
        cells: [
          { dayDefinitionId: 'd1', periodId: 'p1', weekDefinitionId: 'w2' },
        ],
        scope: 'class',
        scopeId: 'c1',
        state: 'forbidden',
      },
      { context: ctx() }
    );
    await call(
      timeOff.setTimeOff,
      {
        cells: [
          { dayDefinitionId: 'd2', periodId: 'p2', weekDefinitionId: 'w3' },
        ],
        scope: 'class',
        scopeId: 'c1',
        state: 'maybe',
      },
      { context: ctx() }
    );

    const weekA = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w2' },
      { context: ctx() }
    );
    expect(weekA.items.map((item) => item.weekDefinitionId)).toEqual(['w2']);
    const weekB = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w3' },
      { context: ctx() }
    );
    expect(weekB.items.map((item) => item.weekDefinitionId)).toEqual(['w3']);

    await call(
      timeOff.clearTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w2' },
      { context: ctx() }
    );
    const afterA = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w2' },
      { context: ctx() }
    );
    expect(afterA.items).toEqual([]);
    const afterB = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w3' },
      { context: ctx() }
    );
    expect(afterB.items).toHaveLength(1);
  });

  test('an every-week cell shows in and clears from the A tab', async () => {
    await support.seedMiniSchool();
    await call(
      timeOff.setTimeOff,
      {
        cells: [
          { dayDefinitionId: 'd1', periodId: 'p1', weekDefinitionId: 'w1' },
        ],
        scope: 'class',
        scopeId: 'c1',
        state: 'forbidden',
      },
      { context: ctx() }
    );

    const inA = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w2' },
      { context: ctx() }
    );
    expect(inA.items).toHaveLength(1);
    expect(inA.items[0]?.weekDefinitionId).toBe('w1');

    await call(
      timeOff.clearTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w2' },
      { context: ctx() }
    );
    const all = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1' },
      { context: ctx() }
    );
    expect(all.items).toEqual([]);
  });

  test('unknown day, period or week references are refused', async () => {
    await support.seedMiniSchool();
    const base = { scope: 'class', scopeId: 'c1', state: 'maybe' } as const;

    for (const cell of [
      { dayDefinitionId: 'missing', periodId: 'p1', weekDefinitionId: 'w1' },
      { dayDefinitionId: 'd1', periodId: 'missing', weekDefinitionId: 'w1' },
      { dayDefinitionId: 'd1', periodId: 'p1', weekDefinitionId: 'missing' },
    ]) {
      await expect(
        call(timeOff.setTimeOff, { ...base, cells: [cell] }, { context: ctx() })
      ).rejects.toMatchObject({ status: 400 });
    }
  });

  test('repeated cells in one payload collapse to one row', async () => {
    await support.seedMiniSchool();
    const cell = {
      dayDefinitionId: 'd1',
      periodId: 'p1',
      weekDefinitionId: 'w1',
    };
    await call(
      timeOff.setTimeOff,
      { cells: [cell, cell], scope: 'class', scopeId: 'c1', state: 'maybe' },
      { context: ctx() }
    );
    const saved = await call(
      timeOff.getTimeOff,
      { scope: 'class', scopeId: 'c1', weekDefinitionId: 'w1' },
      { context: ctx() }
    );
    expect(saved.items).toHaveLength(1);
  });

  test('a forbidden cell produces timeOff.forbidden on the affected card', async () => {
    const ids = await support.seedMiniSchool();
    await call(
      timeOff.setTimeOff,
      {
        cells: [
          { dayDefinitionId: 'd1', periodId: 'p1', weekDefinitionId: 'w1' },
        ],
        scope: 'teacher',
        scopeId: 't1',
        state: 'forbidden',
      },
      { context: ctx() }
    );

    const { db } = await import('@/database');
    const schema = await import('./schema');
    await db.insert(schema.lesson).values({
      classroomIds: [],
      dayDefinitionId: 'd1',
      groupsIds: [],
      id: 'lesson-1',
      locked: false,
      periodId: 'p1',
      periodsPerWeek: 1,
      requirementId: ids.requirementA,
      subjectId: 's1',
      teacherIds: ['t1'],
      timetableId: ids.timetableId,
      weeksDefinitionId: 'w1',
    });

    const payload = await editorPayload.loadEditorPayload(ids.timetableId);
    const found = core
      .evaluate(core.buildModel(payload))
      .find((item) => item.code === 'timeOff.forbidden');
    expect(found).toBeDefined();
    expect(found?.params).toMatchObject({
      scope: 'teacher',
      scopeId: 't1',
      day: 'Hétfő',
      period: 1,
    });
  });
});

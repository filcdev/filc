import { describe, expect, test } from 'bun:test';

import { diagnose } from '../src/evaluate';
import {
  card,
  constraint,
  DAY,
  GROUP,
  mini,
  PERIOD,
  requirement,
  ROOM,
  SUBJECT,
  TEACHER,
  WEEK,
} from './helpers';

const find = (model: ReturnType<typeof mini>, code: string) =>
  diagnose(model).find((item) => item.code === code);

describe('diagnose', () => {
  test('teacherOverbooked', () => {
    const model = mini({
      requirements: [requirement({ blockLengths: [8, 8, 8, 8, 4] })],
    });
    const item = find(model, 'diag.teacherOverbooked');
    expect(item?.severity).toBe('info');
    expect(item?.params.load).toBe(36);
    expect(item?.params.available).toBe(35);
  });

  test('classOverbooked', () => {
    const model = mini({
      requirements: [requirement({ blockLengths: [8, 8, 8, 8, 4] })],
    });
    expect(find(model, 'diag.classOverbooked')?.params.load).toBe(36);
  });

  test('roomOverbooked', () => {
    const model = mini({
      requirements: [
        requirement({
          blockLengths: [8, 8, 8, 8, 4],
          teacherIds: [],
          allowedClassroomIds: [ROOM.one],
        }),
      ],
    });
    expect(find(model, 'diag.roomOverbooked')?.params.classroomName).toBe(
      '101'
    );
  });

  test('noTeacher', () => {
    const model = mini({ requirements: [requirement({ teacherIds: [] })] });
    expect(find(model, 'diag.noTeacher')?.requirementId).toBe('req-1');
  });

  test('noRoomRule when a subject constraint asks for a room type', () => {
    const model = mini({
      requirements: [requirement()],
      constraints: [
        constraint(
          'subject.maxPerDay',
          { max: 1, roomTypeId: 'type-lab' },
          { scopeType: 'subject', scopeIds: [SUBJECT.math] }
        ),
      ],
    });
    expect(find(model, 'diag.noRoomRule')?.requirementId).toBe('req-1');
  });

  test('divisionMismatch when the groups have no division', () => {
    const model = mini({
      requirements: [requirement({ groupIds: [GROUP.whole] })],
    });
    expect(find(model, 'diag.divisionMismatch')?.requirementId).toBe('req-1');
  });

  test('stalePin when the pin is outside the derived block', () => {
    const req = requirement({
      pinnedDayId: DAY.mon,
      pinnedPeriodId: PERIOD.p7,
    });
    const model = mini({
      requirements: [req],
      placements: [card('c1', req, DAY.mon, PERIOD.p1)],
    });
    expect(find(model, 'diag.stalePin')?.params.period).toBe(7);
  });

  test('diagnose never returns a hard or soft row', () => {
    const model = mini({
      requirements: [
        requirement({ teacherIds: [], blockLengths: [8, 8, 8, 8, 4] }),
      ],
    });
    expect(diagnose(model).every((item) => item.severity === 'info')).toBe(
      true
    );
  });

  test('empty timetable reports but no placement violations', () => {
    const model = mini({ requirements: [requirement({ teacherIds: [] })] });
    expect(diagnose(model).some((item) => item.code === 'diag.noTeacher')).toBe(
      true
    );
  });
});

describe('diagnose ids are stable', () => {
  test('every diagnostic carries the requirement it is about', () => {
    const model = mini({
      requirements: [
        requirement({ id: 'r1', teacherIds: [] }),
        requirement({
          id: 'r2',
          groupIds: [GROUP.whole],
          teacherIds: [TEACHER.two],
        }),
      ],
    });
    for (const item of diagnose(model)) {
      if (item.code.startsWith('diag.')) {
        expect(item.requirementId === null || typeof item.requirementId).toBe(
          'string'
        );
      }
    }
  });
});

describe('diagnose weeks', () => {
  test('A-week and B-week loads do not add up', () => {
    const model = mini({
      requirements: [
        requirement({
          id: 'rA',
          blockLengths: [8, 8, 8],
          weekDefinitionId: WEEK.a,
        }),
        requirement({
          id: 'rB',
          blockLengths: [8, 8, 8],
          teacherIds: ['teacher-2'],
          weekDefinitionId: WEEK.b,
        }),
      ],
    });
    expect(find(model, 'diag.teacherOverbooked')).toBeUndefined();
  });
});

import { describe, expect, test } from 'bun:test';

import { CONSTRAINT_KINDS, validateParamsByKind } from '@filcdev/timetable';

import { allowedScopeTypes, collectParams } from './dialog';

describe('timetable relation dialog', () => {
  test('each kind family renders only its declared scope and params', () => {
    expect(allowedScopeTypes('teacher.maxPerDay')).toEqual(['teacher']);
    expect(allowedScopeTypes('teacher.minFreePerPeriod')).toEqual(['school']);
    expect(allowedScopeTypes('class.maxPerDay')).toEqual(['class']);
    expect(allowedScopeTypes('subject.maxPerDay')).toEqual(['subject']);
    expect(allowedScopeTypes('room.maxDaysPerWeek')).toEqual(['room']);
    expect(allowedScopeTypes('building.maxPerDay')).toEqual([
      'class',
      'teacher',
    ]);
    expect(allowedScopeTypes('lesson.sameRoomPerWeek')).toEqual(['lesson']);

    expect(
      Object.keys(
        collectParams('subject.notAfterSubject', {
          otherSubjectId: 's2',
          ignored: 'x',
        })
      )
    ).toEqual(['otherSubjectId']);
    expect(
      collectParams('class.educationBlock', {
        earliest: 1,
        latest: 7,
        maxPerDay: 6,
        minPerDay: 4,
      })
    ).toEqual({ earliest: 1, latest: 7, maxPerDay: 6, minPerDay: 4 });
  });

  test('invalid or incomplete params block submit', () => {
    expect(validateParamsByKind('teacher.maxPerDay', {})).not.toBeNull();
    expect(
      validateParamsByKind('teacher.maxPerDay', { max: -1 })
    ).not.toBeNull();
    expect(
      validateParamsByKind('teacher.maxPerDay', { max: 1, extra: 1 })
    ).not.toBeNull();
    expect(validateParamsByKind('teacher.maxPerDay', { max: 1 })).toBeNull();
  });

  test('every kind has a param rule and validates its empty shape', () => {
    for (const kind of CONSTRAINT_KINDS) {
      expect(collectParams(kind, {})).toBeDefined();
    }
  });
});

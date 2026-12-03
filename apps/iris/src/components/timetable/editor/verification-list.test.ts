import { describe, expect, test } from 'bun:test';

import type { Violation } from '@filcdev/timetable';

import {
  groupViolations,
  settingsHref,
  violationMessage,
} from './verification-list';

function violation(overrides: Partial<Violation>): Violation {
  return {
    code: 'clash.teacher',
    constraintId: null,
    params: {},
    placementIds: [],
    requirementId: null,
    severity: 'hard',
    weight: 0,
    ...overrides,
  };
}

describe('timetable verification list', () => {
  test('groups by severity and code, keeping every affected card once', () => {
    const groups = groupViolations([
      violation({ code: 'clash.teacher', placementIds: ['a', 'b'] }),
      violation({ code: 'clash.teacher', placementIds: ['b', 'c'] }),
      violation({
        code: 'timeOff.maybe',
        placementIds: ['a'],
        severity: 'soft',
      }),
    ]);

    expect(
      groups.map((group) => [group.severity, group.code, group.count])
    ).toEqual([
      ['hard', 'clash.teacher', 2],
      ['soft', 'timeOff.maybe', 1],
    ]);
    expect(groups[0]?.placementIds).toEqual(['a', 'b', 'c']);
  });

  test('caps examples at 50 while the count keeps growing', () => {
    const groups = groupViolations(
      Array.from({ length: 55 }, () => violation({}))
    );
    expect(groups[0]?.examples).toHaveLength(50);
    expect(groups[0]?.count).toBe(55);
  });

  test('links configured constraints to relations and time-off to its grid', () => {
    expect(
      settingsHref(
        violation({ code: 'teacher.maxPerDay', constraintId: 'constraint-1' })
      )
    ).toBe('/admin/timetable/relations?kind=teacher.maxPerDay&id=constraint-1');
    expect(
      settingsHref(
        violation({
          code: 'timeOff.forbidden',
          params: { scope: 'teacher', scopeId: 't1' },
        })
      )
    ).toBe('/admin/timetable/time-off?scope=teacher&scopeId=t1');
    expect(settingsHref(violation({ code: 'unplaced' }))).toBe(
      '/admin/timetable/lessons'
    );
  });

  test('translates a reason and falls back to the generic constraint row', () => {
    const t = ((key: string, params?: Record<string, string | number>) => {
      if (key === 'timetable.violation.reason.missing') {
        return 'missing-room';
      }
      if (key === 'timetable.violation.room.unsuitable') {
        return `room:${params?.reason}`;
      }
      if (key === 'timetable.violation.constraint') {
        return `constraint:${params?.code}`;
      }
      return key;
    }) as unknown as Parameters<typeof violationMessage>[0];

    expect(
      violationMessage(
        t,
        violation({ code: 'room.unsuitable', params: { reason: 'missing' } })
      )
    ).toBe('room:missing-room');
    expect(
      violationMessage(t, violation({ code: 'teacher.unknownKind' }))
    ).toBe('constraint:teacher.unknownKind');
  });
});

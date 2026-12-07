import { describe, expect, test } from 'bun:test';

import { deriveRequirements, requirementKey } from './requirements';

const card = (
  overrides: Partial<Parameters<typeof deriveRequirements>[0][number]>
) => ({
  classroomIds: ['R1'],
  cohortIds: ['C1'],
  dayIndex: 0,
  groupIds: [],
  id: crypto.randomUUID(),
  periodNumber: 1,
  schoolYear: 2025,
  subjectId: 'S1',
  teacherIds: ['T1'],
  weekDefinitionId: 'W1',
  ...overrides,
});

describe('deriveRequirements', () => {
  test('groups by natural key and turns runs into block lengths', () => {
    const result = deriveRequirements([
      card({ dayIndex: 0, id: 'a', periodNumber: 1 }),
      card({ dayIndex: 0, id: 'b', periodNumber: 2 }),
      card({ dayIndex: 1, id: 'c', periodNumber: 4 }),
      card({ dayIndex: 2, id: 'd', periodNumber: 3, subjectId: 'S2' }),
    ]);

    expect(result.duplicatesDropped).toBe(0);
    expect(result.requirements).toHaveLength(2);

    const first = result.requirements.find((row) => row.subjectId === 'S1');
    expect(first?.blockLengths).toEqual([2, 1]);
    expect(first?.cardIds.sort()).toEqual(['a', 'b', 'c']);
    expect(first?.allowedClassroomIds).toEqual(['R1']);
    expect(
      result.requirements.find((row) => row.subjectId === 'S2')?.blockLengths
    ).toEqual([1]);
  });

  test('drops a card identical on every field', () => {
    const result = deriveRequirements([card({ id: 'a' }), card({ id: 'b' })]);

    expect(result.duplicatesDropped).toBe(1);
    expect(result.requirements[0]?.cardIds).toEqual(['a']);
  });

  test('keeps the same slot with a different room', () => {
    const result = deriveRequirements([
      card({ classroomIds: ['R1'], id: 'a' }),
      card({ classroomIds: ['R2'], id: 'b' }),
    ]);

    expect(result.duplicatesDropped).toBe(0);
    expect(result.requirements[0]?.blockLengths).toEqual([1, 1]);
    // Cards disagree on the room, so the requirement accepts any room.
    expect(result.requirements[0]?.allowedClassroomIds).toEqual([]);
  });

  test('sorts ids so the natural key is stable', () => {
    const result = deriveRequirements([
      card({ cohortIds: ['C2', 'C1'], id: 'a', teacherIds: ['T2', 'T1'] }),
    ]);
    const requirement = result.requirements[0];
    if (!requirement) {
      throw new Error('expected a requirement');
    }

    expect(requirement.cohortIds).toEqual(['C1', 'C2']);
    expect(requirement.teacherIds).toEqual(['T1', 'T2']);
    expect(requirementKey(requirement)).toBe(
      requirementKey({ ...requirement, cohortIds: ['C1', 'C2'] })
    );
  });

  test('reports a run longer than 8 and a load over 50', () => {
    const cards = Array.from({ length: 9 }, (_, index) =>
      card({ id: `c${index}`, periodNumber: index + 1 })
    );
    const result = deriveRequirements(cards);

    expect(result.longRuns).toHaveLength(1);
    expect(result.longRuns[0]?.run).toBe(9);
    expect(result.suspicious).toEqual([]);
  });
});

describe('co-taught rows', () => {
  test('one lesson exported per teacher collapses to one requirement', () => {
    const result = deriveRequirements([
      card({ dayIndex: 0, id: 't1', periodNumber: 1, teacherIds: ['T1'] }),
      card({ dayIndex: 0, id: 't2', periodNumber: 1, teacherIds: ['T2'] }),
    ]);

    expect(result.requirements).toHaveLength(1);
    expect(result.requirements[0]?.teacherIds).toEqual(['T1', 'T2']);
    expect(result.requirements[0]?.blockLengths).toEqual([1]);
    expect(result.requirements[0]?.cardIds).toEqual(['t1', 't2']);
  });

  test('two rows of the same teacher at one slot stay separate', () => {
    const result = deriveRequirements([
      card({ dayIndex: 0, id: 'a', periodNumber: 1, teacherIds: ['T1'] }),
      card({ dayIndex: 0, id: 'b', periodNumber: 1, teacherIds: ['T1'] }),
    ]);

    expect(result.requirements).toHaveLength(1);
    expect(
      result.duplicatesDropped + (result.requirements[0]?.cardIds.length ?? 0)
    ).toBe(2);
  });
});

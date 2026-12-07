import { describe, expect, test } from 'bun:test';

import { countChangedCardsByTeacher } from './publish';

type Card = Parameters<typeof countChangedCardsByTeacher>[0][number];

const card = (overrides: Partial<Card> = {}): Card => ({
  dayDefinitionId: 'd1',
  id: crypto.randomUUID(),
  periodId: 'p1',
  requirementId: 'r1',
  subjectId: 's1',
  teacherIds: ['t1'],
  weeksDefinitionId: 'w1',
  ...overrides,
});

const counts = (previous: Card[], next: Card[]): Record<string, number> =>
  Object.fromEntries(countChangedCardsByTeacher(previous, next));

describe('countChangedCardsByTeacher', () => {
  test('counts an added card for its teacher', () => {
    expect(counts([], [card()])).toEqual({ t1: 1 });
  });

  test('counts a removed card for its teacher', () => {
    expect(counts([card()], [])).toEqual({ t1: 1 });
  });

  test('counts one card that changed slot once, not once per side', () => {
    expect(
      counts(
        [card({ dayDefinitionId: 'd1' })],
        [card({ dayDefinitionId: 'd2' })]
      )
    ).toEqual({ t1: 1 });
  });

  test('cancels a duplicate at the same slot and counts the remainder', () => {
    expect(counts([card(), card()], [card()])).toEqual({ t1: 1 });
  });

  test('matches legacy cards by subject and teachers', () => {
    expect(
      counts(
        [card({ dayDefinitionId: 'd1', requirementId: null })],
        [card({ dayDefinitionId: 'd2', requirementId: null })]
      )
    ).toEqual({ t1: 1 });
  });

  test('notifies both teachers when a card changes teacher in place', () => {
    expect(counts([card()], [card({ teacherIds: ['t2'] })])).toEqual({
      t1: 1,
      t2: 1,
    });
  });
});

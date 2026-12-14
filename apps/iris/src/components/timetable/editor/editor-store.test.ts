import { describe, expect, test } from 'bun:test';

import {
  buildModel,
  type ModelInput,
  type Placement,
} from '@filcdev/timetable';

import {
  blockPlacements,
  buildEditorLayout,
  createPlacementHistory,
  loadPlacementHistory,
  nextMissingBlock,
  pendingPlacementChanges,
  placementDiff,
  previewPlacements,
  redoPlacementHistory,
  undoPlacementHistory,
  unplacedBlocks,
  updatePlacementHistory,
} from './editor-store';

const requirement = {
  allowedClassroomIds: [],
  blockLengths: [1, 1, 1],
  cohortIds: ['c1'],
  createdAt: new Date(0),
  groupIds: [],
  id: '00000000-0000-4000-8000-000000000001',
  minCapacity: null,
  notes: null,
  pinnedDayId: null,
  pinnedPeriodId: null,
  priority: 0,
  requiredRoomTypeId: null,
  schoolYear: 2026,
  subjectId: 's1',
  teacherIds: ['t1'],
  updatedAt: new Date(0),
  weekDefinitionId: 'w-all',
};

const blockRequirement = {
  ...requirement,
  blockLengths: [2, 1],
  id: '00000000-0000-4000-8000-000000000002',
};

const placement = (
  id: string,
  periodId: string,
  weekDefinitionId: string,
  requirementId: string | null = requirement.id
): Placement => ({
  classroomIds: ['r1'],
  cohortIds: ['c1'],
  dayDefinitionId: 'd1',
  groupIds: [],
  id,
  locked: false,
  periodId,
  requirementId,
  subjectId: 's1',
  teacherIds: ['t1'],
  weekDefinitionId,
});

const model = buildModel({
  classroomTypes: [],
  classrooms: [
    {
      building_id: 'b1',
      capacity: 30,
      id: 'r1',
      name: 'Room 1',
      short: 'R1',
      type_id: null,
    },
  ],
  cohorts: [
    { classroomIds: [], id: 'c1', name: '9.A', schoolYear: 2026, short: '9A' },
  ],
  constraints: [],
  days: [{ id: 'd1', index: 0, name: 'Hétfő', short: 'Hé' }],
  divisions: [],
  groups: [],
  periods: [1, 2, 3].map((period) => ({
    endTime: `${8 + period}:45`,
    id: `p${period}`,
    period,
    startTime: `${7 + period}:00`,
  })),
  placements: [
    placement('a', 'p1', 'w-all'),
    placement('b', 'p2', 'w-all'),
    placement('c', 'p3', 'w-all'),
    placement('d', 'p1', 'w-a'),
    placement('e', 'p1', 'w-b'),
    placement('f', 'p1', 'w-all', blockRequirement.id),
    placement('g', 'p2', 'w-all', blockRequirement.id),
    placement('h', 'p3', 'w-all', blockRequirement.id),
  ],
  requirements: [requirement, blockRequirement],
  subjects: [{ id: 's1', name: 'Matematika', short: 'Mat' }],
  teachers: [
    {
      color: null,
      firstName: 'Anna',
      id: 't1',
      lastName: 'Kiss',
      short: 'KissA',
    },
  ],
  timeOff: [],
  weeks: [
    { id: 'w-a', mask: '10', name: 'A hét', short: 'A' },
    { id: 'w-b', mask: '01', name: 'B hét', short: 'B' },
    { id: 'w-all', mask: '11', name: 'Minden hét', short: 'M' },
  ],
} satisfies ModelInput);

const layout = (week: '0' | 'A' | 'B') =>
  buildEditorLayout({
    colorBy: 'teacher',
    entityId: null,
    model,
    view: 'whole',
    violations: [],
    week,
  });

describe('timetable editor layout', () => {
  test('week A/B keep their own cards and the every-week cards', () => {
    expect(
      layout('A')
        .cards.map((card) => card.placementId)
        .sort()
    ).toEqual(['a', 'b', 'c', 'd', 'f', 'h']);
    expect(
      layout('B')
        .cards.map((card) => card.placementId)
        .sort()
    ).toEqual(['a', 'b', 'c', 'e', 'f', 'h']);
  });

  test('week 0 keeps both cycle cards and badges them', () => {
    const cards = layout('0').cards;
    expect(cards.find((card) => card.placementId === 'd')?.week).toBe('A');
    expect(cards.find((card) => card.placementId === 'e')?.week).toBe('B');
    expect(cards.find((card) => card.placementId === 'a')?.week).toBe('all');
  });

  test('consecutive rows rebuild the requirement block spans', () => {
    const cards = layout('A').cards;
    const spans = ['f', 'g', 'h'].map((id) => [
      id,
      cards.find((card) => card.placementId === id)?.span,
    ]);
    expect(spans).toEqual([
      ['f', 2],
      ['g', undefined],
      ['h', 1],
    ]);
  });
});

describe('timetable editor blocks', () => {
  test('a block card owns its continuation rows', () => {
    expect(blockPlacements(model, 'f').map((row) => row.id)).toEqual([
      'f',
      'g',
    ]);
    expect(blockPlacements(model, 'g')).toEqual([]);
  });

  test('unplaced chips split the missing periods longest block first', () => {
    const empty = { ...model, placements: [] };
    const chips = unplacedBlocks(empty)
      .filter((chip) => chip.requirementId === blockRequirement.id)
      .map((chip) => chip.blockLength);
    expect(chips).toEqual([2, 1]);
  });

  test('a placed long block is consumed before shorter chips are emitted', () => {
    const long = {
      ...requirement,
      blockLengths: [4, 3, 3],
      id: '00000000-0000-4000-8000-000000000004',
    };
    const placed = {
      ...model,
      periods: [1, 2, 3, 4].map((period) => ({
        endTime: `${8 + period}:45`,
        id: `p${period}`,
        period,
        startTime: `${7 + period}:00`,
      })),
      placements: ['p1', 'p2', 'p3', 'p4'].map((periodId) =>
        placement(periodId, periodId, 'w-all', long.id)
      ),
      requirements: new Map([[long.id, long]]),
    };
    const chips = unplacedBlocks(placed)
      .filter((chip) => chip.requirementId === long.id)
      .map((chip) => chip.blockLength);
    expect(chips).toEqual([3, 3]);
  });

  test('nextMissingBlock returns the longest missing block', () => {
    const empty = { ...model, placements: [] };
    expect(nextMissingBlock(empty, blockRequirement.id)).toBe(2);
  });
});

describe('timetable editor history', () => {
  test('undo and redo survive creating and deleting cards', () => {
    const initial = [placement('a', 'p1', 'w-all')];
    const created = placement('n', 'p2', 'w-all');
    let state = createPlacementHistory(initial);
    state = updatePlacementHistory(state, (current) => [...current, created]);
    state = updatePlacementHistory(state, (current) =>
      current.filter((item) => item.id !== 'a')
    );
    expect(state.current.map((item) => item.id)).toEqual(['n']);
    state = undoPlacementHistory(state);
    expect(state.current.map((item) => item.id)).toEqual(['a', 'n']);
    state = undoPlacementHistory(state);
    expect(state.current.map((item) => item.id)).toEqual(['a']);
    state = redoPlacementHistory(state);
    expect(state.current.map((item) => item.id)).toEqual(['a', 'n']);
  });

  test('the pending diff keeps the saved baseline', () => {
    const initial = [placement('a', 'p1', 'w-all')];
    const created = placement('n', 'p2', 'w-all');
    const state = updatePlacementHistory(
      createPlacementHistory(initial),
      (current) => [...current, created]
    );
    const changes = pendingPlacementChanges(state.baseline, state.current);
    expect(changes.map((change) => change.op)).toEqual(['upsert']);
    expect(changes[0]).toMatchObject({
      op: 'upsert',
      placement: { id: 'n' },
    });
  });

  test('compare reports added, moved and removed cards only', () => {
    const before = [
      placement('a', 'p1', 'w-all'),
      placement('b', 'p2', 'w-all'),
      placement('c', 'p3', 'w-all'),
    ];
    const after = [
      { ...placement('a', 'p2', 'w-all') },
      placement('b', 'p2', 'w-all'),
      placement('n', 'p1', 'w-all'),
    ];
    const diff = placementDiff(before, after);
    expect(diff.added.map((item) => item.id)).toEqual(['n']);
    expect(diff.moved.map((item) => item.id)).toEqual(['a']);
    expect(diff.removed.map((item) => item.id)).toEqual(['c']);
  });

  test('compare renders a removed card as a ghost at its baseline slot', () => {
    const baseline = [
      placement('a', 'p1', 'w-all'),
      placement('z', 'p3', 'w-all'),
    ];
    const compared = buildEditorLayout({
      baseline,
      colorBy: 'teacher',
      compare: true,
      entityId: 'c1',
      model,
      view: 'class',
      violations: [],
      week: '0',
    });

    const ghost = compared.cards.find((card) => card.placementId === 'z');
    expect(ghost).toMatchObject({
      compare: 'removed',
      ghost: true,
      periodLabel: '3.',
    });
  });

  test('a reload replaces placements and clears the undo/redo stack', () => {
    const initial = [placement('a', 'p1', 'w-all')];
    let state = createPlacementHistory(initial);
    state = updatePlacementHistory(state, (current) => [
      ...current,
      placement('n', 'p2', 'w-all'),
    ]);
    expect(state.past).toHaveLength(1);

    const reloaded = loadPlacementHistory([placement('b', 'p2', 'w-all')]);
    expect(reloaded.current.map((item) => item.id)).toEqual(['b']);
    expect(reloaded.baseline.map((item) => item.id)).toEqual(['b']);
    expect(reloaded.past).toEqual([]);
    expect(reloaded.future).toEqual([]);
  });

  test('preview replacements leave the draft untouched', () => {
    const locked = { ...placement('locked', 'p1', 'w-all'), locked: true };
    const legacy = {
      ...placement('legacy', 'p2', 'w-all', null),
      requirementId: null,
    };
    const draft = [locked, legacy, placement('old', 'p3', 'w-all')];
    const before = structuredClone(draft);
    const result = [placement('new', 'p4', 'w-all')];

    const preview = previewPlacements(draft, result);

    expect(draft).toEqual(before);
    expect(preview.map((item) => item.id)).toEqual(['locked', 'legacy', 'new']);
  });
});

import {
  capacityNeed,
  type Id,
  type Placement,
  suggestRooms,
  type TimetableModel,
  type Violation,
} from '@filcdev/timetable';
import { useEffect, useState } from 'react';

import { sortCohorts } from '@/utils/cohort';

export type EditorView = 'whole' | 'class' | 'teacher' | 'room' | 'subject';
export type EditorWeek = '0' | 'A' | 'B';
export type EditorColorBy = 'teacher' | 'class' | 'room' | 'building';

export const EDITOR_VIEWS: readonly EditorView[] = [
  'whole',
  'class',
  'teacher',
  'room',
  'subject',
];

export const EDITOR_COLOR_BY: readonly EditorColorBy[] = [
  'teacher',
  'class',
  'room',
  'building',
];

const VIEW_KEY = 'filc.timetable.view';
const WEEK_KEY = 'filc.timetable.week';
const COLOR_KEY = 'filc.timetable.colorBy';

const isView = (value: string | null): value is EditorView =>
  value !== null && (EDITOR_VIEWS as readonly string[]).includes(value);

const isWeek = (value: string | null): value is EditorWeek =>
  value === '0' || value === 'A' || value === 'B';

const isColorBy = (value: string | null): value is EditorColorBy =>
  value !== null && (EDITOR_COLOR_BY as readonly string[]).includes(value);

function readStored<T extends string | null>(
  key: string,
  guard: (value: string | null) => value is T,
  fallback: T
): T {
  try {
    const value = window.localStorage.getItem(key);
    return guard(value) ? value : fallback;
  } catch {
    // A browser with storage disabled still gets the default view.
    return fallback;
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Persistence is a convenience; a failed write must not break the editor.
  }
}

/**
 * The editor's per-user view state. Reads localStorage after mount so the
 * server render and the first client render agree; the grid is data-only SSR
 * and every screen is usable with the defaults.
 */
export function useEditorViewState() {
  const [view, setViewState] = useState<EditorView>('whole');
  const [week, setWeekState] = useState<EditorWeek>('0');
  const [colorBy, setColorByState] = useState<EditorColorBy>('teacher');

  useEffect(() => {
    setViewState(readStored(VIEW_KEY, isView, 'whole'));
    setWeekState(readStored(WEEK_KEY, isWeek, '0'));
    setColorByState(readStored(COLOR_KEY, isColorBy, 'teacher'));
  }, []);

  const setView = (next: EditorView) => {
    setViewState(next);
    store(VIEW_KEY, next);
  };
  const setWeek = (next: EditorWeek) => {
    setWeekState(next);
    store(WEEK_KEY, next);
  };
  const setColorBy = (next: EditorColorBy) => {
    setColorByState(next);
    store(COLOR_KEY, next);
  };

  return { colorBy, setColorBy, setView, setWeek, view, week };
}

const PALETTE = Array.from(
  { length: 12 },
  (_, index) => `var(--class-${index + 1})`
);

const hashIndex = (value: Id, size: number): number => {
  let hash = 0;
  for (const character of value) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 2_147_483_647;
  }
  return Math.abs(hash) % size;
};

export function colorFor(
  model: TimetableModel,
  colorBy: EditorColorBy,
  placement: Placement
): string {
  if (colorBy === 'teacher') {
    const teacherId = placement.teacherIds[0];
    const color = teacherId ? model.teachers.get(teacherId)?.color : undefined;
    if (color) {
      return color;
    }
    return PALETTE[hashIndex(teacherId ?? placement.id, PALETTE.length)] ?? '';
  }
  if (colorBy === 'class') {
    const cohortId =
      placement.cohortIds[0] ??
      (placement.groupIds[0]
        ? model.groups.get(placement.groupIds[0])?.cohortId
        : undefined);
    return PALETTE[hashIndex(cohortId ?? placement.id, PALETTE.length)] ?? '';
  }
  const roomId = placement.classroomIds[0];
  const buildingId = roomId
    ? model.classrooms.get(roomId)?.building_id
    : undefined;
  return (
    PALETTE[hashIndex(buildingId ?? roomId ?? placement.id, PALETTE.length)] ??
    ''
  );
}

export type EditorDay = {
  id: Id;
  label: string;
  short: string;
};

export type EditorPeriod = {
  id: Id;
  period: number;
  startTime: string;
  endTime: string;
};

export type EditorRow = {
  key: Id;
  label: string;
  sublabel?: string;
};

export type EditorCard = {
  /** Unique per rendered row instance, so a joined card has one per class. */
  id: string;
  placementId: Id;
  requirementId: Id | null;
  compare: 'added' | 'moved' | 'removed' | null;
  ghost: boolean;
  subject: string;
  teacher: string;
  room: string;
  cohort: string;
  dayId: Id;
  dayLabel: string;
  periodLabel: string;
  timeLabel: string;
  rowKey: Id;
  rowIndex: number;
  dayIndex: number;
  start: number;
  span: number;
  week: 'A' | 'B' | 'all';
  color: string;
  locked: boolean;
  noRoom: boolean;
  noTeacher: boolean;
  hard: boolean;
  soft: boolean;
  capacity: boolean;
  title: string;
};

/**
 * Selection lives outside React state for the cards: the store writes the
 * selected flag onto the matching card nodes, so a click never re-renders the
 * card layer.
 */
export type EditorSelectionStore = {
  get: () => readonly Id[];
  isSelected: (placementId: Id) => boolean;
  set: (placementIds: readonly Id[]) => void;
};

/**
 * Selection is written straight onto the matching card nodes. A click then
 * repaints two cards instead of re-rendering the whole card layer; a card
 * mounted later (scroll, view change) reads the current set on render.
 */
export function createEditorSelectionStore(): EditorSelectionStore {
  let selected = new Set<Id>();
  return {
    get: () => [...selected],
    isSelected: (placementId) => selected.has(placementId),
    set: (placementIds) => {
      const next = new Set(placementIds);
      const changed: Id[] = [];
      for (const id of selected) {
        if (!next.has(id)) {
          changed.push(id);
        }
      }
      for (const id of next) {
        if (!selected.has(id)) {
          changed.push(id);
        }
      }
      if (changed.length === 0) {
        return;
      }
      selected = next;
      if (typeof document === 'undefined') {
        return;
      }
      for (const id of changed) {
        const state = next.has(id);
        for (const element of document.querySelectorAll<HTMLElement>(
          `[data-placement-id="${CSS.escape(id)}"]`
        )) {
          element.dataset.selected = String(state);
          element.setAttribute('aria-pressed', String(state));
        }
      }
    },
  };
}

export type ViolationFlags = {
  hard: boolean;
  soft: boolean;
  info: boolean;
  capacity: boolean;
};

/**
 * The two lookups the grid needs, built in the same pass as `evaluate`:
 * cards read their own placement, cells read the day/period/week slot.
 */
export type EditorIndexes = {
  byPlacement: Map<Id, ViolationFlags>;
  bySlot: Map<string, ViolationFlags>;
  hard: number;
  soft: number;
};

export type EditorLayout = {
  mode: 'entity' | 'class';
  entityId: Id | null;
  days: EditorDay[];
  periods: EditorPeriod[];
  rows: EditorRow[];
  cards: EditorCard[];
  slotViolations: Map<string, ViolationFlags>;
};

export function slotKey(dayId: Id, periodId: Id, week: EditorWeek): string {
  return `${dayId}|${periodId}|${week}`;
}

const emptyFlags = (): ViolationFlags => ({
  capacity: false,
  hard: false,
  info: false,
  soft: false,
});

function addFlags(
  flags: ViolationFlags,
  violation: { code: string; severity: Violation['severity'] }
): void {
  flags.hard ||= violation.severity === 'hard';
  flags.soft ||= violation.severity === 'soft';
  flags.info ||= violation.severity === 'info';
  flags.capacity ||=
    violation.code.includes('capacity') || violation.code.includes('too-small');
}

const weekKeys = (mask: string): EditorWeek[] => {
  const keys: EditorWeek[] = ['0'];
  if (mask[0] === '1') {
    keys.push('A');
  }
  if (mask[1] === '1') {
    keys.push('B');
  }
  return keys;
};

/**
 * One pass over the violations, then one per affected placement. The same
 * flags feed both card rings and cell tints, so no component re-derives them.
 */
export function buildViolationIndexes(
  model: TimetableModel,
  violations: readonly Violation[]
): EditorIndexes {
  const byPlacement = new Map<Id, ViolationFlags>();
  const bySlot = new Map<string, ViolationFlags>();
  const placementById = new Map(
    model.placements.map((placement) => [placement.id, placement])
  );
  let hard = 0;
  let soft = 0;

  for (const violation of violations) {
    if (violation.severity === 'hard') {
      hard += 1;
    } else if (violation.severity === 'soft') {
      soft += 1;
    }
    for (const placementId of violation.placementIds) {
      const current = byPlacement.get(placementId) ?? emptyFlags();
      addFlags(current, violation);
      byPlacement.set(placementId, current);

      const placement = placementById.get(placementId);
      if (!placement) {
        continue;
      }
      const mask = model.weekMask.get(placement.weekDefinitionId) ?? '11';
      for (const week of weekKeys(mask)) {
        const key = slotKey(
          placement.dayDefinitionId,
          placement.periodId,
          week
        );
        const slot = bySlot.get(key) ?? emptyFlags();
        addFlags(slot, violation);
        bySlot.set(key, slot);
      }
    }
  }

  return { byPlacement, bySlot, hard, soft };
}

const weekIncludes = (mask: string, week: EditorWeek): boolean => {
  if (week === '0') {
    return true;
  }
  return week === 'A' ? mask[0] === '1' : mask[1] === '1';
};

function partitionSizes(length: number, blocks: readonly number[]): number[] {
  const remaining = [...blocks]
    .filter((block) => block > 0)
    .sort((a, b) => b - a);
  const sizes: number[] = [];
  let left = length;
  while (left > 0) {
    const index = remaining.findIndex((block) => block <= left);
    if (index === -1) {
      sizes.push(left);
      break;
    }
    const block = remaining[index] ?? 1;
    sizes.push(block);
    left -= block;
    remaining.splice(index, 1);
  }
  return sizes;
}

/**
 * The wire has one row per card, not per block, and no block length. Rebuild
 * the visual span from the requirement's `blockLengths`: consecutive cards of
 * the same requirement, day, week, groups, classes, teachers and room form one
 * run, partitioned longest block first.
 */
function blockKey(placement: Placement): string {
  return [
    placement.requirementId ?? placement.subjectId ?? '',
    placement.dayDefinitionId,
    placement.weekDefinitionId,
    [...placement.groupIds].sort().join(','),
    [...placement.cohortIds].sort().join(','),
    [...placement.teacherIds].sort().join(','),
    [...placement.classroomIds].sort().join(','),
  ].join('|');
}

type ModelCache = {
  periodIndex: Map<Id, number>;
  placementsById: Map<Id, Placement>;
  runs: Map<string, { index: number; placement: Placement }[]>;
  spans: Map<Id, { start: number; span: number }>;
};

const modelCaches = new WeakMap<TimetableModel, ModelCache>();

/**
 * Spans and the placement runs they came from are rebuilt once per model, not
 * per render, drag start or keyboard move.
 */
function modelCache(model: TimetableModel): ModelCache {
  const cached = modelCaches.get(model);
  if (cached) {
    return cached;
  }
  const periodIndex = new Map(
    model.periods.map((period, index) => [period.id, index])
  );
  const placementsById = new Map(
    model.placements.map((placement) => [placement.id, placement])
  );
  const runs = new Map<string, { index: number; placement: Placement }[]>();

  for (const placement of model.placements) {
    const index = periodIndex.get(placement.periodId);
    if (index === undefined) {
      continue;
    }
    const key = blockKey(placement);
    const run = runs.get(key) ?? [];
    run.push({ index, placement });
    runs.set(key, run);
  }

  const spans = new Map<Id, { start: number; span: number }>();
  for (const run of runs.values()) {
    run.sort((a, b) => a.index - b.index);
    let chunk: typeof run = [];
    const flush = () => {
      if (chunk.length === 0) {
        return;
      }
      const first = chunk[0];
      if (!first) {
        chunk = [];
        return;
      }
      const requirement = first.placement.requirementId
        ? model.requirements.get(first.placement.requirementId)
        : undefined;
      const length = (chunk.at(-1)?.index ?? first.index) - first.index + 1;
      const sizes = partitionSizes(length, requirement?.blockLengths ?? [1]);
      let placementIndex = 0;
      for (const size of sizes) {
        const item = chunk[placementIndex];
        if (!item) {
          break;
        }
        // The wire has one row per period; a block's continuation rows are
        // skipped, so the card is anchored on the first period it covers.
        spans.set(item.placement.id, { span: size, start: item.index });
        placementIndex += size;
      }
      for (; placementIndex < chunk.length; placementIndex += 1) {
        const item = chunk[placementIndex];
        if (item) {
          spans.set(item.placement.id, { span: 1, start: item.index });
        }
      }
      chunk = [];
    };

    for (const item of run) {
      const previous = chunk.at(-1);
      if (previous && item.index > previous.index + 1) {
        flush();
      }
      chunk.push(item);
    }
    flush();
  }

  const cache = { periodIndex, placementsById, runs, spans };
  modelCaches.set(model, cache);
  return cache;
}

function rowKeysFor(
  model: TimetableModel,
  view: EditorView,
  placement: Placement
): Id[] {
  const requirement = placement.requirementId
    ? model.requirements.get(placement.requirementId)
    : undefined;

  if (view === 'whole' || view === 'class') {
    const ids = new Set<Id>(placement.cohortIds);
    for (const groupId of placement.groupIds) {
      const cohortId = model.groups.get(groupId)?.cohortId;
      if (cohortId) {
        ids.add(cohortId);
      }
    }
    if (ids.size === 0) {
      for (const cohortId of requirement?.cohortIds ?? []) {
        ids.add(cohortId);
      }
    }
    return [...ids];
  }
  if (view === 'teacher') {
    return placement.teacherIds.length > 0
      ? [...placement.teacherIds]
      : [...(requirement?.teacherIds ?? [])];
  }
  if (view === 'room') {
    return [...placement.classroomIds];
  }
  const subjectId = placement.subjectId ?? requirement?.subjectId;
  return subjectId ? [subjectId] : [];
}

function entityRows(model: TimetableModel, view: EditorView): EditorRow[] {
  if (view === 'whole') {
    return sortCohorts([...model.cohorts.values()]).map((cohort) => ({
      key: cohort.id,
      label: cohort.name,
      sublabel: cohort.short,
    }));
  }
  if (view === 'teacher') {
    return [...model.teachers.values()]
      .sort((a, b) =>
        a.short.localeCompare(b.short, undefined, { numeric: true })
      )
      .map((teacher) => ({
        key: teacher.id,
        label: teacher.short,
        sublabel: `${teacher.lastName} ${teacher.firstName}`.trim(),
      }));
  }
  if (view === 'room') {
    return [...model.classrooms.values()]
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      )
      .map((classroom) => ({
        key: classroom.id,
        label: classroom.short || classroom.name,
        sublabel: classroom.name,
      }));
  }
  if (view === 'subject') {
    return [...model.subjects.values()]
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      )
      .map((subject) => ({
        key: subject.id,
        label: subject.short || subject.name,
        sublabel: subject.name,
      }));
  }
  return [];
}

function weekForMask(mask: string): EditorCard['week'] {
  if (mask === '10') {
    return 'A';
  }
  if (mask === '01') {
    return 'B';
  }
  return 'all';
}

/**
 * The read-only projection the shell renders: rows, day/period headers and one
 * card instance per entity row. Pure, so the week rule and the block spans are
 * testable without a DOM.
 */
export function buildEditorLayout(input: {
  model: TimetableModel;
  view: EditorView;
  week: EditorWeek;
  entityId: Id | null;
  colorBy: EditorColorBy;
  violations: readonly Violation[];
  indexes?: EditorIndexes;
  baseline?: readonly Placement[];
  compare?: boolean;
}): EditorLayout {
  const {
    baseline,
    colorBy,
    compare,
    entityId,
    indexes,
    model,
    view,
    violations,
    week,
  } = input;
  const compareById = new Map<Id, 'added' | 'moved'>();
  const ghostIds = new Set<Id>();
  if (compare && baseline) {
    const diff = placementDiff(baseline, model.placements);
    for (const placement of diff.added) {
      compareById.set(placement.id, 'added');
    }
    for (const placement of diff.moved) {
      compareById.set(placement.id, 'moved');
    }
    for (const placement of diff.removed) {
      ghostIds.add(placement.id);
    }
  }
  const cache = modelCache(model);
  const spans = cache.spans;
  const allPeriods = model.periods;
  const periodIndex = cache.periodIndex;
  const days = model.days.map((day) => ({
    id: day.id,
    label: day.name,
    short: day.short,
  }));
  const dayIndex = new Map(days.map((day, index) => [day.id, index]));
  const weekMask = model.weekMask;

  const visible = model.placements.filter((placement) => {
    const mask = weekMask.get(placement.weekDefinitionId) ?? '11';
    return weekIncludes(mask, week);
  });
  const ghostVisible = baseline
    ? baseline.filter((placement) => {
        if (!ghostIds.has(placement.id)) {
          return false;
        }
        const mask = weekMask.get(placement.weekDefinitionId) ?? '11';
        return weekIncludes(mask, week);
      })
    : [];

  const usedIndices: number[] = [];
  for (const placement of visible) {
    const span = spans.get(placement.id);
    if (span) {
      usedIndices.push(span.start, span.start + span.span - 1);
    }
  }
  for (const placement of ghostVisible) {
    const index = periodIndex.get(placement.periodId);
    if (index !== undefined) {
      usedIndices.push(index);
    }
  }
  const first = usedIndices.length > 0 ? Math.min(...usedIndices) : 0;
  const last =
    usedIndices.length > 0 ? Math.max(...usedIndices) : allPeriods.length - 1;
  const shown = allPeriods.slice(first, last + 1);
  const periods: EditorPeriod[] = shown.map((period) => ({
    endTime: period.endTime,
    id: period.id,
    period: period.period,
    startTime: period.startTime,
  }));

  const selectedCohort =
    view === 'class'
      ? (entityId ?? sortCohorts([...model.cohorts.values()])[0]?.id ?? null)
      : null;

  const rows =
    view === 'class'
      ? periods.map((period) => ({
          key: period.id,
          label: `${period.period}.`,
          sublabel: `${period.startTime.slice(0, 5)}–${period.endTime.slice(0, 5)}`,
        }))
      : entityRows(model, view);
  const rowIndex = new Map(rows.map((row, index) => [row.key, index]));

  const built = indexes ?? buildViolationIndexes(model, violations);
  const violationsByPlacement = built.byPlacement;

  const cards: EditorCard[] = [];
  for (const placement of [...visible, ...ghostVisible]) {
    const isGhost = ghostIds.has(placement.id);
    const span =
      spans.get(placement.id) ??
      (isGhost && periodIndex.has(placement.periodId)
        ? { span: 1, start: periodIndex.get(placement.periodId) ?? 0 }
        : undefined);
    const day = dayIndex.get(placement.dayDefinitionId);
    if (!span || day === undefined || day >= days.length) {
      continue;
    }
    const requirement = placement.requirementId
      ? model.requirements.get(placement.requirementId)
      : undefined;
    const subjectId = placement.subjectId ?? requirement?.subjectId ?? '';
    const subject = model.subjects.get(subjectId);
    const teachers = placement.teacherIds.length
      ? placement.teacherIds
      : (requirement?.teacherIds ?? []);
    const cohorts =
      view === 'class'
        ? rowKeysFor(model, 'whole', placement)
        : rowKeysFor(model, view, placement);
    if (view === 'class' && !cohorts.includes(selectedCohort ?? '')) {
      continue;
    }
    let keys: Id[];
    if (view === 'class') {
      keys = selectedCohort ? [selectedCohort] : [];
    } else {
      keys = cohorts;
    }
    const localStart = span.start - first;
    const cardSpan = Math.max(
      1,
      Math.min(span.span, periods.length - localStart)
    );
    if (localStart < 0 || localStart >= periods.length) {
      continue;
    }
    const startPeriod = allPeriods[span.start];
    const endPeriod = allPeriods[span.start + cardSpan - 1];
    const mask = weekMask.get(placement.weekDefinitionId) ?? '11';
    const cardWeek = weekForMask(mask);
    const violation = violationsByPlacement.get(placement.id);
    const teacherLabel = teachers
      .map((id) => model.teachers.get(id)?.short ?? '')
      .filter(Boolean)
      .join(', ');
    const cohortLabel = cohorts
      .map(
        (id) =>
          model.cohorts.get(id)?.short ?? model.cohorts.get(id)?.name ?? ''
      )
      .filter(Boolean)
      .join(', ');
    const roomLabel = placement.classroomIds
      .map(
        (id) =>
          model.classrooms.get(id)?.short ||
          model.classrooms.get(id)?.name ||
          ''
      )
      .filter(Boolean)
      .join(', ');
    const color = colorFor(model, colorBy, placement);

    for (const key of keys) {
      const index = view === 'class' ? localStart : (rowIndex.get(key) ?? -1);
      if (index < 0) {
        continue;
      }
      cards.push({
        capacity: violation?.capacity ?? false,
        cohort: cohortLabel,
        color,
        compare: isGhost ? 'removed' : (compareById.get(placement.id) ?? null),
        dayId: placement.dayDefinitionId,
        dayIndex: day,
        dayLabel: days[day]?.label ?? '',
        ghost: isGhost,
        hard: violation?.hard ?? false,
        id: `${placement.id}:${key}`,
        locked: placement.locked,
        noRoom: placement.classroomIds.length === 0,
        noTeacher: teachers.length === 0,
        periodLabel: startPeriod ? `${startPeriod.period}.` : '',
        placementId: placement.id,
        requirementId: placement.requirementId,
        room: roomLabel,
        rowIndex: index,
        rowKey: key,
        soft: violation?.soft ?? false,
        span: cardSpan,
        start: localStart,
        subject: subject?.short || subject?.name || '',
        teacher: teacherLabel,
        timeLabel:
          startPeriod && endPeriod
            ? `${startPeriod.startTime.slice(0, 5)}–${endPeriod.endTime.slice(0, 5)}`
            : '',
        title: [subject?.name ?? '', cohortLabel, teacherLabel, roomLabel]
          .filter(Boolean)
          .join(' · '),
        week: cardWeek,
      });
    }
  }

  return {
    cards,
    days,
    entityId: selectedCohort,
    mode: view === 'class' ? 'class' : 'entity',
    periods,
    rows,
    slotViolations: built.bySlot,
  };
}

/**
 * The placement rows a card's block actually covers. The wire stores one row
 * per period, so both the drag and the keyboard move work on the whole block.
 */
export function blockPlacements(
  model: TimetableModel,
  placementId: Id
): Placement[] {
  const cache = modelCache(model);
  const span = cache.spans.get(placementId);
  const target = cache.placementsById.get(placementId);
  if (!span || !target) {
    return [];
  }
  const run = cache.runs.get(blockKey(target));
  if (!run) {
    return [];
  }
  const position = run.findIndex((item) => item.placement.id === placementId);
  if (position < 0) {
    return [];
  }
  return run
    .slice(position, position + span.span)
    .map((item) => item.placement);
}

export type UnplacedBlock = {
  id: string;
  requirementId: Id;
  blockLength: number;
  cohortIds: readonly Id[];
  cohortLabel: string;
  subjectId: Id;
  subjectLabel: string;
  teacherIds: readonly Id[];
  teacherLabel: string;
  classroomIds: readonly Id[];
  color: string;
  noTeacher: boolean;
};

/**
 * Every period a requirement still misses, cut into chips longest block first
 * (`editor.md` §2.9). Cards are period rows, so the missing count is the period
 * difference and the chips are a greedy partition of it.
 */
export function unplacedBlocks(
  model: TimetableModel,
  colorBy: EditorColorBy = 'teacher'
): UnplacedBlock[] {
  const cardsPerRequirement = new Map<Id, number>();
  for (const placement of model.placements) {
    if (placement.requirementId) {
      cardsPerRequirement.set(
        placement.requirementId,
        (cardsPerRequirement.get(placement.requirementId) ?? 0) + 1
      );
    }
  }

  const out: UnplacedBlock[] = [];
  for (const requirement of model.requirements.values()) {
    const total = requirement.blockLengths.reduce((sum, n) => sum + n, 0);
    let missing = Math.max(
      0,
      total - (cardsPerRequirement.get(requirement.id) ?? 0)
    );
    if (missing === 0) {
      continue;
    }
    const blocks = [...requirement.blockLengths].sort((a, b) => b - a);
    let index = 0;
    for (const blockLength of blocks) {
      if (blockLength > missing) {
        continue;
      }
      const subject = model.subjects.get(requirement.subjectId);
      const teachers = requirement.teacherIds
        .map((id) => model.teachers.get(id)?.short ?? '')
        .filter(Boolean);
      const cohorts = requirement.cohortIds
        .map(
          (id) =>
            model.cohorts.get(id)?.short || model.cohorts.get(id)?.name || ''
        )
        .filter(Boolean);
      const placementLike: Placement = {
        classroomIds: requirement.allowedClassroomIds,
        cohortIds: requirement.cohortIds,
        dayDefinitionId: '',
        groupIds: requirement.groupIds,
        id: requirement.id,
        locked: false,
        periodId: '',
        requirementId: requirement.id,
        subjectId: requirement.subjectId,
        teacherIds: requirement.teacherIds,
        weekDefinitionId: requirement.weekDefinitionId,
      };
      out.push({
        blockLength,
        classroomIds: requirement.allowedClassroomIds,
        cohortIds: requirement.cohortIds,
        cohortLabel: cohorts.join(', '),
        color: colorFor(model, colorBy, placementLike),
        id: `${requirement.id}:${blockLength}:${index}`,
        noTeacher: teachers.length === 0,
        requirementId: requirement.id,
        subjectId: requirement.subjectId,
        subjectLabel: subject?.short || subject?.name || '',
        teacherIds: requirement.teacherIds,
        teacherLabel: teachers.join(', '),
      });
      index += 1;
      missing -= blockLength;
    }
  }

  return out.sort(
    (a, b) =>
      a.cohortLabel.localeCompare(b.cohortLabel, undefined, {
        numeric: true,
      }) ||
      a.subjectLabel.localeCompare(b.subjectLabel, undefined, {
        numeric: true,
      }) ||
      b.blockLength - a.blockLength
  );
}

/** The longest block of a requirement that still has no card. */
export function nextMissingBlock(
  model: TimetableModel,
  requirementId: Id
): number | null {
  const requirement = model.requirements.get(requirementId);
  if (!requirement) {
    return null;
  }
  const cards = model.placements.filter(
    (placement) => placement.requirementId === requirementId
  ).length;
  let missing = Math.max(
    0,
    requirement.blockLengths.reduce((sum, n) => sum + n, 0) - cards
  );
  for (const blockLength of [...requirement.blockLengths].sort(
    (a, b) => b - a
  )) {
    if (blockLength <= missing) {
      missing -= blockLength;
      if (missing === 0) {
        return blockLength;
      }
    }
  }
  return null;
}

/**
 * `suggestRooms` filtered by the rules, then ranked by the deterministic
 * order in `editor.md` §2.8. Returns `[]`, which the card renders as the white
 * "no room" stripe, when nothing is free.
 */
export function chooseRoomIds(
  model: TimetableModel,
  requirementId: Id,
  slot: {
    dayDefinitionId: Id;
    periodId: Id;
    weekDefinitionId: Id;
  },
  excludePlacementIds: readonly Id[] = []
): Id[] {
  const requirement = model.requirements.get(requirementId);
  if (!requirement) {
    return [];
  }
  const exclude = new Set(excludePlacementIds);
  const base: TimetableModel = {
    ...model,
    placements: model.placements.filter(
      (placement) => !exclude.has(placement.id)
    ),
  };
  const rooms = suggestRooms(base, requirementId, {
    classroomIds: [],
    dayDefinitionId: slot.dayDefinitionId,
    hardViolations: 0,
    periodId: slot.periodId,
    softScore: 0,
    weekDefinitionId: slot.weekDefinitionId,
  });
  if (rooms.length === 0) {
    return [];
  }

  const dayPeriods = base.periods;
  const targetIndex = dayPeriods.findIndex(
    (period) => period.id === slot.periodId
  );
  const earlier = base.placements.filter(
    (placement) =>
      placement.dayDefinitionId === slot.dayDefinitionId &&
      (dayPeriods.findIndex((period) => period.id === placement.periodId) ??
        -1) < targetIndex &&
      (placement.cohortIds.some((id) => requirement.cohortIds.includes(id)) ||
        placement.groupIds.some(
          (id) =>
            base.groups.get(id)?.cohortId &&
            requirement.cohortIds.includes(base.groups.get(id)?.cohortId ?? '')
        ))
  );
  const previous = earlier.sort(
    (a, b) =>
      dayPeriods.findIndex((period) => period.id === b.periodId) -
      dayPeriods.findIndex((period) => period.id === a.periodId)
  )[0];
  const previousBuilding = previous?.classroomIds
    .map((id) => base.classrooms.get(id)?.building_id)
    .find(Boolean);
  const need = capacityNeed(base, requirement) ?? 0;
  const homeRooms = new Set(
    requirement.cohortIds.flatMap(
      (id) => base.cohorts.get(id)?.classroomIds ?? []
    )
  );

  const rank = (room: (typeof rooms)[number]): number[] => [
    homeRooms.has(room.id) ? 0 : 1,
    base.placements.some(
      (placement) =>
        placement.requirementId === requirementId &&
        placement.weekDefinitionId === slot.weekDefinitionId &&
        placement.classroomIds.includes(room.id)
    )
      ? 0
      : 1,
    earlier.some((placement) => placement.classroomIds.includes(room.id))
      ? 0
      : 1,
    previousBuilding && room.building_id === previousBuilding ? 0 : 1,
    Math.abs((room.capacity ?? need) - need),
    -(room.capacity ?? 0),
  ];

  rooms.sort((a, b) => {
    const left = rank(a);
    const right = rank(b);
    for (let index = 0; index < left.length; index += 1) {
      const diff = (left[index] ?? 0) - (right[index] ?? 0);
      if (diff !== 0) {
        return diff;
      }
    }
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });
  return [rooms[0]?.id ?? ''].filter(Boolean);
}

const sameIds = (left: readonly Id[], right: readonly Id[]): boolean => {
  if (left.length !== right.length) {
    return false;
  }
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((id, index) => id === sortedRight[index]);
};

/** The fields `editor.md` §3.6 compares when two cards share an id. */
function samePlacement(left: Placement, right: Placement): boolean {
  return (
    left.dayDefinitionId === right.dayDefinitionId &&
    left.periodId === right.periodId &&
    left.weekDefinitionId === right.weekDefinitionId &&
    sameIds(left.classroomIds, right.classroomIds) &&
    sameIds(left.teacherIds, right.teacherIds) &&
    sameIds(left.groupIds, right.groupIds)
  );
}

/**
 * The preview slice: a run's placements over the draft, with locked and legacy
 * cards kept from the draft. It is derived for display only; the draft itself
 * changes on Accept (apply), never before.
 */
export type GenerationPreview = {
  runId: string;
  placements: readonly Placement[];
};

export function previewPlacements(
  draft: readonly Placement[],
  result: readonly Placement[]
): Placement[] {
  const kept = draft.filter(
    (placement) => placement.locked || placement.requirementId === null
  );
  return [
    ...kept,
    ...result
      .filter((placement) => !placement.locked)
      .map((placement) => ({ ...placement })),
  ];
}

export type PlacementDiff = {
  added: Placement[];
  moved: Placement[];
  removed: Placement[];
};

/** Diff two placement lists by id and by the fields §3.6 highlights. */
export function placementDiff(
  baseline: readonly Placement[],
  current: readonly Placement[]
): PlacementDiff {
  const before = new Map(
    baseline.map((placement) => [placement.id, placement])
  );
  const after = new Map(current.map((placement) => [placement.id, placement]));
  const added: Placement[] = [];
  const moved: Placement[] = [];
  const removed: Placement[] = [];
  for (const placement of current) {
    const previous = before.get(placement.id);
    if (!previous) {
      added.push(placement);
    } else if (!samePlacement(previous, placement)) {
      moved.push(placement);
    }
  }
  for (const placement of baseline) {
    if (!after.has(placement.id)) {
      removed.push(placement);
    }
  }
  return { added, moved, removed };
}

/** The core's placement arrays are readonly; the wire payload is mutable. */
type WirePlacement = Omit<
  Placement,
  'classroomIds' | 'cohortIds' | 'groupIds' | 'teacherIds'
> & {
  classroomIds: string[];
  cohortIds: string[];
  groupIds: string[];
  teacherIds: string[];
};

export type SaveChange =
  { op: 'upsert'; placement: WirePlacement } | { op: 'delete'; id: Id };

const toWirePlacement = (placement: Placement): WirePlacement => ({
  ...placement,
  classroomIds: [...placement.classroomIds],
  cohortIds: [...placement.cohortIds],
  groupIds: [...placement.groupIds],
  teacherIds: [...placement.teacherIds],
});

/** The wire changes a save sends: every added or changed card, every delete. */
export function pendingPlacementChanges(
  baseline: readonly Placement[],
  current: readonly Placement[]
): SaveChange[] {
  const before = new Map(
    baseline.map((placement) => [placement.id, placement])
  );
  const after = new Map(current.map((placement) => [placement.id, placement]));
  const changes: SaveChange[] = [];
  for (const placement of current) {
    const previous = before.get(placement.id);
    if (!previous || !samePlacement(previous, placement)) {
      changes.push({ op: 'upsert', placement: toWirePlacement(placement) });
    }
  }
  for (const placement of baseline) {
    if (!after.has(placement.id)) {
      changes.push({ id: placement.id, op: 'delete' });
    }
  }
  return changes;
}

const HISTORY_LIMIT = 100;

export type PlacementHistoryState = {
  baseline: readonly Placement[];
  current: readonly Placement[];
  past: (readonly Placement[])[];
  future: (readonly Placement[])[];
};

export function createPlacementHistory(
  placements: readonly Placement[]
): PlacementHistoryState {
  return { baseline: placements, current: placements, future: [], past: [] };
}

/** Every edit keeps the previous list for undo and clears the redo branch. */
export function updatePlacementHistory(
  state: PlacementHistoryState,
  updater: (current: readonly Placement[]) => readonly Placement[]
): PlacementHistoryState {
  const next = updater(state.current);
  if (next === state.current) {
    return state;
  }
  return {
    ...state,
    current: next,
    future: [],
    past: [...state.past, state.current].slice(-HISTORY_LIMIT),
  };
}

export function undoPlacementHistory(
  state: PlacementHistoryState
): PlacementHistoryState {
  const previous = state.past.at(-1);
  if (!previous) {
    return state;
  }
  return {
    ...state,
    current: previous,
    future: [state.current, ...state.future],
    past: state.past.slice(0, -1),
  };
}

export function redoPlacementHistory(
  state: PlacementHistoryState
): PlacementHistoryState {
  const next = state.future[0];
  if (!next) {
    return state;
  }
  return {
    ...state,
    current: next,
    future: state.future.slice(1),
    past: [...state.past, state.current].slice(-HISTORY_LIMIT),
  };
}

/** A successful save moves the baseline; the undo stack survives. */
export function markPlacementHistorySaved(
  state: PlacementHistoryState
): PlacementHistoryState {
  return { ...state, baseline: state.current };
}

/** A reload or a version conflict replaces everything, stack included. */
export function loadPlacementHistory(
  placements: readonly Placement[]
): PlacementHistoryState {
  return createPlacementHistory(placements);
}

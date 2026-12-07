import { formatCount } from '@filcdev/timetable';

import type { api } from '@/utils/orpc';

export type GridData = Awaited<
  ReturnType<typeof api.timetable.curriculum.grid>
>;
export type Requirement = GridData['requirements'][number];
export type Cohort = GridData['cohorts'][number];
export type Subject = GridData['subjects'][number];
export type Division = GridData['divisions'][number];
export type Group = GridData['groups'][number];
export type Week = Awaited<
  ReturnType<typeof api.timetable.settings.weeks.list>
>['items'][number];
export type Teacher = Awaited<
  ReturnType<typeof api.timetable.teachers.getAll>
>['items'][number];

/** One drawn line of a cell (a whole-class lesson, a group part or a joined side). */
export type CellPart = {
  requirementIds: string[];
  blockLengths: number[];
  teacherIds: string[];
  groupIds: string[];
  divisionId: string | null;
  cohortIds: string[];
  weekDefinitionId: string;
  classroomIds: string[];
};

export type Cell = {
  subjectId: string;
  cohortId: string;
  parts: CellPart[];
};

export const cellKey = (subjectId: string, cohortId: string) =>
  `${subjectId}:${cohortId}`;

/**
 * Stable identity of one drawn part inside a cell. A requirement with several
 * groups yields one part per group, so the requirement id alone repeats.
 */
export const partKey = (part: CellPart) =>
  `${part.requirementIds.join(',')}:${part.groupIds.join(',')}:${part.weekDefinitionId}`;

export type CellMap = Map<string, Cell>;

/**
 * Builds the visible matrix from the curriculum payload (`editor.md` §1.2):
 * requirements grouped by subject/week, one part per group, joined lessons
 * drawn in every cohort column.
 */
export function buildCells(grid: GridData): CellMap {
  const divisions = new Map(grid.divisions.map((d) => [d.id, d]));
  const groups = new Map(grid.groups.map((g) => [g.id, g]));
  const map: CellMap = new Map();

  const add = (subjectId: string, cohortId: string, part: CellPart) => {
    const key = cellKey(subjectId, cohortId);
    const cell = map.get(key) ?? { cohortId, parts: [], subjectId };
    cell.parts.push(part);
    map.set(key, cell);
  };

  for (const requirement of grid.requirements) {
    if (requirement.groupIds.length > 0) {
      for (const groupId of requirement.groupIds) {
        const group = groups.get(groupId);
        if (!group) {
          continue;
        }
        add(requirement.subjectId, group.cohortId, {
          blockLengths: requirement.blockLengths,
          classroomIds: requirement.allowedClassroomIds,
          cohortIds: requirement.cohortIds,
          divisionId: group.divisionId,
          groupIds: [groupId],
          requirementIds: [requirement.id],
          teacherIds: requirement.teacherIds,
          weekDefinitionId: requirement.weekDefinitionId,
        });
      }
      continue;
    }

    for (const cohortId of requirement.cohortIds) {
      add(requirement.subjectId, cohortId, {
        blockLengths: requirement.blockLengths,
        classroomIds: requirement.allowedClassroomIds,
        cohortIds: requirement.cohortIds,
        divisionId: null,
        groupIds: [],
        requirementIds: [requirement.id],
        teacherIds: requirement.teacherIds,
        weekDefinitionId: requirement.weekDefinitionId,
      });
    }
  }

  const order = (part: CellPart) => {
    if (part.groupIds.length === 0) {
      return [0, 0, 0] as const;
    }
    const division = part.divisionId ? divisions.get(part.divisionId) : null;
    const groupId = part.groupIds[0];
    const group = groupId ? groups.get(groupId) : undefined;
    return [1, division?.order ?? 0, group?.order ?? 0] as const;
  };

  for (const cell of map.values()) {
    cell.parts.sort((a, b) => {
      const left = order(a);
      const right = order(b);
      return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
    });
  }

  return map;
}

export const partCount = (part: CellPart) =>
  part.blockLengths.reduce((sum, block) => sum + block, 0);

export const cellCount = (cell: Cell | undefined) =>
  (cell?.parts ?? []).reduce((sum, part) => sum + partCount(part), 0);

/** Weekly total of one class column (a joined part counts in every column). */
export function cohortTotal(cells: CellMap, cohortId: string): number {
  let total = 0;
  for (const cell of cells.values()) {
    if (cell.cohortId === cohortId) {
      total += cellCount(cell);
    }
  }
  return total;
}

/** Weekly total of one subject row; a joined lesson is counted once. */
export function subjectTotal(cells: CellMap, subjectId: string): number {
  const counted = new Set<string>();
  let total = 0;
  for (const cell of cells.values()) {
    if (cell.subjectId !== subjectId) {
      continue;
    }
    for (const part of cell.parts) {
      const identity = part.requirementIds.join(',');
      if (counted.has(identity)) {
        continue;
      }
      counted.add(identity);
      total += partCount(part);
    }
  }
  return total;
}

export function defaultWeekId(weeks: Week[]): string {
  return weeks.find((week) => week.mask === '11')?.id ?? weeks[0]?.id ?? '';
}

export function weekLabelKey(week: Week): string {
  if (week.mask === '10') {
    return 'A';
  }
  if (week.mask === '01') {
    return 'B';
  }
  return 'common';
}

/** The first requirement id behind a cell (the one the top panel edits). */
export function firstRequirementId(cell: Cell | undefined): string | null {
  return cell?.parts[0]?.requirementIds[0] ?? null;
}

/** All requirement ids behind the selected cells, deduplicated. */
export function selectedRequirementIds(
  cells: CellMap,
  selection: ReadonlySet<string>
): string[] {
  const ids = new Set<string>();
  for (const key of selection) {
    const cell = cells.get(key);
    for (const part of cell?.parts ?? []) {
      for (const id of part.requirementIds) {
        ids.add(id);
      }
    }
  }
  return [...ids];
}

/** A compact count label for a part. */
export const partCountLabel = (part: Pick<CellPart, 'blockLengths'>) =>
  formatCount(part.blockLengths);

/** The teacher whose id is first on the part. */
export const partTeacher = (
  part: CellPart,
  teachers: Map<string, Teacher>
): Teacher | null => {
  const id = part.teacherIds[0];
  return id ? (teachers.get(id) ?? null) : null;
};

export function teacherMap(teachers: Teacher[]): Map<string, Teacher> {
  return new Map(teachers.map((teacher) => [teacher.id, teacher]));
}

/** Deterministic teacher strip colour; the public teacher row carries no colour. */
export function teacherColor(short: string): string {
  const palette = [
    '#2563eb',
    '#dc2626',
    '#16a34a',
    '#d97706',
    '#7c3aed',
    '#0891b2',
    '#db2777',
    '#65a30d',
  ];
  let hash = 0;
  for (const character of short) {
    const unsigned =
      (((hash * 31 + character.charCodeAt(0)) % 4_294_967_296) +
        4_294_967_296) %
      4_294_967_296;
    hash = unsigned >= 2_147_483_648 ? unsigned - 4_294_967_296 : unsigned;
  }
  return palette[Math.abs(hash) % palette.length] ?? '#2563eb';
}

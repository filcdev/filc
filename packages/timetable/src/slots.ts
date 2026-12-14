import {
  buildContext,
  studentsOverlap,
  timeOffState,
} from './constraints/helpers';
import type { ConstraintContext } from './constraints/types';
import type { Violation } from './evaluate';
import { evaluate } from './evaluate';
import type { TimetableModel } from './model';
import type { Classroom, Id, Placement, Requirement } from './types';
import { masksOverlap, maskWeeks, type WeekMask } from './weeks';

export type SlotCandidate = {
  dayDefinitionId: Id;
  periodId: Id;
  weekDefinitionId: Id;
  classroomIds: readonly Id[];
  hardViolations: number;
  softScore: number;
};

export type SlotOptions = {
  excludePlacementIds?: readonly Id[];
  /** Periods the block to place covers; defaults to the longest missing block. */
  blockLength?: number;
  limit?: number;
};

export type CanPlaceOptions = {
  requirementId?: Id;
  excludePlacementIds?: readonly Id[];
};

/** Split one run length into whole blocks taken from `blocks`; null when impossible. */
function partitionBlocks(
  total: number,
  blocks: readonly number[]
): number[] | null {
  const available = [...blocks].sort((a, b) => b - a);
  const used: number[] = [];
  const search = (left: number, rest: readonly number[]): boolean => {
    if (left === 0) {
      return true;
    }
    for (let index = 0; index < rest.length; index += 1) {
      const block = rest[index];
      if (
        block === undefined ||
        block > left ||
        (index > 0 && rest[index - 1] === block)
      ) {
        continue;
      }
      used.push(block);
      if (
        search(
          left - block,
          rest.filter((_, position) => position !== index)
        )
      ) {
        return true;
      }
      used.pop();
    }
    return false;
  };
  return search(total, available) ? used : null;
}

/** The maximal consecutive-period runs of a requirement's placed cards. */
function requirementRuns(
  model: TimetableModel,
  requirementId: Id
): Placement[][] {
  const dayIndex = new Map(
    model.days.map((day, index) => [day.id, index] as const)
  );
  const periodIndex = new Map(
    model.periods.map((period, index) => [period.id, index] as const)
  );
  const sorted = model.placements
    .filter((placement) => placement.requirementId === requirementId)
    .sort(
      (a, b) =>
        (dayIndex.get(a.dayDefinitionId) ?? 0) -
          (dayIndex.get(b.dayDefinitionId) ?? 0) ||
        (periodIndex.get(a.periodId) ?? 0) - (periodIndex.get(b.periodId) ?? 0)
    );
  const runs: Placement[][] = [];
  let current: Placement[] = [];
  for (const placement of sorted) {
    const previous = current.at(-1);
    if (
      previous &&
      previous.dayDefinitionId === placement.dayDefinitionId &&
      (periodIndex.get(placement.periodId) ?? -99) ===
        (periodIndex.get(previous.periodId) ?? -100) + 1
    ) {
      current.push(placement);
    } else {
      if (current.length > 0) {
        runs.push(current);
      }
      current = [placement];
    }
  }
  if (current.length > 0) {
    runs.push(current);
  }
  return runs;
}

/** Placement ids of the consecutive run that contains `placementId`. */
export function blockPlacementIds(
  model: TimetableModel,
  placementId: Id
): Id[] {
  const placement = model.placements.find((row) => row.id === placementId);
  if (!placement?.requirementId) {
    return placement ? [placement.id] : [];
  }
  const run = requirementRuns(model, placement.requirementId).find((rows) =>
    rows.some((row) => row.id === placementId)
  );
  return run ? run.map((row) => row.id) : [placementId];
}

/**
 * Block lengths still missing for a requirement, longest first. Placed runs
 * consume whole blocks; a run that cannot be matched (malformed data) eats
 * periods from the largest blocks. Excluded placements count as unplaced.
 */
export function remainingBlockLengths(
  model: TimetableModel,
  requirement: Requirement,
  excludedIds: ReadonlySet<Id> = new Set()
): number[] {
  const remaining = [...requirement.blockLengths];
  for (const run of requirementRuns(model, requirement.id)) {
    if (run.some((placement) => excludedIds.has(placement.id))) {
      continue;
    }
    const chunks = partitionBlocks(run.length, remaining);
    if (chunks) {
      for (const length of chunks) {
        const index = remaining.indexOf(length);
        if (index >= 0) {
          remaining.splice(index, 1);
        }
      }
      continue;
    }
    let left = run.length;
    const sorted = [...remaining].sort((a, b) => b - a);
    let index = 0;
    while (left > 0 && index < sorted.length) {
      const block = sorted[index];
      if (block === undefined) {
        break;
      }
      left -= block;
      const removeAt = remaining.indexOf(block);
      if (removeAt >= 0) {
        remaining.splice(removeAt, 1);
      }
      index += 1;
    }
  }
  return remaining.sort((a, b) => b - a);
}

const CANDIDATE_ID = '__candidate__';

function slotMask(model: TimetableModel, weekDefinitionId: Id): WeekMask {
  return model.weekMask.get(weekDefinitionId) ?? '11';
}

function requiresRoom(requirement: Requirement): boolean {
  return (
    requirement.allowedClassroomIds.length > 0 ||
    requirement.requiredRoomTypeId !== null ||
    requirement.minCapacity !== null
  );
}

function freeAt(
  ctx: ConstraintContext,
  cards: readonly Placement[],
  dayDefinitionId: Id,
  periodId: Id,
  mask: WeekMask,
  exclude: ReadonlySet<Id>
): boolean {
  return !cards.some(
    (card) =>
      !exclude.has(card.id) &&
      card.dayDefinitionId === dayDefinitionId &&
      card.periodId === periodId &&
      masksOverlap(ctx.weekOf(card), mask)
  );
}

function forbiddenAt(
  ctx: ConstraintContext,
  requirement: Requirement,
  dayDefinitionId: Id,
  periodId: Id,
  mask: WeekMask
): boolean {
  const scopes: [Parameters<typeof timeOffState>[1], Id][] = [];
  for (const cohortId of requirement.cohortIds) {
    scopes.push(['class', cohortId]);
  }
  for (const teacherId of requirement.teacherIds) {
    scopes.push(['teacher', teacherId]);
  }
  scopes.push(['subject', requirement.subjectId]);
  return scopes.some(
    ([scope, scopeId]) =>
      timeOffState(ctx, scope, scopeId, dayDefinitionId, periodId, mask) ===
      'forbidden'
  );
}

function withinBlock(
  model: TimetableModel,
  requirement: Requirement,
  periodNumber: number
): boolean {
  if (requirement.cohortIds.length === 0) {
    return true;
  }
  return requirement.cohortIds.every((cohortId) => {
    const block = model.educationBlock.get(cohortId);
    if (!block) {
      return true;
    }
    return periodNumber >= block.earliest && periodNumber <= block.latest;
  });
}

function suitableRooms(
  ctx: ConstraintContext,
  requirement: Requirement,
  dayDefinitionId: Id,
  periodId: Id,
  mask: WeekMask,
  exclude: ReadonlySet<Id>
): Classroom[] {
  const out: Classroom[] = [];
  for (const classroom of ctx.model.classrooms.values()) {
    if (
      requirement.allowedClassroomIds.length > 0 &&
      !requirement.allowedClassroomIds.includes(classroom.id)
    ) {
      continue;
    }
    if (
      requirement.requiredRoomTypeId !== null &&
      classroom.type_id !== requirement.requiredRoomTypeId
    ) {
      continue;
    }
    if (
      requirement.minCapacity !== null &&
      classroom.capacity !== null &&
      classroom.capacity < requirement.minCapacity
    ) {
      continue;
    }
    if (
      timeOffState(
        ctx,
        'room',
        classroom.id,
        dayDefinitionId,
        periodId,
        mask
      ) === 'forbidden'
    ) {
      continue;
    }
    if (
      !freeAt(
        ctx,
        ctx.cardsByRoom.get(classroom.id) ?? [],
        dayDefinitionId,
        periodId,
        mask,
        exclude
      )
    ) {
      continue;
    }
    out.push(classroom);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Rooms free for every period of a block starting at `startIndex`.
 * `null` means some period of the block is illegal for the requirement.
 */
function blockRooms(
  ctx: ConstraintContext,
  requirement: Requirement,
  dayDefinitionId: Id,
  startIndex: number,
  length: number,
  mask: WeekMask,
  exclude: ReadonlySet<Id>
): Classroom[] | null {
  const periods = ctx.model.periods.slice(startIndex, startIndex + length);
  if (periods.length !== length) {
    return null;
  }
  for (const period of periods) {
    if (!withinBlock(ctx.model, requirement, period.period)) {
      return null;
    }
    if (forbiddenAt(ctx, requirement, dayDefinitionId, period.id, mask)) {
      return null;
    }
    for (const teacherId of requirement.teacherIds) {
      if (
        !freeAt(
          ctx,
          ctx.cardsByTeacher.get(teacherId) ?? [],
          dayDefinitionId,
          period.id,
          mask,
          exclude
        )
      ) {
        return null;
      }
    }
    for (const cohortId of requirement.cohortIds) {
      const free = (ctx.cardsByCohort.get(cohortId) ?? []).every(
        (card) =>
          exclude.has(card.id) ||
          card.dayDefinitionId !== dayDefinitionId ||
          card.periodId !== period.id ||
          !masksOverlap(ctx.weekOf(card), mask) ||
          !studentsOverlap(ctx.model, card, requirement, cohortId)
      );
      if (!free) {
        return null;
      }
    }
  }
  const out: Classroom[] = [];
  for (const classroom of ctx.model.classrooms.values()) {
    if (
      requirement.allowedClassroomIds.length > 0 &&
      !requirement.allowedClassroomIds.includes(classroom.id)
    ) {
      continue;
    }
    if (
      requirement.requiredRoomTypeId !== null &&
      classroom.type_id !== requirement.requiredRoomTypeId
    ) {
      continue;
    }
    if (
      requirement.minCapacity !== null &&
      classroom.capacity !== null &&
      classroom.capacity < requirement.minCapacity
    ) {
      continue;
    }
    const free = periods.every(
      (period) =>
        timeOffState(
          ctx,
          'room',
          classroom.id,
          dayDefinitionId,
          period.id,
          mask
        ) !== 'forbidden' &&
        freeAt(
          ctx,
          ctx.cardsByRoom.get(classroom.id) ?? [],
          dayDefinitionId,
          period.id,
          mask,
          exclude
        )
    );
    if (free) {
      out.push(classroom);
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function legalSlots(
  model: TimetableModel,
  requirement: Requirement,
  opts?: SlotOptions
): SlotCandidate[] {
  const ctx = buildContext(model);
  const exclude = new Set<Id>(opts?.excludePlacementIds ?? []);
  const missing = remainingBlockLengths(model, requirement, exclude);
  if (missing.length === 0) {
    return [];
  }
  const length = Math.max(1, opts?.blockLength ?? missing[0] ?? 1);
  const out: SlotCandidate[] = [];
  const mask = slotMask(model, requirement.weekDefinitionId);

  for (const week of maskWeeks(mask)) {
    const weekDefinitionId = model.weekIdByMask[week];
    for (const day of model.days) {
      for (
        let startIndex = 0;
        startIndex + length <= model.periods.length;
        startIndex += 1
      ) {
        const start = model.periods[startIndex];
        if (!start) {
          continue;
        }
        const rooms = blockRooms(
          ctx,
          requirement,
          day.id,
          startIndex,
          length,
          week,
          exclude
        );
        if (rooms === null) {
          continue;
        }
        if (requiresRoom(requirement) && rooms.length === 0) {
          continue;
        }
        out.push({
          dayDefinitionId: day.id,
          periodId: start.id,
          weekDefinitionId,
          classroomIds: rooms.map((room) => room.id),
          hardViolations: 0,
          softScore: 0,
        });
        if (opts?.limit !== undefined && out.length >= opts.limit) {
          return out;
        }
      }
    }
  }
  return out;
}

export function canPlace(
  model: TimetableModel,
  candidate: SlotCandidate,
  opts?: CanPlaceOptions
): Violation[] {
  const requirementId = opts?.requirementId;
  if (!requirementId) {
    return [];
  }
  const requirement = model.requirements.get(requirementId);
  if (!requirement) {
    return [];
  }

  const exclude = new Set<Id>(opts?.excludePlacementIds ?? []);
  const placement: Placement = {
    id: CANDIDATE_ID,
    requirementId: requirement.id,
    subjectId: requirement.subjectId,
    dayDefinitionId: candidate.dayDefinitionId,
    periodId: candidate.periodId,
    weekDefinitionId: candidate.weekDefinitionId,
    cohortIds: requirement.cohortIds,
    groupIds: requirement.groupIds,
    teacherIds: requirement.teacherIds,
    classroomIds: candidate.classroomIds,
    locked: false,
  };

  const placements = [
    ...model.placements.filter((card) => !exclude.has(card.id)),
    placement,
  ];
  const next: TimetableModel = { ...model, placements };
  return evaluate(next).filter((item) => {
    if (item.code === 'unplaced' || item.code === 'overplaced') {
      return false;
    }
    if (item.placementIds.includes(CANDIDATE_ID)) {
      return true;
    }
    return (
      item.requirementId === requirement.id &&
      (item.code === 'block.broken' || item.code === 'pin.unsatisfied')
    );
  });
}

export function suggestRooms(
  model: TimetableModel,
  requirementId: Id,
  slot: SlotCandidate
): Classroom[] {
  const requirement = model.requirements.get(requirementId);
  if (!requirement) {
    return [];
  }
  const ctx = buildContext(model);
  return suitableRooms(
    ctx,
    requirement,
    slot.dayDefinitionId,
    slot.periodId,
    slotMask(model, slot.weekDefinitionId),
    new Set()
  );
}

export function placementCandidates(
  model: TimetableModel,
  slot: SlotCandidate,
  limit = 50
): Requirement[] {
  const ctx = buildContext(model);
  const slotMaskBits = slotMask(model, slot.weekDefinitionId);
  const day = model.days.find((row) => row.id === slot.dayDefinitionId);
  const startIndex = model.periods.findIndex(
    (period) => period.id === slot.periodId
  );
  if (!day || startIndex < 0) {
    return [];
  }
  const out: Requirement[] = [];

  for (const requirement of model.requirements.values()) {
    const missing = remainingBlockLengths(model, requirement);
    if (missing.length === 0) {
      continue;
    }
    const mask = slotMask(model, requirement.weekDefinitionId);
    if (!masksOverlap(mask, slotMaskBits)) {
      continue;
    }
    const rooms = blockRooms(
      ctx,
      requirement,
      slot.dayDefinitionId,
      startIndex,
      missing[0] ?? 1,
      mask,
      new Set()
    );
    if (rooms === null) {
      continue;
    }
    if (requiresRoom(requirement) && rooms.length === 0) {
      continue;
    }
    out.push(requirement);
    if (out.length >= limit) {
      break;
    }
  }

  return out.sort(
    (a, b) => b.priority - a.priority || a.id.localeCompare(b.id)
  );
}

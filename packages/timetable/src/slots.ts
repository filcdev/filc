import {
  buildContext,
  studentsOverlap,
  timeOffState,
} from './constraints/helpers';
import type { ConstraintContext } from './constraints/types';
import type { Violation } from './evaluate';
import { evaluate } from './evaluate';
import { periodsPerWeek, type TimetableModel } from './model';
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
  limit?: number;
};

export type CanPlaceOptions = {
  requirementId?: Id;
  excludePlacementIds?: readonly Id[];
};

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

export function legalSlots(
  model: TimetableModel,
  requirement: Requirement,
  opts?: SlotOptions
): SlotCandidate[] {
  const ctx = buildContext(model);
  const exclude = new Set<Id>(opts?.excludePlacementIds ?? []);
  const ownCards = ctx.cardsByRequirement.get(requirement.id) ?? [];
  for (const card of ownCards) {
    exclude.add(card.id);
  }
  const out: SlotCandidate[] = [];
  const mask = slotMask(model, requirement.weekDefinitionId);

  for (const week of maskWeeks(mask)) {
    const weekDefinitionId = model.weekIdByMask[week];
    for (const day of model.days) {
      for (const period of model.periods) {
        if (!withinBlock(model, requirement, period.period)) {
          continue;
        }
        if (forbiddenAt(ctx, requirement, day.id, period.id, week)) {
          continue;
        }
        const teachersFree = requirement.teacherIds.every((teacherId) =>
          freeAt(
            ctx,
            ctx.cardsByTeacher.get(teacherId) ?? [],
            day.id,
            period.id,
            week,
            exclude
          )
        );
        if (!teachersFree) {
          continue;
        }
        const cohortsFree = requirement.cohortIds.every((cohortId) =>
          (ctx.cardsByCohort.get(cohortId) ?? []).every(
            (card) =>
              exclude.has(card.id) ||
              card.dayDefinitionId !== day.id ||
              card.periodId !== period.id ||
              !masksOverlap(ctx.weekOf(card), week) ||
              !studentsOverlap(ctx.model, card, requirement, cohortId)
          )
        );
        if (!cohortsFree) {
          continue;
        }

        const rooms = suitableRooms(
          ctx,
          requirement,
          day.id,
          period.id,
          week,
          exclude
        );
        if (requiresRoom(requirement) && rooms.length === 0) {
          continue;
        }

        out.push({
          dayDefinitionId: day.id,
          periodId: period.id,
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
  const mask = slotMask(model, slot.weekDefinitionId);
  const periodNumber =
    model.periods.find((period) => period.id === slot.periodId)?.period ?? 0;
  const out: Requirement[] = [];

  for (const requirement of model.requirements.values()) {
    const placed = (ctx.cardsByRequirement.get(requirement.id) ?? []).length;
    if (placed >= periodsPerWeek(requirement)) {
      continue;
    }
    if (!masksOverlap(slotMask(model, requirement.weekDefinitionId), mask)) {
      continue;
    }
    if (!withinBlock(model, requirement, periodNumber)) {
      continue;
    }
    if (
      forbiddenAt(ctx, requirement, slot.dayDefinitionId, slot.periodId, mask)
    ) {
      continue;
    }
    const teachersFree = requirement.teacherIds.every((teacherId) =>
      freeAt(
        ctx,
        ctx.cardsByTeacher.get(teacherId) ?? [],
        slot.dayDefinitionId,
        slot.periodId,
        mask,
        new Set()
      )
    );
    if (!teachersFree) {
      continue;
    }
    const cohortsFree = requirement.cohortIds.every((cohortId) =>
      freeAt(
        ctx,
        ctx.cardsByCohort.get(cohortId) ?? [],
        slot.dayDefinitionId,
        slot.periodId,
        mask,
        new Set()
      )
    );
    if (!cohortsFree) {
      continue;
    }
    if (requiresRoom(requirement)) {
      const rooms = suitableRooms(
        ctx,
        requirement,
        slot.dayDefinitionId,
        slot.periodId,
        mask,
        new Set()
      );
      if (rooms.length === 0) {
        continue;
      }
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

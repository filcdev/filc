// oxlint-disable no-bitwise -- week masks and occupancy bitfields
import {
  buildContext,
  studentsOverlap,
  timeOffState,
} from '../constraints/helpers';
import {
  evaluate,
  type FitnessSummary,
  score,
  type Violation,
} from '../evaluate';
import { deriveEducationBlocks, type TimetableModel } from '../model';
import type { Id, Placement, Requirement } from '../types';
import type {
  GenerationResult,
  GeneratorOptions,
  UnplacedReason,
} from './types';

type Gene = {
  day: number;
  period: number;
  room: Id | null;
  placed: boolean;
};

type Genome = Gene[][];

type Plan = {
  requirement: Requirement;
  /** Block lengths still to generate; fixed runs are removed from this list. */
  blocks: number[];
  /** Original `blockLengths` indexes, so a key names the same block. */
  blockIndexes: number[];
  fixedCards: Placement[];
  /** Index in `blocks` that must start at the requirement's pin, if any. */
  pinBlock: number | null;
  totalPeriods: number;
};

/**
 * A pinned requirement needs one block at the pin, not every block; this
 * returns the requirement as the given block sees it.
 */
function geneRequirement(plan: Plan, block: number): Requirement {
  const requirement = plan.requirement;
  if (!requirement.pinnedDayId || !requirement.pinnedPeriodId) {
    return requirement;
  }
  if (plan.pinBlock === block) {
    return requirement;
  }
  return { ...requirement, pinnedDayId: null, pinnedPeriodId: null };
}

type CohortEntry = { mask: number; groupIds: readonly Id[] };

type Occupancy = {
  teachers: Map<Id, Map<number, number>>;
  cohorts: Map<Id, Map<number, CohortEntry[]>>;
  rooms: Map<Id, Map<number, number>>;
};

type PlacementKey = {
  plan: number;
  block: number;
};

type Candidate = {
  day: number;
  period: number;
  room: Id | null;
  cost: number;
};

type Evaluated = {
  genome: Genome;
  violations: Violation[];
  fitness: FitnessSummary;
  hard: number;
};

const INHERENT_CODES = new Set([
  'clash.teacher',
  'clash.cohort',
  'clash.room',
  'pin.unsatisfied',
  'timeOff.forbidden',
  'block.broken',
  'room.unsuitable',
  'unplaced',
  'overplaced',
  'timeOff.maybe',
]);

/** Deterministic PRNG; the only source of randomness in a run. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function maskBits(model: TimetableModel, weekDefinitionId: Id): number {
  const mask = model.weekMask.get(weekDefinitionId);
  if (mask === '10') {
    return 1;
  }
  if (mask === '01') {
    return 2;
  }
  return 3;
}

function maskString(bits: number): '10' | '01' | '11' {
  if (bits === 1) {
    return '10';
  }
  if (bits === 2) {
    return '01';
  }
  return '11';
}

function requiresRoom(requirement: Requirement): boolean {
  return (
    requirement.allowedClassroomIds.length > 0 ||
    requirement.requiredRoomTypeId !== null ||
    requirement.minCapacity !== null
  );
}

function inSubset(
  requirement: Requirement,
  options: GeneratorOptions,
  cohortsByGroup: Map<Id, Id>
): boolean {
  const { subset } = options;
  const selected =
    (subset.cohortIds?.length ?? 0) +
    (subset.teacherIds?.length ?? 0) +
    (subset.classroomIds?.length ?? 0) +
    (subset.subjectIds?.length ?? 0);
  if (selected === 0) {
    return true;
  }
  const cohortIds = new Set(subset.cohortIds ?? []);
  for (const cohortId of requirement.cohortIds) {
    if (cohortIds.has(cohortId)) {
      return true;
    }
  }
  for (const groupId of requirement.groupIds) {
    const cohortId = cohortsByGroup.get(groupId);
    if (cohortId && cohortIds.has(cohortId)) {
      return true;
    }
  }
  const teacherIds = new Set(subset.teacherIds ?? []);
  if (requirement.teacherIds.some((id) => teacherIds.has(id))) {
    return true;
  }
  const classroomIds = new Set(subset.classroomIds ?? []);
  if (requirement.allowedClassroomIds.some((id) => classroomIds.has(id))) {
    return true;
  }
  const subjectIds = new Set(subset.subjectIds ?? []);
  return subjectIds.has(requirement.subjectId);
}

function codeIsInherent(code: string): boolean {
  return INHERENT_CODES.has(code);
}

function rulesFor(
  violations: readonly Violation[],
  mode: GeneratorOptions['mode']
): Violation[] {
  return mode === 'draft'
    ? violations.filter((item) => codeIsInherent(item.code))
    : [...violations];
}

function hardCount(violations: readonly Violation[]): number {
  let count = 0;
  for (const item of violations) {
    if (item.severity === 'hard') {
      count += 1;
    }
  }
  return count;
}

function better(a: Evaluated, b: Evaluated): boolean {
  if (a.hard !== b.hard) {
    return a.hard < b.hard;
  }
  if (a.fitness.softScore !== b.fitness.softScore) {
    return a.fitness.softScore < b.fitness.softScore;
  }
  return a.fitness.fitness < b.fitness.fitness;
}

function cloneGenome(genome: Genome): Genome {
  return genome.map((blocks) => blocks.map((gene) => ({ ...gene })));
}

/** Group fixed cards into consecutive runs so they can stand in for blocks. */
function fixedRuns(
  cards: readonly Placement[],
  periodIndexById: Map<Id, number>
): number[] {
  const byDay = new Map<string, number[]>();
  for (const card of cards) {
    const period = periodIndexById.get(card.periodId);
    if (period === undefined) {
      continue;
    }
    const key = `${card.dayDefinitionId}|${card.weekDefinitionId}`;
    const list = byDay.get(key);
    if (list) {
      list.push(period);
    } else {
      byDay.set(key, [period]);
    }
  }
  const runs: number[] = [];
  for (const periods of byDay.values()) {
    const sorted = [...new Set(periods)].sort((a, b) => a - b);
    let run = 0;
    let previous: number | null = null;
    for (const period of sorted) {
      if (previous !== null && period === previous + 1) {
        run += 1;
      } else {
        if (run > 0) {
          runs.push(run);
        }
        run = 1;
      }
      previous = period;
    }
    if (run > 0) {
      runs.push(run);
    }
  }
  return runs;
}

function buildPlans(
  model: TimetableModel,
  options: GeneratorOptions,
  fixed: Map<Id, Placement>
): Plan[] {
  const cohortsByGroup = new Map<Id, Id>();
  for (const group of model.groups.values()) {
    cohortsByGroup.set(group.id, group.cohortId);
  }

  const periodIndexById = new Map(
    model.periods.map((period, index) => [period.id, index])
  );
  const fixedByRequirement = new Map<Id, Placement[]>();
  for (const card of fixed.values()) {
    if (!card.requirementId) {
      continue;
    }
    const list = fixedByRequirement.get(card.requirementId);
    if (list) {
      list.push(card);
    } else {
      fixedByRequirement.set(card.requirementId, [card]);
    }
  }

  const plans: Plan[] = [];
  for (const requirement of model.requirements.values()) {
    if (!inSubset(requirement, options, cohortsByGroup)) {
      continue;
    }
    const fixedCards = fixedByRequirement.get(requirement.id) ?? [];
    const totalPeriods = requirement.blockLengths.reduce(
      (sum, length) => sum + length,
      0
    );
    const blocks = [...requirement.blockLengths];
    const blockIndexes = blocks.map((_, index) => index);
    const runs = fixedRuns(fixedCards, periodIndexById);
    const partialRuns: number[] = [];
    for (const run of runs) {
      const index = blocks.indexOf(run);
      if (index >= 0) {
        blocks.splice(index, 1);
        blockIndexes.splice(index, 1);
      } else {
        partialRuns.push(run);
      }
    }
    // A locked card that does not line up with a whole block still consumes
    // its periods: shrink the block it sits in and generate the rest as its
    // own gene, instead of dropping every remaining period.
    for (const run of partialRuns) {
      let remaining = run;
      while (remaining > 0 && blocks.length > 0) {
        const length = blocks[0] ?? 0;
        if (length <= remaining) {
          remaining -= length;
          blocks.shift();
          blockIndexes.shift();
          continue;
        }
        blocks[0] = length - remaining;
        remaining = 0;
      }
    }
    const pinSatisfied =
      requirement.pinnedDayId !== null &&
      requirement.pinnedPeriodId !== null &&
      fixedCards.some(
        (card) =>
          card.dayDefinitionId === requirement.pinnedDayId &&
          card.periodId === requirement.pinnedPeriodId
      );
    plans.push({
      requirement,
      blocks,
      blockIndexes,
      fixedCards,
      pinBlock:
        requirement.pinnedDayId &&
        requirement.pinnedPeriodId &&
        !pinSatisfied &&
        blocks.length > 0
          ? 0
          : null,
      totalPeriods,
    });
  }
  return plans;
}

function emptyOccupancy(): Occupancy {
  return { teachers: new Map(), cohorts: new Map(), rooms: new Map() };
}

function slotIndex(model: TimetableModel, day: number, period: number): number {
  return day * model.periods.length + period;
}

function addSlot(
  map: Map<Id, Map<number, number>>,
  id: Id,
  slot: number,
  mask: number
): void {
  let slots = map.get(id);
  if (!slots) {
    slots = new Map();
    map.set(id, slots);
  }
  slots.set(slot, (slots.get(slot) ?? 0) | mask);
}

function addCohortSlot(
  occ: Occupancy,
  id: Id,
  slot: number,
  entry: CohortEntry
): void {
  let slots = occ.cohorts.get(id);
  if (!slots) {
    slots = new Map();
    occ.cohorts.set(id, slots);
  }
  const list = slots.get(slot);
  if (list) {
    list.push(entry);
  } else {
    slots.set(slot, [entry]);
  }
}

function addPlacement(
  model: TimetableModel,
  occ: Occupancy,
  card: Placement,
  dayIndexById: Map<Id, number>,
  periodIndexById: Map<Id, number>
): void {
  const day = dayIndexById.get(card.dayDefinitionId);
  const period = periodIndexById.get(card.periodId);
  if (day === undefined || period === undefined) {
    return;
  }
  const slot = slotIndex(model, day, period);
  const mask = maskBits(model, card.weekDefinitionId);
  for (const teacherId of card.teacherIds) {
    addSlot(occ.teachers, teacherId, slot, mask);
  }
  for (const roomId of card.classroomIds) {
    addSlot(occ.rooms, roomId, slot, mask);
  }
  for (const cohortId of card.cohortIds) {
    addCohortSlot(occ, cohortId, slot, {
      mask,
      groupIds: card.groupIds,
    });
  }
  for (const groupId of card.groupIds) {
    const group = model.groups.get(groupId);
    if (!group) {
      continue;
    }
    addCohortSlot(occ, group.cohortId, slot, {
      mask,
      groupIds: card.groupIds,
    });
  }
}

function cohortIdsOf(requirement: Requirement, model: TimetableModel): Id[] {
  const ids = new Set<Id>(requirement.cohortIds);
  for (const groupId of requirement.groupIds) {
    const group = model.groups.get(groupId);
    if (group) {
      ids.add(group.cohortId);
    }
  }
  return [...ids];
}

type StaticClassroom = {
  id: Id;
  buildingId: Id;
  typeId: Id | null;
  capacity: number | null;
};

type Static = {
  model: TimetableModel;
  ctx: ReturnType<typeof buildContext>;
  dayIndexById: Map<Id, number>;
  periodIndexById: Map<Id, number>;
  periodsPerDay: number;
  classrooms: readonly StaticClassroom[];
  requirementCohorts: Map<Id, readonly Id[]>;
  eligibleRooms: Map<Id, readonly StaticClassroom[]>;
};

function buildStatic(model: TimetableModel): Static {
  const classrooms: StaticClassroom[] = [...model.classrooms.values()].map(
    (room) => ({
      id: room.id,
      buildingId: room.building_id,
      typeId: room.type_id,
      capacity: room.capacity,
    })
  );
  const requirementCohorts = new Map<Id, readonly Id[]>();
  const eligibleRooms = new Map<Id, readonly StaticClassroom[]>();
  for (const requirement of model.requirements.values()) {
    requirementCohorts.set(requirement.id, cohortIdsOf(requirement, model));
    eligibleRooms.set(
      requirement.id,
      classrooms.filter(
        (room) =>
          (requirement.allowedClassroomIds.length === 0 ||
            requirement.allowedClassroomIds.includes(room.id)) &&
          (requirement.requiredRoomTypeId === null ||
            room.typeId === requirement.requiredRoomTypeId) &&
          (requirement.minCapacity === null ||
            room.capacity === null ||
            room.capacity >= requirement.minCapacity)
      )
    );
  }
  return {
    model,
    ctx: buildContext(model),
    dayIndexById: new Map(model.days.map((day, index) => [day.id, index])),
    periodIndexById: new Map(
      model.periods.map((period, index) => [period.id, index])
    ),
    periodsPerDay: model.periods.length,
    classrooms,
    requirementCohorts,
    eligibleRooms,
  };
}

function cohortsOf(
  staticData: Static,
  requirement: Requirement
): readonly Id[] {
  return (
    staticData.requirementCohorts.get(requirement.id) ??
    cohortIdsOf(requirement, staticData.model)
  );
}

function occupancyFromFixed(
  staticData: Static,
  fixed: Iterable<Placement>
): Occupancy {
  const occ = emptyOccupancy();
  for (const card of fixed) {
    addPlacement(
      staticData.model,
      occ,
      card,
      staticData.dayIndexById,
      staticData.periodIndexById
    );
  }
  return occ;
}

function periodRule(
  staticData: Static,
  requirement: Requirement,
  dayId: Id,
  periodId: Id,
  mask: '10' | '01' | '11'
): boolean {
  if (staticData.ctx.timeOffBySlot.size === 0) {
    return true;
  }
  for (const cohortId of requirement.cohortIds) {
    if (
      timeOffState(staticData.ctx, 'class', cohortId, dayId, periodId, mask) ===
      'forbidden'
    ) {
      return false;
    }
  }
  for (const teacherId of requirement.teacherIds) {
    if (
      timeOffState(
        staticData.ctx,
        'teacher',
        teacherId,
        dayId,
        periodId,
        mask
      ) === 'forbidden'
    ) {
      return false;
    }
  }
  return (
    timeOffState(
      staticData.ctx,
      'subject',
      requirement.subjectId,
      dayId,
      periodId,
      mask
    ) !== 'forbidden'
  );
}

function blockFits(
  staticData: Static,
  requirement: Requirement,
  start: number,
  length: number
): boolean {
  if (start < 0 || start + length > staticData.periodsPerDay) {
    return false;
  }
  const lastPeriod = start + length - 1;
  for (const cohortId of requirement.cohortIds) {
    const block = staticData.model.educationBlock.get(cohortId);
    if (!block) {
      continue;
    }
    for (let index = start; index <= lastPeriod; index += 1) {
      const period = staticData.model.periods[index];
      if (!period) {
        return false;
      }
      if (period.period < block.earliest || period.period > block.latest) {
        return false;
      }
    }
  }
  return true;
}

function addedWindowsForSlots(
  slots: Map<number, number> | undefined,
  day: number,
  mask: number,
  periodsPerDay: number,
  start: number,
  length: number
): number {
  if (!slots) {
    return 0;
  }
  const base = day * periodsPerDay;
  let previousBefore = -1;
  let previousAfter = -1;
  let before = 0;
  let after = 0;
  for (let period = 0; period < periodsPerDay; period += 1) {
    const occupied = ((slots.get(base + period) ?? 0) & mask) !== 0;
    const added = period >= start && period < start + length;
    if (occupied) {
      if (previousBefore >= 0) {
        before += period - previousBefore - 1;
      }
      previousBefore = period;
    }
    if (occupied || added) {
      if (previousAfter >= 0) {
        after += period - previousAfter - 1;
      }
      previousAfter = period;
    }
  }
  return after - before;
}

function addedWindowsForCohort(
  slots: Map<number, CohortEntry[]> | undefined,
  day: number,
  mask: number,
  periodsPerDay: number,
  start: number,
  length: number
): number {
  if (!slots) {
    return 0;
  }
  const base = day * periodsPerDay;
  let previousBefore = -1;
  let previousAfter = -1;
  let before = 0;
  let after = 0;
  for (let period = 0; period < periodsPerDay; period += 1) {
    const entries = slots.get(base + period);
    const occupied =
      entries?.some((entry) => (entry.mask & mask) !== 0) ?? false;
    const added = period >= start && period < start + length;
    if (occupied) {
      if (previousBefore >= 0) {
        before += period - previousBefore - 1;
      }
      previousBefore = period;
    }
    if (occupied || added) {
      if (previousAfter >= 0) {
        after += period - previousAfter - 1;
      }
      previousAfter = period;
    }
  }
  return after - before;
}

/** Best room (or null) for one block at one start, or null when impossible. */
function roomForBlock(
  staticData: Static,
  requirement: Requirement,
  occ: Occupancy,
  day: number,
  period: number,
  length: number,
  mask: number
): { room: Id | null; cost: number } | null {
  if (!requiresRoom(requirement)) {
    return { room: null, cost: 0 };
  }
  const rooms =
    staticData.eligibleRooms.get(requirement.id) ??
    staticData.classrooms.filter(
      (room) =>
        (requirement.allowedClassroomIds.length === 0 ||
          requirement.allowedClassroomIds.includes(room.id)) &&
        (requirement.requiredRoomTypeId === null ||
          room.typeId === requirement.requiredRoomTypeId) &&
        (requirement.minCapacity === null ||
          room.capacity === null ||
          room.capacity >= requirement.minCapacity)
    );
  const dayId = staticData.model.days[day]?.id;
  if (!dayId) {
    return null;
  }
  const hasTimeOff = staticData.ctx.timeOffBySlot.size > 0;
  const maskText = maskString(mask);
  const base = day * staticData.periodsPerDay;
  let best: { room: Id; cost: number } | null = null;
  for (const room of rooms) {
    let fits = true;
    const slots = occ.rooms.get(room.id);
    for (let offset = 0; offset < length; offset += 1) {
      const slotPeriod = period + offset;
      const periodId = staticData.model.periods[slotPeriod]?.id;
      if (!periodId) {
        fits = false;
        break;
      }
      if (
        hasTimeOff &&
        timeOffState(
          staticData.ctx,
          'room',
          room.id,
          dayId,
          periodId,
          maskText
        ) === 'forbidden'
      ) {
        fits = false;
        break;
      }
      if (((slots?.get(base + slotPeriod) ?? 0) & mask) !== 0) {
        fits = false;
        break;
      }
    }
    if (!fits) {
      continue;
    }
    const home = requirement.cohortIds.some((cohortId) =>
      staticData.model.cohorts.get(cohortId)?.classroomIds.includes(room.id)
    );
    const cost = home ? 0 : 2;
    if (
      !best ||
      cost < best.cost ||
      (cost === best.cost && room.id < best.room)
    ) {
      best = { room: room.id, cost };
    }
  }
  return best;
}

function startCost(
  staticData: Static,
  requirement: Requirement,
  occ: Occupancy,
  day: number,
  start: number,
  length: number,
  mask: number,
  roomCost: number
): number {
  let cost = roomCost;
  let teacherWindows = 0;
  for (const teacherId of requirement.teacherIds) {
    teacherWindows += addedWindowsForSlots(
      occ.teachers.get(teacherId),
      day,
      mask,
      staticData.periodsPerDay,
      start,
      length
    );
  }
  let cohortWindows = 0;
  for (const cohortId of cohortsOf(staticData, requirement)) {
    cohortWindows += addedWindowsForCohort(
      occ.cohorts.get(cohortId),
      day,
      mask,
      staticData.periodsPerDay,
      start,
      length
    );
  }
  cost += 5 * teacherWindows + 5 * cohortWindows;
  cost += start * 0.01;
  return cost;
}

function startLegal(
  staticData: Static,
  requirement: Requirement,
  occ: Occupancy,
  day: number,
  start: number,
  length: number,
  mask: number,
  blocked: ReadonlySet<number>
): boolean {
  if (!blockFits(staticData, requirement, start, length)) {
    return false;
  }
  if (requirement.pinnedDayId && requirement.pinnedPeriodId) {
    if (staticData.model.days[day]?.id !== requirement.pinnedDayId) {
      return false;
    }
    if (staticData.model.periods[start]?.id !== requirement.pinnedPeriodId) {
      return false;
    }
  }
  const model = staticData.model;
  const maskText = maskString(mask);
  const hasTimeOff = staticData.ctx.timeOffBySlot.size > 0;
  const cohorts = cohortsOf(staticData, requirement);
  for (let offset = 0; offset < length; offset += 1) {
    const period = start + offset;
    const slot = day * staticData.periodsPerDay + period;
    if (blocked.has(slot)) {
      return false;
    }
    const periodRow = model.periods[period];
    const dayRow = model.days[day];
    if (!periodRow || !dayRow) {
      return false;
    }
    if (
      hasTimeOff &&
      !periodRule(staticData, requirement, dayRow.id, periodRow.id, maskText)
    ) {
      return false;
    }
    for (const teacherId of requirement.teacherIds) {
      const busy = occ.teachers.get(teacherId)?.get(slot) ?? 0;
      if ((busy & mask) !== 0) {
        return false;
      }
    }
    for (const cohortId of cohorts) {
      const entries = occ.cohorts.get(cohortId)?.get(slot);
      if (!entries) {
        continue;
      }
      for (const entry of entries) {
        if (
          (entry.mask & mask) !== 0 &&
          studentsOverlap(
            model,
            { groupIds: requirement.groupIds },
            { groupIds: entry.groupIds },
            cohortId
          )
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

function candidateAt(
  staticData: Static,
  requirement: Requirement,
  occ: Occupancy,
  day: number,
  start: number,
  length: number,
  mask: number,
  blocked: ReadonlySet<number>
): Candidate | null {
  if (
    !startLegal(staticData, requirement, occ, day, start, length, mask, blocked)
  ) {
    return null;
  }
  const room = roomForBlock(
    staticData,
    requirement,
    occ,
    day,
    start,
    length,
    mask
  );
  if (!room) {
    return null;
  }
  return {
    day,
    period: start,
    room: room.room,
    cost: startCost(
      staticData,
      requirement,
      occ,
      day,
      start,
      length,
      mask,
      room.cost
    ),
  };
}

function bestCandidate(
  staticData: Static,
  requirement: Requirement,
  occ: Occupancy,
  length: number,
  mask: number,
  blocked: ReadonlySet<number>
): Candidate | null {
  let best: Candidate | null = null;
  for (let day = 0; day < staticData.model.days.length; day += 1) {
    for (
      let start = 0;
      start + length <= staticData.periodsPerDay;
      start += 1
    ) {
      const candidate = candidateAt(
        staticData,
        requirement,
        occ,
        day,
        start,
        length,
        mask,
        blocked
      );
      if (!candidate) {
        continue;
      }
      if (
        !best ||
        candidate.cost < best.cost ||
        (candidate.cost === best.cost &&
          (candidate.day < best.day ||
            (candidate.day === best.day && candidate.period < best.period) ||
            (candidate.day === best.day &&
              candidate.period === best.period &&
              (candidate.room ?? '') < (best.room ?? ''))))
      ) {
        best = candidate;
      }
    }
  }
  return best;
}

function candidateCount(
  staticData: Static,
  requirement: Requirement,
  occ: Occupancy,
  length: number,
  mask: number
): number {
  let count = 0;
  for (let day = 0; day < staticData.model.days.length; day += 1) {
    for (
      let start = 0;
      start + length <= staticData.periodsPerDay;
      start += 1
    ) {
      if (
        startLegal(
          staticData,
          requirement,
          occ,
          day,
          start,
          length,
          mask,
          new Set()
        ) &&
        roomForBlock(staticData, requirement, occ, day, start, length, mask)
      ) {
        count += 1;
      }
    }
  }
  return count;
}

function addGene(
  staticData: Static,
  occ: Occupancy,
  plan: Plan,
  length: number,
  candidate: Candidate
): void {
  const mask = maskBits(staticData.model, plan.requirement.weekDefinitionId);
  for (let offset = 0; offset < length; offset += 1) {
    const slot = slotIndex(
      staticData.model,
      candidate.day,
      candidate.period + offset
    );
    for (const teacherId of plan.requirement.teacherIds) {
      addSlot(occ.teachers, teacherId, slot, mask);
    }
    if (candidate.room) {
      addSlot(occ.rooms, candidate.room, slot, mask);
    }
    for (const cohortId of cohortsOf(staticData, plan.requirement)) {
      addCohortSlot(occ, cohortId, slot, {
        mask,
        groupIds: plan.requirement.groupIds,
      });
    }
  }
}

function greedy(
  staticData: Static,
  plans: Plan[],
  occ: Occupancy,
  deadline: number,
  now: () => number
): Genome {
  const genome: Genome = plans.map((plan) =>
    plan.blocks.map(() => ({ day: 0, period: 0, room: null, placed: false }))
  );
  const mask = (plan: Plan): number =>
    maskBits(staticData.model, plan.requirement.weekDefinitionId);
  const loadByTeacher = new Map<Id, number>();
  for (const plan of plans) {
    const load = plan.totalPeriods;
    for (const teacherId of plan.requirement.teacherIds) {
      loadByTeacher.set(teacherId, (loadByTeacher.get(teacherId) ?? 0) + load);
    }
  }
  const legalCounts = new Map<number, number>();
  for (let index = 0; index < plans.length; index += 1) {
    const plan = plans[index];
    if (!plan) {
      continue;
    }
    const length = Math.max(...plan.blocks, 0);
    legalCounts.set(
      index,
      length === 0
        ? 0
        : candidateCount(
            staticData,
            geneRequirement(plan, plan.blocks.indexOf(length)),
            occ,
            length,
            mask(plan)
          )
    );
  }
  const order = plans
    .map((_, index) => index)
    .sort((a, b) => {
      const pa = plans[a];
      const pb = plans[b];
      if (!pa || !pb) {
        return 0;
      }
      const maxA = Math.max(...pa.blocks, 0);
      const maxB = Math.max(...pb.blocks, 0);
      if (maxA !== maxB) {
        return maxB - maxA;
      }
      const countA = legalCounts.get(a) ?? 0;
      const countB = legalCounts.get(b) ?? 0;
      if (countA !== countB) {
        return countA - countB;
      }
      const loadA = Math.max(
        ...pa.requirement.teacherIds.map((id) => loadByTeacher.get(id) ?? 0),
        0
      );
      const loadB = Math.max(
        ...pb.requirement.teacherIds.map((id) => loadByTeacher.get(id) ?? 0),
        0
      );
      if (loadA !== loadB) {
        return loadB - loadA;
      }
      if (pa.totalPeriods !== pb.totalPeriods) {
        return pb.totalPeriods - pa.totalPeriods;
      }
      // Break ties by input order, not id: the fixture and the database seed
      // carry different ids for the same timetable, and id order made them
      // generate differently.
      return a - b;
    });

  for (const planIndex of order) {
    if (now() >= deadline) {
      break;
    }
    const plan = plans[planIndex];
    if (!plan) {
      continue;
    }
    const blocked = new Set<number>();
    const planGenes = genome[planIndex];
    for (let block = 0; block < plan.blocks.length; block += 1) {
      const length = plan.blocks[block];
      if (length === undefined) {
        continue;
      }
      const candidate = bestCandidate(
        staticData,
        geneRequirement(plan, block),
        occ,
        length,
        mask(plan),
        blocked
      );
      const gene = planGenes?.[block];
      if (!candidate || !gene) {
        continue;
      }
      gene.day = candidate.day;
      gene.period = candidate.period;
      gene.room = candidate.room;
      gene.placed = true;
      for (let offset = 0; offset < length; offset += 1) {
        blocked.add(
          slotIndex(staticData.model, candidate.day, candidate.period + offset)
        );
      }
      addGene(staticData, occ, plan, length, candidate);
    }
  }
  return genome;
}

function geneIds(plan: Plan, block: number, length: number): Set<string> {
  const ids = new Set<string>();
  const blockIndex = plan.blockIndexes[block];
  if (blockIndex === undefined) {
    return ids;
  }
  for (let offset = 0; offset < length; offset += 1) {
    ids.add(`${plan.requirement.id}:${blockIndex}:${offset}`);
  }
  return ids;
}

function hardNamesGene(
  evaluated: Evaluated,
  ids: ReadonlySet<string>
): boolean {
  return evaluated.violations.some(
    (violation) =>
      violation.severity === 'hard' &&
      violation.placementIds.some((id) => ids.has(id))
  );
}

function repair(
  staticData: Static,
  plans: Plan[],
  genome: Genome,
  occ: Occupancy,
  rng: () => number,
  deadline: number,
  now: () => number,
  model: TimetableModel,
  fixed: readonly Placement[],
  options: GeneratorOptions
): Genome {
  const order = plans.map((_, index) => index);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    const value = order[index];
    order[index] = order[swap] ?? index;
    order[swap] = value ?? swap;
  }
  const next = cloneGenome(genome);
  for (const planIndex of order) {
    if (now() >= deadline) {
      break;
    }
    const plan = plans[planIndex];
    if (!plan) {
      continue;
    }
    const mask = maskBits(staticData.model, plan.requirement.weekDefinitionId);
    const blocked = new Set<number>();
    const genes = next[planIndex] ?? [];
    for (let block = 0; block < plan.blocks.length; block += 1) {
      const length = plan.blocks[block];
      const gene = genes[block];
      if (length === undefined || !gene) {
        continue;
      }
      const requirementForBlock = geneRequirement(plan, block);
      let candidate: Candidate | null = null;
      if (gene.placed) {
        candidate = candidateAt(
          staticData,
          requirementForBlock,
          occ,
          gene.day,
          gene.period,
          length,
          mask,
          blocked
        );
        if (!candidate) {
          candidate = bestCandidate(
            staticData,
            requirementForBlock,
            occ,
            length,
            mask,
            blocked
          );
        }
      } else {
        candidate = bestCandidate(
          staticData,
          requirementForBlock,
          occ,
          length,
          mask,
          blocked
        );
      }
      if (!candidate) {
        gene.placed = false;
        continue;
      }
      gene.day = candidate.day;
      gene.period = candidate.period;
      gene.room = candidate.room;
      gene.placed = true;
      for (let offset = 0; offset < length; offset += 1) {
        blocked.add(
          slotIndex(staticData.model, candidate.day, candidate.period + offset)
        );
      }
      addGene(staticData, occ, plan, length, candidate);
    }
  }

  // Second pass: a gene can be structurally legal and still break a strict
  // configured rule (for example subject.maxPerDay). Move it to a legal slot
  // that clears the violation, or take it off the grid.
  let evaluated = evalGenome(model, staticData, plans, next, fixed, options);
  for (const planIndex of order) {
    if (now() >= deadline) {
      break;
    }
    const plan = plans[planIndex];
    const genes = next[planIndex];
    if (!plan || !genes) {
      continue;
    }
    const mask = maskBits(staticData.model, plan.requirement.weekDefinitionId);
    for (let block = 0; block < plan.blocks.length; block += 1) {
      const length = plan.blocks[block];
      const gene = genes[block];
      if (length === undefined || !gene?.placed) {
        continue;
      }
      const ids = geneIds(plan, block, length);
      if (!hardNamesGene(evaluated, ids)) {
        continue;
      }
      const baseOcc = occupancyFromFixed(staticData, fixed);
      for (let p = 0; p < plans.length; p += 1) {
        const otherPlan = plans[p];
        const otherGenes = next[p];
        if (!otherPlan || !otherGenes) {
          continue;
        }
        for (let b = 0; b < otherPlan.blocks.length; b += 1) {
          if (p === planIndex && b === block) {
            continue;
          }
          const otherGene = otherGenes[b];
          const otherLength = otherPlan.blocks[b];
          if (!otherGene?.placed || otherLength === undefined) {
            continue;
          }
          addGene(staticData, baseOcc, otherPlan, otherLength, {
            cost: 0,
            day: otherGene.day,
            period: otherGene.period,
            room: otherGene.room,
          });
        }
      }

      gene.placed = false;
      let moved = false;
      for (
        let day = 0;
        day < staticData.model.days.length && !moved;
        day += 1
      ) {
        for (
          let start = 0;
          start + length <= staticData.periodsPerDay && !moved;
          start += 1
        ) {
          if (now() >= deadline) {
            break;
          }
          const candidate = candidateAt(
            staticData,
            geneRequirement(plan, block),
            baseOcc,
            day,
            start,
            length,
            mask,
            new Set()
          );
          if (!candidate) {
            continue;
          }
          gene.day = candidate.day;
          gene.period = candidate.period;
          gene.room = candidate.room;
          gene.placed = true;
          const candidateEval = evalGenome(
            model,
            staticData,
            plans,
            next,
            fixed,
            options
          );
          if (!hardNamesGene(candidateEval, ids)) {
            evaluated = candidateEval;
            moved = true;
          }
        }
      }
      if (!moved) {
        gene.placed = false;
        evaluated = evalGenome(model, staticData, plans, next, fixed, options);
      }
    }
  }
  return next;
}

function mutate(
  staticData: Static,
  plans: Plan[],
  genome: Genome,
  rate: number,
  occ: Occupancy,
  rng: () => number
): void {
  for (let planIndex = 0; planIndex < plans.length; planIndex += 1) {
    const plan = plans[planIndex];
    const genes = genome[planIndex];
    if (!plan || !genes) {
      continue;
    }
    for (let block = 0; block < genes.length; block += 1) {
      if (rng() >= rate) {
        continue;
      }
      const gene = genes[block];
      const length = plan.blocks[block];
      if (!gene || length === undefined) {
        continue;
      }
      const mask = maskBits(
        staticData.model,
        plan.requirement.weekDefinitionId
      );
      const op = Math.floor(rng() * 5);
      if (op === 0) {
        for (let attempt = 0; attempt < 40; attempt += 1) {
          const day = Math.floor(rng() * staticData.model.days.length);
          const start = Math.floor(
            rng() * Math.max(staticData.periodsPerDay - length + 1, 1)
          );
          const candidate = candidateAt(
            staticData,
            geneRequirement(plan, block),
            occ,
            day,
            start,
            length,
            mask,
            new Set()
          );
          if (candidate) {
            gene.day = candidate.day;
            gene.period = candidate.period;
            gene.room = candidate.room;
            gene.placed = true;
            break;
          }
        }
      } else if (op === 1 && genes.length > 1) {
        const otherIndex = Math.floor(rng() * genes.length);
        const other = genes[otherIndex];
        if (
          other &&
          otherIndex !== block &&
          block !== plan.pinBlock &&
          otherIndex !== plan.pinBlock
        ) {
          const swap = { ...gene };
          gene.day = other.day;
          gene.period = other.period;
          gene.room = other.room;
          gene.placed = other.placed;
          other.day = swap.day;
          other.period = swap.period;
          other.room = swap.room;
          other.placed = swap.placed;
        }
      } else if (op === 2 && gene.placed) {
        const room = roomForBlock(
          staticData,
          plan.requirement,
          occ,
          gene.day,
          gene.period,
          length,
          mask
        );
        if (room?.room) {
          gene.room = room.room;
        }
      } else if (op === 3) {
        gene.placed = !gene.placed;
      } else if (gene.placed) {
        const direction = rng() < 0.5 ? -1 : 1;
        const candidate = candidateAt(
          staticData,
          geneRequirement(plan, block),
          occ,
          gene.day,
          gene.period + direction,
          length,
          mask,
          new Set()
        );
        if (candidate) {
          gene.day = candidate.day;
          gene.period = candidate.period;
          gene.room = candidate.room;
        }
      }
    }
  }
}

function crossover(a: Genome, b: Genome, rng: () => number): Genome {
  return a.map((genes, planIndex) =>
    genes.map((gene, block) => {
      const source = rng() < 0.5 ? gene : (b[planIndex]?.[block] ?? gene);
      return { ...source };
    })
  );
}

function decode(
  staticData: Static,
  plans: Plan[],
  genome: Genome,
  fixed: readonly Placement[]
): {
  placements: Placement[];
  planned: GenerationResult['placements'];
  keys: Map<Id, PlacementKey>;
} {
  const placements: Placement[] = [];
  const planned: GenerationResult['placements'] = [];
  const keys = new Map<Id, PlacementKey>();
  for (let planIndex = 0; planIndex < plans.length; planIndex += 1) {
    const plan = plans[planIndex];
    const genes = genome[planIndex];
    if (!plan || !genes) {
      continue;
    }
    for (let block = 0; block < genes.length; block += 1) {
      const gene = genes[block];
      const length = plan.blocks[block];
      const blockIndex = plan.blockIndexes[block];
      if (!gene?.placed || length === undefined || blockIndex === undefined) {
        continue;
      }
      for (let offset = 0; offset < length; offset += 1) {
        const day = staticData.model.days[gene.day];
        const period = staticData.model.periods[gene.period + offset];
        if (!day || !period) {
          continue;
        }
        const key = `${plan.requirement.id}:${blockIndex}:${offset}`;
        const placement: Placement = {
          id: key,
          requirementId: plan.requirement.id,
          subjectId: plan.requirement.subjectId,
          dayDefinitionId: day.id,
          periodId: period.id,
          weekDefinitionId: plan.requirement.weekDefinitionId,
          cohortIds: plan.requirement.cohortIds,
          groupIds: plan.requirement.groupIds,
          teacherIds: plan.requirement.teacherIds,
          classroomIds: gene.room ? [gene.room] : [],
          locked: false,
        };
        placements.push(placement);
        planned.push({
          key,
          requirementId: plan.requirement.id,
          subjectId: plan.requirement.subjectId,
          dayDefinitionId: day.id,
          periodId: period.id,
          weekDefinitionId: plan.requirement.weekDefinitionId,
          cohortIds: plan.requirement.cohortIds,
          groupIds: plan.requirement.groupIds,
          teacherIds: plan.requirement.teacherIds,
          classroomIds: gene.room ? [gene.room] : [],
          locked: false,
        });
        keys.set(key, { plan: planIndex, block });
      }
    }
  }
  for (const card of fixed) {
    placements.push(card);
    planned.push({
      key: `fixed:${card.id}`,
      requirementId: card.requirementId,
      subjectId: card.subjectId,
      dayDefinitionId: card.dayDefinitionId,
      periodId: card.periodId,
      weekDefinitionId: card.weekDefinitionId,
      cohortIds: card.cohortIds,
      groupIds: card.groupIds,
      teacherIds: card.teacherIds,
      classroomIds: card.classroomIds,
      locked: card.locked,
    });
  }
  return { placements, planned, keys };
}

function evalGenome(
  model: TimetableModel,
  staticData: Static,
  plans: Plan[],
  genome: Genome,
  fixed: readonly Placement[],
  options: GeneratorOptions
): Evaluated {
  const { placements } = decode(staticData, plans, genome, fixed);
  const all = evaluate({ ...model, placements }, options.weights);
  const violations = rulesFor(all, options.mode);
  return {
    genome,
    violations,
    fitness: score(violations),
    hard: hardCount(violations),
  };
}

function tournament(
  evaluated: readonly Evaluated[],
  rng: () => number
): Evaluated {
  let best: Evaluated | null = null;
  for (let pick = 0; pick < 3; pick += 1) {
    const candidate =
      evaluated[Math.floor(rng() * Math.max(evaluated.length, 1))];
    if (!candidate) {
      continue;
    }
    if (!best || better(candidate, best)) {
      best = candidate;
    }
  }
  if (best) {
    return best;
  }
  const first = evaluated[0];
  if (!first) {
    throw new Error('tournament: empty population');
  }
  return first;
}

function localSearch(
  staticData: Static,
  plans: Plan[],
  fixed: readonly Placement[],
  model: TimetableModel,
  options: GeneratorOptions,
  start: Evaluated,
  rng: () => number,
  deadline: number,
  now: () => number
): Evaluated {
  let best = start;
  let moves = 0;
  while (moves < 2000 && now() < deadline) {
    const hard = best.violations.filter((item) => item.severity === 'hard');
    if (hard.length === 0) {
      break;
    }
    const violation = hard[Math.floor(rng() * hard.length)];
    if (!violation) {
      break;
    }
    const key = [...violation.placementIds].find((id) => /:\d+:\d+$/.test(id));
    const parsed = key?.match(/^(.*):(\d+):(\d+)$/);
    const planIndex = parsed
      ? plans.findIndex((plan) => plan.requirement.id === parsed[1])
      : -1;
    const blockIndex = parsed ? Number(parsed[2]) : -1;
    const plan = plans[planIndex];
    if (!plan) {
      break;
    }
    const block = plan.blockIndexes.indexOf(blockIndex);
    const genomeGene = best.genome[planIndex]?.[block];
    const length = plan.blocks[block];
    if (!genomeGene || length === undefined) {
      break;
    }
    const occ = occupancyFromFixed(staticData, fixed);
    for (let p = 0; p < plans.length; p += 1) {
      const other = plans[p];
      if (!other) {
        continue;
      }
      for (let b = 0; b < other.blocks.length; b += 1) {
        if (p === planIndex && b === block) {
          continue;
        }
        const otherGene = best.genome[p]?.[b];
        const otherLength = other.blocks[b];
        if (!otherGene?.placed || otherLength === undefined) {
          continue;
        }
        const mask = maskBits(
          staticData.model,
          other.requirement.weekDefinitionId
        );
        addGene(staticData, occ, other, otherLength, {
          day: otherGene.day,
          period: otherGene.period,
          room: otherGene.room,
          cost: 0,
        });
        void mask;
      }
    }
    const mask = maskBits(staticData.model, plan.requirement.weekDefinitionId);
    const original = { ...genomeGene };
    let improved = false;
    let tries = 0;
    for (
      let day = 0;
      day < staticData.model.days.length && tries < 200;
      day += 1
    ) {
      for (
        let period = 0;
        period + length <= staticData.periodsPerDay && tries < 200;
        period += 1
      ) {
        const candidate = candidateAt(
          staticData,
          geneRequirement(plan, block),
          occ,
          day,
          period,
          length,
          mask,
          new Set()
        );
        if (!candidate) {
          continue;
        }
        tries += 1;
        genomeGene.day = candidate.day;
        genomeGene.period = candidate.period;
        genomeGene.room = candidate.room;
        genomeGene.placed = true;
        const evaluated = evalGenome(
          model,
          staticData,
          plans,
          best.genome,
          fixed,
          options
        );
        if (better(evaluated, best)) {
          best = evaluated;
          improved = true;
          break;
        }
        genomeGene.day = original.day;
        genomeGene.period = original.period;
        genomeGene.room = original.room;
        genomeGene.placed = original.placed;
      }
      if (improved) {
        break;
      }
    }
    if (!improved) {
      break;
    }
    moves += 1;
  }
  return best;
}

function capTrace(
  trace: { generation: number; fitness: number }[]
): { generation: number; fitness: number }[] {
  while (trace.length > 200) {
    const thinned = trace.filter((_, index) => index % 2 === 0 || index >= 100);
    if (thinned.length === trace.length) {
      break;
    }
    trace.splice(0, trace.length, ...thinned);
  }
  return trace;
}

function unplacedReasons(
  staticData: Static,
  plans: Plan[],
  genome: Genome,
  finalPlacements: readonly Placement[],
  model: TimetableModel
): UnplacedReason[] {
  const out: UnplacedReason[] = [];
  for (let planIndex = 0; planIndex < plans.length; planIndex += 1) {
    const plan = plans[planIndex];
    const genes = genome[planIndex];
    if (!plan) {
      continue;
    }
    let placedCards = plan.fixedCards.length;
    for (let block = 0; block < plan.blocks.length; block += 1) {
      if (genes?.[block]?.placed) {
        placedCards += plan.blocks[block] ?? 0;
      }
    }
    const missing = plan.totalPeriods - placedCards;
    if (missing <= 0) {
      continue;
    }
    const occ = emptyOccupancy();
    for (const card of finalPlacements) {
      addPlacement(
        model,
        occ,
        card,
        staticData.dayIndexById,
        staticData.periodIndexById
      );
    }
    const mask = maskBits(model, plan.requirement.weekDefinitionId);
    let reason: UnplacedReason['reason'] = 'no-slot';
    if (plan.blocks.length === 0) {
      // Every period left is already fixed; a shortfall is a block problem,
      // not a missing free slot.
      out.push({
        requirementId: plan.requirement.id,
        missing,
        reason: 'block',
      });
      continue;
    }
    for (let block = 0; block < plan.blocks.length; block += 1) {
      if (genes?.[block]?.placed) {
        continue;
      }
      const length = plan.blocks[block] ?? 0;
      let anyFit = false;
      let teacherBusy = false;
      let classBusy = false;
      let roomBlocked = false;
      let timeOff = false;
      let candidateFound = false;
      for (let day = 0; day < model.days.length; day += 1) {
        for (
          let start = 0;
          start + length <= staticData.periodsPerDay;
          start += 1
        ) {
          if (!blockFits(staticData, plan.requirement, start, length)) {
            continue;
          }
          anyFit = true;
          const dayRow = model.days[day];
          const periodRows = model.periods.slice(start, start + length);
          if (!dayRow || periodRows.some((row) => !row)) {
            continue;
          }
          if (
            periodRows.some(
              (row) =>
                !periodRule(
                  staticData,
                  plan.requirement,
                  dayRow.id,
                  row.id,
                  maskString(mask)
                )
            )
          ) {
            timeOff = true;
            continue;
          }
          let staffBusy = false;
          let cohortBusy = false;
          for (const period of periodRows) {
            if (
              plan.requirement.teacherIds.some(
                (teacherId) =>
                  ((occ.teachers
                    .get(teacherId)
                    ?.get(
                      slotIndex(model, day, model.periods.indexOf(period))
                    ) ?? 0) &
                    mask) !==
                  0
              )
            ) {
              staffBusy = true;
            }
            for (const cohortId of cohortIdsOf(plan.requirement, model)) {
              const entries =
                occ.cohorts
                  .get(cohortId)
                  ?.get(slotIndex(model, day, model.periods.indexOf(period))) ??
                [];
              if (
                entries.some(
                  (entry) =>
                    (entry.mask & mask) !== 0 &&
                    studentsOverlap(
                      model,
                      { groupIds: plan.requirement.groupIds },
                      { groupIds: entry.groupIds },
                      cohortId
                    )
                )
              ) {
                cohortBusy = true;
              }
            }
          }
          teacherBusy ||= staffBusy;
          classBusy ||= cohortBusy;
          if (staffBusy || cohortBusy) {
            continue;
          }
          const room = roomForBlock(
            staticData,
            plan.requirement,
            occ,
            day,
            start,
            length,
            mask
          );
          if (!room) {
            roomBlocked = true;
            continue;
          }
          candidateFound = true;
        }
      }
      if (!anyFit) {
        reason = 'block';
        break;
      }
      if (candidateFound) {
        reason = 'no-slot';
        break;
      }
      if (teacherBusy) {
        reason = 'teacher-busy';
      } else if (classBusy) {
        reason = 'class-busy';
      } else if (roomBlocked) {
        reason = 'room';
      } else if (timeOff) {
        reason = 'time-off';
      } else {
        reason = 'block';
      }
      break;
    }
    out.push({
      requirementId: plan.requirement.id,
      missing,
      reason,
    });
  }
  return out;
}

export function generate(
  inputModel: TimetableModel,
  options: GeneratorOptions
): GenerationResult {
  const now = options.now ?? (() => performance.now());
  const t0 = now();
  const rng = mulberry32(options.seed);

  const fixedById = new Map<Id, Placement>();
  for (const card of options.fixedPlacements ?? []) {
    fixedById.set(card.id, card);
  }
  const cohortsByGroup = new Map<Id, Id>();
  for (const group of inputModel.groups.values()) {
    cohortsByGroup.set(group.id, group.cohortId);
  }
  const subsetCache = new Map<Id, boolean>();
  for (const card of inputModel.placements) {
    if (!card.requirementId) {
      fixedById.set(card.id, card);
      continue;
    }
    const requirement = inputModel.requirements.get(card.requirementId);
    if (!requirement) {
      fixedById.set(card.id, card);
      continue;
    }
    let isIn = subsetCache.get(requirement.id);
    if (isIn === undefined) {
      isIn = inSubset(requirement, options, cohortsByGroup);
      subsetCache.set(requirement.id, isIn);
    }
    if (!isIn) {
      fixedById.set(card.id, card);
    }
  }
  const fixed = [...fixedById.values()];

  // The derived education block must come from the cards that stay fixed; an
  // unlocked draft card in the subset is regenerated and must not narrow it.
  const model: TimetableModel = {
    ...inputModel,
    educationBlock: deriveEducationBlocks(
      {
        cohorts: inputModel.cohorts.values(),
        constraints: inputModel.constraints,
        days: inputModel.days,
        groups: inputModel.groups,
        periods: inputModel.periods,
        requirements: inputModel.requirements.values(),
      },
      fixed
    ),
  };
  const staticData = buildStatic(model);

  const plans = buildPlans(model, options, fixedById);
  const occ = occupancyFromFixed(staticData, fixed);

  const populationSize = Math.max(options.populationSize ?? 60, 1);
  const eliteCount = Math.max(options.eliteCount ?? 4, 0);
  const mutationRate = options.mutationRate ?? 0.02;
  const deadline = t0 + options.timeLimitMs * 0.85;
  const seedDeadline = Math.min(t0 + options.timeLimitMs * 0.2, deadline);

  const seedGenome = greedy(staticData, plans, occ, seedDeadline, now);
  let best = evalGenome(model, staticData, plans, seedGenome, fixed, options);

  const population: Genome[] = [seedGenome];
  while (population.length < populationSize) {
    if (now() > deadline) {
      break;
    }
    const child = cloneGenome(seedGenome);
    mutate(
      staticData,
      plans,
      child,
      mutationRate * 4,
      occupancyFromFixed(staticData, fixed),
      rng
    );
    population.push(
      repair(
        staticData,
        plans,
        child,
        occupancyFromFixed(staticData, fixed),
        rng,
        deadline,
        now,
        model,
        fixed,
        options
      )
    );
  }

  const trace: { generation: number; fitness: number }[] = [];
  let generations = 0;
  let stoppedBy: GenerationResult['stoppedBy'] = 'generations';

  for (
    let generation = 1;
    generation <= options.maxGenerations;
    generation += 1
  ) {
    if (options.signal?.aborted) {
      stoppedBy = 'cancel';
      break;
    }
    if (now() > deadline) {
      stoppedBy = 'time';
      break;
    }
    generations = generation;
    const evaluated = population.map((genome) =>
      evalGenome(model, staticData, plans, genome, fixed, options)
    );
    evaluated.sort((a, b) => {
      if (better(a, b)) {
        return -1;
      }
      if (better(b, a)) {
        return 1;
      }
      return 0;
    });
    const top = evaluated[0];
    if (!top) {
      break;
    }
    if (better(top, best)) {
      best = top;
    }
    if (generation % 25 === 0 && best.hard > 0) {
      best = localSearch(
        staticData,
        plans,
        fixed,
        model,
        options,
        best,
        rng,
        deadline,
        now
      );
    }
    if (generation % 10 === 0) {
      trace.push({ generation, fitness: best.fitness.fitness });
      if (options.onProgress) {
        const generationProgress =
          options.maxGenerations > 0 ? generation / options.maxGenerations : 1;
        const timeProgress =
          options.timeLimitMs > 0 ? (now() - t0) / options.timeLimitMs : 0;
        options.onProgress({
          bestFitness: best.fitness.fitness,
          generation,
          progressPercent: Math.min(
            99,
            Math.max(
              1,
              Math.floor(Math.max(generationProgress, timeProgress) * 100)
            )
          ),
        });
      }
    }

    const next: Genome[] = evaluated
      .slice(0, eliteCount)
      .map((item) => cloneGenome(item.genome));
    while (next.length < populationSize) {
      if (now() > deadline) {
        stoppedBy = 'time';
        break;
      }
      const a = tournament(evaluated, rng);
      const b = tournament(evaluated, rng);
      const child = crossover(a.genome, b.genome, rng);
      mutate(
        staticData,
        plans,
        child,
        mutationRate,
        occupancyFromFixed(staticData, fixed),
        rng
      );
      next.push(
        repair(
          staticData,
          plans,
          child,
          occupancyFromFixed(staticData, fixed),
          rng,
          deadline,
          now,
          model,
          fixed,
          options
        )
      );
    }
    if (stoppedBy === 'time') {
      break;
    }
    population.splice(0, population.length, ...next);
  }

  if (options.signal?.aborted) {
    stoppedBy = 'cancel';
  }

  const decoded = decode(staticData, plans, best.genome, fixed);
  const allViolations = evaluate(
    { ...model, placements: decoded.placements },
    options.weights
  );
  const violations = rulesFor(allViolations, options.mode);
  const fitness = score(violations);
  let total = 0;
  let placed = 0;
  for (let planIndex = 0; planIndex < plans.length; planIndex += 1) {
    const plan = plans[planIndex];
    if (!plan) {
      continue;
    }
    total += plan.totalPeriods;
    placed += plan.fixedCards.length;
    const genes = best.genome[planIndex] ?? [];
    for (let block = 0; block < plan.blocks.length; block += 1) {
      if (genes[block]?.placed) {
        placed += plan.blocks[block] ?? 0;
      }
    }
  }

  const relaxedConstraintIds = [
    ...new Set(
      violations
        .filter(
          (item) => item.constraintId !== null && item.severity === 'soft'
        )
        .map((item) => item.constraintId as Id)
    ),
  ].sort();

  return {
    placements: decoded.planned,
    violations,
    fitness,
    placed,
    total,
    relaxedConstraintIds,
    unplacedReasons: unplacedReasons(
      staticData,
      plans,
      best.genome,
      decoded.placements,
      model
    ),
    trace: capTrace(trace),
    generations,
    elapsedMs: now() - t0,
    stoppedBy,
    seed: options.seed,
  };
}

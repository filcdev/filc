import type {
  Classroom,
  ClassroomType,
  Cohort,
  Constraint,
  Day,
  Division,
  Group,
  Id,
  Period,
  Placement,
  Requirement,
  Subject,
  Teacher,
  TimeOff,
  Week,
} from './types';
import { WEEK_MASKS, type WeekMask } from './weeks';

export type ModelInput = {
  cohorts: readonly Cohort[];
  divisions: readonly Division[];
  groups: readonly Group[];
  teachers: readonly Teacher[];
  subjects: readonly Subject[];
  classrooms: readonly Classroom[];
  classroomTypes: readonly ClassroomType[];
  days: readonly Day[];
  periods: readonly Period[];
  weeks: readonly Week[];
  requirements: readonly Requirement[];
  placements: readonly Placement[];
  timeOff: readonly TimeOff[];
  constraints: readonly Constraint[];
  settings?: { longBreakMinutes?: number };
};

export type TimetableModel = {
  /** The input, with defaults filled in. */
  cohorts: Map<Id, Cohort>;
  divisions: Map<Id, Division>;
  groups: Map<Id, Group>;
  teachers: Map<Id, Teacher>;
  subjects: Map<Id, Subject>;
  classrooms: Map<Id, Classroom>;
  classroomTypes: Map<Id, ClassroomType>;
  days: readonly Day[]; // sorted, index = day index
  periods: readonly Period[]; // sorted by period number
  weeks: Map<Id, Week>;
  requirements: Map<Id, Requirement>;
  placements: readonly Placement[];
  timeOff: readonly TimeOff[];
  constraints: readonly Constraint[];
  /** The configured long-break threshold `subject.blockNotOverBreak` reads. */
  longBreakMinutes: number;
  /** Derived once: the education block for every class. */
  educationBlock: Map<
    Id,
    { earliest: number; latest: number; minPerDay: number; maxPerDay: number }
  >;
  /** `weekDefinitionId` → mask, and the three canonical ids by mask. */
  weekMask: Map<Id, WeekMask>;
  weekIdByMask: Record<WeekMask, Id>;
};

function indexById<T extends { id: Id }>(items: readonly T[]): Map<Id, T> {
  return new Map(items.map((item) => [item.id, item]));
}

/**
 * aSc exports one row per teacher for a co-taught lesson. Rows that share the
 * subject, classes, groups, slot and week and have disjoint teachers are one
 * placement; identical rows with the same teacher stay separate and clash.
 */
function mergeCoTaught(placements: readonly Placement[]): readonly Placement[] {
  const buckets = new Map<string, Placement[]>();
  for (const placement of placements) {
    if (placement.subjectId === null) {
      buckets.set(`id:${placement.id}`, [placement]);
      continue;
    }
    const key = JSON.stringify([
      placement.requirementId,
      placement.subjectId,
      [...new Set(placement.cohortIds)].sort(),
      [...new Set(placement.groupIds)].sort(),
      placement.dayDefinitionId,
      placement.periodId,
      placement.weekDefinitionId,
    ]);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.push(placement);
    } else {
      buckets.set(key, [placement]);
    }
  }

  const merged: Placement[] = [];
  for (const bucket of buckets.values()) {
    const clusters: Placement[] = [];
    for (const placement of bucket) {
      const target = clusters.find(
        (cluster) =>
          cluster.teacherIds.length > 0 &&
          placement.teacherIds.length > 0 &&
          cluster.teacherIds.every((id) => !placement.teacherIds.includes(id))
      );
      if (!target) {
        clusters.push(placement);
        continue;
      }
      const index = clusters.indexOf(target);
      clusters[index] = {
        ...target,
        classroomIds: [
          ...new Set([...target.classroomIds, ...placement.classroomIds]),
        ],
        locked: target.locked || placement.locked,
        requirementId: target.requirementId ?? placement.requirementId,
        teacherIds: [
          ...new Set([...target.teacherIds, ...placement.teacherIds]),
        ],
      };
    }
    merged.push(...clusters);
  }
  return merged;
}

export type EducationBlock = {
  earliest: number;
  latest: number;
  minPerDay: number;
  maxPerDay: number;
};

/**
 * The education block of every class, derived from placed cards unless an
 * explicit `class.educationBlock` relation overrides it. The generator calls
 * this with only its fixed cards, so an unlocked draft card does not narrow
 * the window the generator may place a regenerated class into.
 */
export function deriveEducationBlocks(
  input: {
    cohorts: Iterable<Cohort>;
    constraints: readonly Constraint[];
    days: readonly Day[];
    groups: ReadonlyMap<Id, Group>;
    periods: readonly Period[];
    requirements: Iterable<Requirement>;
  },
  placements: readonly Placement[]
): Map<Id, EducationBlock> {
  const cohorts = [...input.cohorts];
  const requirements = [...input.requirements];
  const periods = input.periods;
  const lastPeriodNumber = periods.at(-1)?.period ?? 1;
  const dayCount = Math.max(input.days.length, 1);

  const loadByCohort = new Map<Id, number>();
  for (const requirement of requirements) {
    const total = requirement.blockLengths.reduce((sum, n) => sum + n, 0);
    for (const cohortId of requirement.cohortIds) {
      loadByCohort.set(cohortId, (loadByCohort.get(cohortId) ?? 0) + total);
    }
  }

  const earliestByCohort = new Map<Id, number>();
  const latestByCohort = new Map<Id, number>();
  const periodNumberById = new Map(periods.map((p) => [p.id, p.period]));

  for (const placement of placements) {
    const period = periodNumberById.get(placement.periodId);
    if (period === undefined) {
      continue;
    }
    const cohortIds = new Set<Id>(placement.cohortIds);
    for (const groupId of placement.groupIds) {
      const group = input.groups.get(groupId);
      if (group) {
        cohortIds.add(group.cohortId);
      }
    }
    for (const cohortId of cohortIds) {
      const earliest = earliestByCohort.get(cohortId);
      const latest = latestByCohort.get(cohortId);
      if (earliest === undefined || period < earliest) {
        earliestByCohort.set(cohortId, period);
      }
      if (latest === undefined || period > latest) {
        latestByCohort.set(cohortId, period);
      }
    }
  }

  const educationBlock = new Map<Id, EducationBlock>();
  for (const cohort of cohorts) {
    const load = loadByCohort.get(cohort.id) ?? 0;
    educationBlock.set(cohort.id, {
      earliest: earliestByCohort.get(cohort.id) ?? 1,
      latest: latestByCohort.get(cohort.id) ?? lastPeriodNumber,
      minPerDay: Math.floor(load / dayCount),
      maxPerDay: Math.ceil(load / dayCount),
    });
  }

  // An explicit class.educationBlock replaces the derived values for its class.
  const numericParam = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  for (const row of input.constraints) {
    if (!row.enabled || row.kind !== 'class.educationBlock') {
      continue;
    }
    for (const cohortId of row.scopeIds) {
      if (!cohorts.some((cohort) => cohort.id === cohortId)) {
        continue;
      }
      educationBlock.set(cohortId, {
        earliest: numericParam(row.params.earliest, 1),
        latest: numericParam(row.params.latest, lastPeriodNumber),
        minPerDay: numericParam(row.params.minPerDay, 0),
        maxPerDay: numericParam(row.params.maxPerDay, lastPeriodNumber),
      });
    }
  }

  return educationBlock;
}

export function buildModel(input: ModelInput): TimetableModel {
  const inputPlacements = mergeCoTaught(input.placements);
  const cohorts = indexById(input.cohorts);
  const divisions = indexById(input.divisions);
  const groups = indexById(input.groups);
  const teachers = indexById(input.teachers);
  const subjects = indexById(input.subjects);
  const classrooms = indexById(input.classrooms);
  const classroomTypes = indexById(input.classroomTypes);
  const requirements = indexById(input.requirements);
  const weeks = indexById(input.weeks);

  const days = [...input.days].sort((a, b) => a.index - b.index);
  const periods = [...input.periods].sort((a, b) => a.period - b.period);

  const weekMask = new Map<Id, WeekMask>();
  const weekIdByMask = {} as Record<WeekMask, Id>;
  for (const week of input.weeks) {
    weekMask.set(week.id, week.mask);
    if (!(week.mask in weekIdByMask)) {
      weekIdByMask[week.mask] = week.id;
    }
  }
  for (const mask of WEEK_MASKS) {
    if (weekIdByMask[mask] === undefined) {
      throw new Error(`buildModel: no week definition for mask "${mask}"`);
    }
  }

  const educationBlock = deriveEducationBlocks(
    {
      cohorts: input.cohorts,
      constraints: input.constraints,
      days,
      groups,
      periods,
      requirements: input.requirements,
    },
    inputPlacements
  );

  return {
    cohorts,
    divisions,
    groups,
    teachers,
    subjects,
    classrooms,
    classroomTypes,
    days,
    periods,
    weeks,
    requirements,
    placements: inputPlacements,
    timeOff: input.timeOff,
    constraints: input.constraints,
    longBreakMinutes: input.settings?.longBreakMinutes ?? 15,
    educationBlock,
    weekMask,
    weekIdByMask,
  };
}

export const blocksOf = (r: Requirement): readonly number[] => r.blockLengths;

export const periodsPerWeek = (r: Requirement): number =>
  r.blockLengths.reduce((sum, n) => sum + n, 0);

export function weekMaskOf(
  model: TimetableModel,
  weekDefinitionId: Id
): WeekMask {
  const mask = model.weekMask.get(weekDefinitionId);
  if (mask === undefined) {
    throw new Error(
      `weekMaskOf: unknown week definition "${weekDefinitionId}"`
    );
  }
  return mask;
}

export function weekIdForMask(model: TimetableModel, mask: WeekMask): Id {
  return model.weekIdByMask[mask];
}

export function periodIndexOf(model: TimetableModel, periodId: Id): number {
  const index = model.periods.findIndex((period) => period.id === periodId);
  if (index < 0) {
    throw new Error(`periodIndexOf: unknown period "${periodId}"`);
  }
  return index;
}

export function dayIndexOf(model: TimetableModel, dayId: Id): number {
  const index = model.days.findIndex((day) => day.id === dayId);
  if (index < 0) {
    throw new Error(`dayIndexOf: unknown day "${dayId}"`);
  }
  return index;
}

export function periodNumberOf(model: TimetableModel, periodId: Id): number {
  const period = model.periods.find((item) => item.id === periodId);
  if (!period) {
    throw new Error(`periodNumberOf: unknown period "${periodId}"`);
  }
  return period.period;
}

/** Students a requirement serves, or null when no group has a count. */
export function capacityNeed(
  model: TimetableModel,
  r: Requirement
): number | null {
  let total = 0;
  for (const groupId of r.groupIds) {
    total += model.groups.get(groupId)?.studentCount ?? 0;
  }
  return total === 0 ? null : total;
}

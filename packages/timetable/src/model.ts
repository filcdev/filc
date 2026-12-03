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
import type { WeekMask } from './weeks';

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
  /** Derived once: the education block for every class. */
  educationBlock: Map<
    Id,
    { earliest: number; latest: number; minPerDay: number; maxPerDay: number }
  >;
  /** `weekDefinitionId` → mask, and the three canonical ids by mask. */
  weekMask: Map<Id, WeekMask>;
  weekIdByMask: Record<WeekMask, Id>;
};

export function buildModel(_input: ModelInput): TimetableModel {
  throw new Error('not implemented');
}

export const blocksOf = (_r: Requirement): readonly number[] => _r.blockLengths;

export const periodsPerWeek = (r: Requirement): number =>
  r.blockLengths.reduce((sum, n) => sum + n, 0);

export function weekMaskOf(
  _model: TimetableModel,
  _weekDefinitionId: Id
): WeekMask {
  throw new Error('not implemented');
}

export function weekIdForMask(_model: TimetableModel, _mask: WeekMask): Id {
  throw new Error('not implemented');
}

export function periodIndexOf(_model: TimetableModel, _periodId: Id): number {
  throw new Error('not implemented');
}

export function dayIndexOf(_model: TimetableModel, _dayId: Id): number {
  throw new Error('not implemented');
}

export function periodNumberOf(_model: TimetableModel, _periodId: Id): number {
  throw new Error('not implemented');
}

/** Students a requirement serves, or null when no group has a count. */
export function capacityNeed(
  _model: TimetableModel,
  _r: Requirement
): number | null {
  throw new Error('not implemented');
}

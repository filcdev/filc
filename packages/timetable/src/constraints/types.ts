import type { TimetableModel } from '../model';
import type { Constraint, Id, Placement, TimeOff } from '../types';
import type { WeekMask } from '../weeks';

export type ViolationDraft = {
  code: string;
  params: Record<string, string | number>;
  placementIds: readonly Id[];
  requirementId: Id | null;
};

/** A maximal run of consecutive periods of one requirement, day and week. */
export type Run = {
  requirementId: Id;
  dayDefinitionId: Id;
  week: WeekMask;
  periods: readonly number[];
};

export type ConstraintContext = {
  model: TimetableModel;
  /** The configured long-break threshold in minutes. */
  longBreakMinutes: number;
  cards: readonly Placement[];
  cardsByRequirement: Map<Id, Placement[]>;
  cardsByCohort: Map<Id, Placement[]>;
  cardsByTeacher: Map<Id, Placement[]>;
  cardsByRoom: Map<Id, Placement[]>;
  cardsBySubject: Map<Id, Placement[]>;
  runsByRequirement: Map<Id, Run[]>;
  timeOffBySlot: Map<string, TimeOff[]>;
  weekOf: (card: Placement) => WeekMask;
  dayIndexOf: (dayId: Id) => number;
  periodNumberOf: (periodId: Id) => number;
  dayNameOf: (dayId: Id) => string;
  subjectIdOf: (card: Placement) => Id | null;
};

export type Validator = (
  ctx: ConstraintContext,
  row: Constraint
) => ViolationDraft[];

import type { WeekMask } from './weeks';

export type Id = string;

export type Day = { id: Id; name: string; short: string; index: number };
export type Period = {
  id: Id;
  period: number;
  startTime: string;
  endTime: string;
};
export type Week = { id: Id; name: string; short: string; mask: WeekMask };

export type Cohort = {
  id: Id;
  name: string;
  short: string;
  schoolYear: number;
  /** Home rooms; empty when the class has none. */
  classroomIds: readonly Id[];
};
export type Division = { id: Id; cohortId: Id; name: string; order: number };
export type Group = {
  id: Id;
  cohortId: Id;
  divisionId: Id | null;
  name: string;
  order: number;
  entireClass: boolean;
  studentCount: number;
};
export type Teacher = {
  id: Id;
  firstName: string; // surname
  lastName: string; // given names
  short: string;
  color: string | null;
};
export type Subject = { id: Id; name: string; short: string };
export type Classroom = {
  id: Id;
  name: string;
  short: string;
  building_id: Id;
  type_id: Id | null;
  capacity: number | null;
};
export type ClassroomType = { id: Id; name: string };

export type Requirement = {
  id: Id;
  schoolYear: number;
  subjectId: Id;
  cohortIds: readonly Id[];
  groupIds: readonly Id[];
  teacherIds: readonly Id[]; // empty allowed
  blockLengths: readonly number[];
  weekDefinitionId: Id;
  allowedClassroomIds: readonly Id[];
  requiredRoomTypeId: Id | null;
  minCapacity: number | null;
  pinnedDayId: Id | null;
  pinnedPeriodId: Id | null;
  priority: number;
  notes: string | null;
};

export type Placement = {
  id: Id;
  requirementId: Id | null;
  subjectId: Id | null;
  dayDefinitionId: Id;
  periodId: Id;
  weekDefinitionId: Id;
  cohortIds: readonly Id[];
  groupIds: readonly Id[];
  teacherIds: readonly Id[];
  classroomIds: readonly Id[];
  locked: boolean;
};

export type PlannedPlacement = Omit<Placement, 'id'> & { key: string };

export type TimeOff = {
  scope: 'class' | 'teacher' | 'subject' | 'room';
  scopeId: Id;
  dayDefinitionId: Id;
  periodId: Id;
  weekDefinitionId: Id;
  state: 'maybe' | 'forbidden';
};

export const CONSTRAINT_KINDS = [
  'teacher.maxPerDay',
  'teacher.maxPerWeek',
  'teacher.maxConsecutive',
  'teacher.maxDaysPerWeek',
  'teacher.maxWindowsPerDay',
  'teacher.firstPeriodMax',
  'teacher.lastPeriodMax',
  'teacher.minFreePerPeriod',
  'class.educationBlock',
  'class.maxPerDay',
  'class.maxGapsPerDay',
  'class.groupsStartTogether',
  'class.groupsEndTogether',
  'subject.maxPerDay',
  'subject.spreadOverWeek',
  'subject.notOnConsecutiveDays',
  'subject.forbiddenDays',
  'subject.timeWindow',
  'subject.notAfterSubject',
  'subject.notSameDayAs',
  'subject.parallelWith',
  'subject.samePeriodAcrossClasses',
  'subject.blockNotOverBreak',
  'subject.maxInArea',
  'room.maxDaysPerWeek',
  'room.minCapacity',
  'building.maxPerDay',
  'building.maxTransfersPerDay',
  'lesson.forbiddenDays',
  'lesson.sameRoomPerWeek',
] as const;
export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number];

export type Constraint = {
  id: Id;
  kind: ConstraintKind;
  scopeType: 'school' | 'teacher' | 'class' | 'subject' | 'room' | 'lesson';
  scopeIds: readonly Id[];
  params: Readonly<Record<string, unknown>>;
  strict: boolean;
  enabled: boolean;
  weekDefinitionId: Id | null;
};

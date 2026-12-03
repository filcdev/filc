import type { ConstraintKind } from '../types';

export type ParamRule = {
  type: 'int' | 'string' | 'stringArray';
  min?: number;
  max?: number;
  optional?: boolean;
};

const int = (min = 0, max = Number.MAX_SAFE_INTEGER): ParamRule => ({
  type: 'int',
  min,
  max,
});
const string = (): ParamRule => ({ type: 'string' });
const stringArray = (): ParamRule => ({ type: 'stringArray' });
const optional = (rule: ParamRule): ParamRule => ({ ...rule, optional: true });

export const PARAM_RULES: Record<
  ConstraintKind,
  Readonly<Record<string, ParamRule>>
> = {
  'teacher.maxPerDay': { max: int() },
  'teacher.maxPerWeek': { max: int() },
  'teacher.maxConsecutive': { max: int() },
  'teacher.maxDaysPerWeek': { max: int() },
  'teacher.maxWindowsPerDay': { max: int() },
  'teacher.firstPeriodMax': { period: int() },
  'teacher.lastPeriodMax': { period: int() },
  'teacher.minFreePerPeriod': { min: int() },
  'class.educationBlock': {
    earliest: int(),
    latest: int(),
    minPerDay: int(),
    maxPerDay: int(),
  },
  'class.maxPerDay': { max: int() },
  'class.maxGapsPerDay': { max: int() },
  'class.groupsStartTogether': {},
  'class.groupsEndTogether': {},
  'subject.maxPerDay': { max: int(), cohortIds: optional(stringArray()) },
  'subject.spreadOverWeek': {
    minDayGap: int(),
    cohortIds: optional(stringArray()),
  },
  'subject.notOnConsecutiveDays': { cohortIds: optional(stringArray()) },
  'subject.forbiddenDays': {
    dayIds: stringArray(),
    cohortIds: optional(stringArray()),
  },
  'subject.timeWindow': {
    first: int(),
    last: int(),
    cohortIds: optional(stringArray()),
  },
  'subject.notAfterSubject': { otherSubjectId: string() },
  'subject.notSameDayAs': { otherSubjectId: string() },
  'subject.parallelWith': { otherSubjectId: string() },
  'subject.samePeriodAcrossClasses': { cohortIds: stringArray() },
  'subject.blockNotOverBreak': {},
  'subject.maxInArea': {
    dayIds: stringArray(),
    first: int(),
    last: int(),
    max: int(),
    cohortIds: optional(stringArray()),
  },
  'room.maxDaysPerWeek': { max: int() },
  'room.minCapacity': { capacity: int() },
  'building.maxPerDay': { max: int() },
  'building.maxTransfersPerDay': { max: int() },
  'lesson.forbiddenDays': { dayIds: stringArray() },
  'lesson.sameRoomPerWeek': {},
};

export const DEFAULT_WEIGHTS: Readonly<
  Record<ConstraintKind, { soft: number; strict: number }>
> = {
  'teacher.maxPerDay': { soft: 40, strict: 250_000 },
  'teacher.maxPerWeek': { soft: 40, strict: 250_000 },
  'teacher.maxConsecutive': { soft: 30, strict: 250_000 },
  'teacher.maxDaysPerWeek': { soft: 20, strict: 200_000 },
  'teacher.maxWindowsPerDay': { soft: 40, strict: 200_000 },
  'teacher.firstPeriodMax': { soft: 15, strict: 200_000 },
  'teacher.lastPeriodMax': { soft: 15, strict: 200_000 },
  'teacher.minFreePerPeriod': { soft: 30, strict: 300_000 },
  'class.educationBlock': { soft: 40, strict: 300_000 },
  'class.maxPerDay': { soft: 30, strict: 250_000 },
  'class.maxGapsPerDay': { soft: 40, strict: 200_000 },
  'class.groupsStartTogether': { soft: 25, strict: 200_000 },
  'class.groupsEndTogether': { soft: 25, strict: 200_000 },
  'subject.maxPerDay': { soft: 30, strict: 200_000 },
  'subject.spreadOverWeek': { soft: 25, strict: 150_000 },
  'subject.notOnConsecutiveDays': { soft: 20, strict: 150_000 },
  'subject.forbiddenDays': { soft: 30, strict: 250_000 },
  'subject.timeWindow': { soft: 20, strict: 200_000 },
  'subject.notAfterSubject': { soft: 20, strict: 150_000 },
  'subject.notSameDayAs': { soft: 20, strict: 150_000 },
  'subject.parallelWith': { soft: 30, strict: 250_000 },
  'subject.samePeriodAcrossClasses': { soft: 30, strict: 250_000 },
  'subject.blockNotOverBreak': { soft: 20, strict: 150_000 },
  'subject.maxInArea': { soft: 20, strict: 150_000 },
  'room.maxDaysPerWeek': { soft: 15, strict: 150_000 },
  'room.minCapacity': { soft: 20, strict: 100_000 },
  'building.maxPerDay': { soft: 20, strict: 150_000 },
  'building.maxTransfersPerDay': { soft: 20, strict: 150_000 },
  'lesson.forbiddenDays': { soft: 30, strict: 250_000 },
  'lesson.sameRoomPerWeek': { soft: 20, strict: 100_000 },
};

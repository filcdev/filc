import type { ConstraintKind } from '../types';
import { DEFAULT_WEIGHTS, PARAM_RULES, type ParamRule } from './kinds';
import type { Validator } from './types';
import { validate as buildingMaxPerDay } from './validators/building.maxPerDay';
import { validate as buildingMaxTransfersPerDay } from './validators/building.maxTransfersPerDay';
import { validate as classEducationBlock } from './validators/class.educationBlock';
import { validate as classGroupsEndTogether } from './validators/class.groupsEndTogether';
import { validate as classGroupsStartTogether } from './validators/class.groupsStartTogether';
import { validate as classMaxGapsPerDay } from './validators/class.maxGapsPerDay';
import { validate as classMaxPerDay } from './validators/class.maxPerDay';
import { validate as lessonForbiddenDays } from './validators/lesson.forbiddenDays';
import { validate as lessonSameRoomPerWeek } from './validators/lesson.sameRoomPerWeek';
import { validate as roomMaxDaysPerWeek } from './validators/room.maxDaysPerWeek';
import { validate as roomMinCapacity } from './validators/room.minCapacity';
import { validate as subjectBlockNotOverBreak } from './validators/subject.blockNotOverBreak';
import { validate as subjectForbiddenDays } from './validators/subject.forbiddenDays';
import { validate as subjectMaxInArea } from './validators/subject.maxInArea';
import { validate as subjectMaxPerDay } from './validators/subject.maxPerDay';
import { validate as subjectNotAfterSubject } from './validators/subject.notAfterSubject';
import { validate as subjectNotOnConsecutiveDays } from './validators/subject.notOnConsecutiveDays';
import { validate as subjectNotSameDayAs } from './validators/subject.notSameDayAs';
import { validate as subjectParallelWith } from './validators/subject.parallelWith';
import { validate as subjectSamePeriodAcrossClasses } from './validators/subject.samePeriodAcrossClasses';
import { validate as subjectSpreadOverWeek } from './validators/subject.spreadOverWeek';
import { validate as subjectTimeWindow } from './validators/subject.timeWindow';
import { validate as teacherFirstPeriodMax } from './validators/teacher.firstPeriodMax';
import { validate as teacherLastPeriodMax } from './validators/teacher.lastPeriodMax';
import { validate as teacherMaxConsecutive } from './validators/teacher.maxConsecutive';
import { validate as teacherMaxDaysPerWeek } from './validators/teacher.maxDaysPerWeek';
import { validate as teacherMaxPerDay } from './validators/teacher.maxPerDay';
import { validate as teacherMaxPerWeek } from './validators/teacher.maxPerWeek';
import { validate as teacherMaxWindowsPerDay } from './validators/teacher.maxWindowsPerDay';
import { validate as teacherMinFreePerPeriod } from './validators/teacher.minFreePerPeriod';

export const CONSTRAINT_REGISTRY: Readonly<Record<ConstraintKind, Validator>> =
  {
    'teacher.maxPerDay': teacherMaxPerDay,
    'teacher.maxPerWeek': teacherMaxPerWeek,
    'teacher.maxConsecutive': teacherMaxConsecutive,
    'teacher.maxDaysPerWeek': teacherMaxDaysPerWeek,
    'teacher.maxWindowsPerDay': teacherMaxWindowsPerDay,
    'teacher.firstPeriodMax': teacherFirstPeriodMax,
    'teacher.lastPeriodMax': teacherLastPeriodMax,
    'teacher.minFreePerPeriod': teacherMinFreePerPeriod,
    'class.educationBlock': classEducationBlock,
    'class.maxPerDay': classMaxPerDay,
    'class.maxGapsPerDay': classMaxGapsPerDay,
    'class.groupsStartTogether': classGroupsStartTogether,
    'class.groupsEndTogether': classGroupsEndTogether,
    'subject.maxPerDay': subjectMaxPerDay,
    'subject.spreadOverWeek': subjectSpreadOverWeek,
    'subject.notOnConsecutiveDays': subjectNotOnConsecutiveDays,
    'subject.forbiddenDays': subjectForbiddenDays,
    'subject.timeWindow': subjectTimeWindow,
    'subject.notAfterSubject': subjectNotAfterSubject,
    'subject.notSameDayAs': subjectNotSameDayAs,
    'subject.parallelWith': subjectParallelWith,
    'subject.samePeriodAcrossClasses': subjectSamePeriodAcrossClasses,
    'subject.blockNotOverBreak': subjectBlockNotOverBreak,
    'subject.maxInArea': subjectMaxInArea,
    'room.maxDaysPerWeek': roomMaxDaysPerWeek,
    'room.minCapacity': roomMinCapacity,
    'building.maxPerDay': buildingMaxPerDay,
    'building.maxTransfersPerDay': buildingMaxTransfersPerDay,
    'lesson.forbiddenDays': lessonForbiddenDays,
    'lesson.sameRoomPerWeek': lessonSameRoomPerWeek,
  };

export function weightFor(
  kind: ConstraintKind,
  strict: boolean,
  overrides?: Readonly<Record<string, number>>
): number {
  const key = strict ? `${kind}.strict` : kind;
  const override = overrides?.[key];
  if (override !== undefined) {
    return override;
  }
  return strict ? DEFAULT_WEIGHTS[kind].strict : DEFAULT_WEIGHTS[kind].soft;
}

function checkRule(
  name: string,
  rule: ParamRule,
  value: unknown
): string | null {
  if (value === undefined) {
    return rule.optional ? null : `missing parameter "${name}"`;
  }
  if (rule.type === 'string') {
    return typeof value === 'string' ? null : `"${name}" must be a string`;
  }
  if (rule.type === 'stringArray') {
    if (
      !Array.isArray(value) ||
      !value.every((item) => typeof item === 'string')
    ) {
      return `"${name}" must be an array of strings`;
    }
    return null;
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return `"${name}" must be an integer`;
  }
  if (rule.min !== undefined && value < rule.min) {
    return `"${name}" must be at least ${rule.min}`;
  }
  if (rule.max !== undefined && value > rule.max) {
    return `"${name}" must be at most ${rule.max}`;
  }
  return null;
}

/**
 * Per-kind parameter validation. The contract calls it from
 * `constraintWriteSchema`'s `superRefine`, so it returns the first problem or
 * `null`.
 */
export function validateParamsByKind(
  kind: ConstraintKind,
  params: Readonly<Record<string, unknown>>
): string | null {
  const rules = PARAM_RULES[kind];
  if (!rules) {
    return `unknown constraint kind "${kind}"`;
  }
  for (const key of Object.keys(params)) {
    if (!(key in rules)) {
      return `unknown parameter "${key}"`;
    }
  }
  for (const [name, rule] of Object.entries(rules)) {
    const issue = checkRule(name, rule, params[name]);
    if (issue) {
      return issue;
    }
  }
  return null;
}

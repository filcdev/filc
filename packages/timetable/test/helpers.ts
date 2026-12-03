import { buildModel, type ModelInput, type TimetableModel } from '../src/model';
import type {
  Classroom,
  Cohort,
  Constraint,
  Division,
  Group,
  Placement,
  Requirement,
  Subject,
  Teacher,
  TimeOff,
} from '../src/types';

export const WEEK = { a: 'week-a', b: 'week-b', all: 'week-all' } as const;
export const DAY = {
  mon: 'day-mon',
  tue: 'day-tue',
  wed: 'day-wed',
  thu: 'day-thu',
  fri: 'day-fri',
} as const;
export const PERIOD = {
  p1: 'period-1',
  p2: 'period-2',
  p3: 'period-3',
  p4: 'period-4',
  p5: 'period-5',
  p6: 'period-6',
  p7: 'period-7',
} as const;

export const COHORT = { a: 'cohort-a', b: 'cohort-b' } as const;
export const TEACHER = { one: 'teacher-1', two: 'teacher-2' } as const;
export const SUBJECT = {
  math: 'subject-math',
  physics: 'subject-physics',
} as const;
export const ROOM = { one: 'room-1', two: 'room-2' } as const;
export const GROUP = {
  whole: 'group-whole',
  one: 'group-1',
  two: 'group-2',
} as const;
export const DIVISION = { one: 'division-1', two: 'division-2' } as const;

export const DAYS = [
  { id: DAY.mon, name: 'Hétfő', short: 'H', index: 0 },
  { id: DAY.tue, name: 'Kedd', short: 'K', index: 1 },
  { id: DAY.wed, name: 'Szerda', short: 'Sze', index: 2 },
  { id: DAY.thu, name: 'Csütörtök', short: 'Cs', index: 3 },
  { id: DAY.fri, name: 'Péntek', short: 'P', index: 4 },
];

export const PERIODS = [
  { id: PERIOD.p1, period: 1, startTime: '08:00', endTime: '08:45' },
  { id: PERIOD.p2, period: 2, startTime: '08:55', endTime: '09:40' },
  { id: PERIOD.p3, period: 3, startTime: '09:50', endTime: '10:35' },
  { id: PERIOD.p4, period: 4, startTime: '10:45', endTime: '11:30' },
  { id: PERIOD.p5, period: 5, startTime: '11:40', endTime: '12:25' },
  { id: PERIOD.p6, period: 6, startTime: '12:35', endTime: '13:20' },
  { id: PERIOD.p7, period: 7, startTime: '13:30', endTime: '14:15' },
];

export const WEEKS = [
  { id: WEEK.a, name: 'A hét', short: 'A', mask: '10' as const },
  { id: WEEK.b, name: 'B hét', short: 'B', mask: '01' as const },
  { id: WEEK.all, name: 'Minden hét', short: 'M', mask: '11' as const },
];

const DEFAULT_COHORTS: Cohort[] = [
  {
    id: COHORT.a,
    name: '9.A',
    short: '9A',
    schoolYear: 2024,
    classroomIds: [ROOM.one],
  },
  {
    id: COHORT.b,
    name: '9.B',
    short: '9B',
    schoolYear: 2024,
    classroomIds: [],
  },
];

const DEFAULT_DIVISIONS: Division[] = [
  { id: DIVISION.one, cohortId: COHORT.a, name: '1. csoport', order: 1 },
  { id: DIVISION.two, cohortId: COHORT.a, name: '2. csoport', order: 2 },
];

const DEFAULT_GROUPS: Group[] = [
  {
    id: GROUP.whole,
    cohortId: COHORT.a,
    divisionId: null,
    name: '9.A',
    order: 0,
    entireClass: true,
    studentCount: 30,
  },
  {
    id: GROUP.one,
    cohortId: COHORT.a,
    divisionId: DIVISION.one,
    name: '1. csoport',
    order: 1,
    entireClass: false,
    studentCount: 15,
  },
  {
    id: GROUP.two,
    cohortId: COHORT.a,
    divisionId: DIVISION.one,
    name: '2. csoport',
    order: 2,
    entireClass: false,
    studentCount: 15,
  },
];

const DEFAULT_TEACHERS: Teacher[] = [
  {
    id: TEACHER.one,
    firstName: 'Tanár',
    lastName: 'Anna',
    short: 'TA',
    color: null,
  },
  {
    id: TEACHER.two,
    firstName: 'Mester',
    lastName: 'Béla',
    short: 'MB',
    color: null,
  },
];

const DEFAULT_SUBJECTS: Subject[] = [
  { id: SUBJECT.math, name: 'Matematika', short: 'Mat' },
  { id: SUBJECT.physics, name: 'Fizika', short: 'Fiz' },
];

const DEFAULT_CLASSROOMS: Classroom[] = [
  {
    id: ROOM.one,
    name: '101',
    short: '101',
    building_id: 'building-a',
    type_id: null,
    capacity: 30,
  },
  {
    id: ROOM.two,
    name: '201',
    short: '201',
    building_id: 'building-b',
    type_id: null,
    capacity: 20,
  },
];

export function requirement(partial: Partial<Requirement> = {}): Requirement {
  return {
    id: 'req-1',
    schoolYear: 2024,
    subjectId: SUBJECT.math,
    cohortIds: [COHORT.a],
    groupIds: [],
    teacherIds: [TEACHER.one],
    blockLengths: [1],
    weekDefinitionId: WEEK.all,
    allowedClassroomIds: [],
    requiredRoomTypeId: null,
    minCapacity: null,
    pinnedDayId: null,
    pinnedPeriodId: null,
    priority: 0,
    notes: null,
    ...partial,
  };
}

export function card(
  id: string,
  req: Requirement,
  dayDefinitionId: string,
  periodId: string,
  partial: Partial<Placement> = {}
): Placement {
  return {
    id,
    requirementId: req.id,
    subjectId: req.subjectId,
    dayDefinitionId,
    periodId,
    weekDefinitionId: req.weekDefinitionId,
    cohortIds: req.cohortIds,
    groupIds: req.groupIds,
    teacherIds: req.teacherIds,
    classroomIds: [],
    locked: false,
    ...partial,
  };
}

export function constraint(
  kind: Constraint['kind'],
  params: Record<string, unknown> = {},
  partial: Partial<Constraint> = {}
): Constraint {
  return {
    id: `constraint-${kind}`,
    kind,
    scopeType: 'school',
    scopeIds: [],
    params,
    strict: false,
    enabled: true,
    weekDefinitionId: null,
    ...partial,
  };
}

export function mini(overrides: Partial<ModelInput> = {}): TimetableModel {
  return buildModel({
    cohorts: overrides.cohorts ?? DEFAULT_COHORTS,
    divisions: overrides.divisions ?? DEFAULT_DIVISIONS,
    groups: overrides.groups ?? DEFAULT_GROUPS,
    teachers: overrides.teachers ?? DEFAULT_TEACHERS,
    subjects: overrides.subjects ?? DEFAULT_SUBJECTS,
    classrooms: overrides.classrooms ?? DEFAULT_CLASSROOMS,
    classroomTypes: overrides.classroomTypes ?? [],
    days: overrides.days ?? DAYS,
    periods: overrides.periods ?? PERIODS,
    weeks: overrides.weeks ?? WEEKS,
    requirements: overrides.requirements ?? [],
    placements: overrides.placements ?? [],
    timeOff: overrides.timeOff ?? ([] as TimeOff[]),
    constraints: overrides.constraints ?? [],
    settings: overrides.settings,
  });
}

/** A model whose cohort has a wide explicit education block. */
export function withWideBlock(
  overrides: Partial<ModelInput> = {}
): TimetableModel {
  return mini({
    ...overrides,
    constraints: [
      constraint(
        'class.educationBlock',
        { earliest: 1, latest: 7, minPerDay: 0, maxPerDay: 7 },
        { scopeType: 'class', scopeIds: [COHORT.a] }
      ),
      ...(overrides.constraints ?? []),
    ],
  });
}

import { describe, expect, test } from 'bun:test';

import { buildingRowSchema } from '@filcdev/api/domains/campus/building';
import { classroomRowSchema } from '@filcdev/api/domains/campus/classroom';
import { classroomTypeRowSchema } from '@filcdev/api/domains/campus/classroom-type';
import { constraintSchema } from '@filcdev/api/domains/timetable/constraint';
import { generationRunSchema } from '@filcdev/api/domains/timetable/generation';
import { groupResponseSchema } from '@filcdev/api/domains/timetable/groups';
import {
  dayDefinitionRowSchema,
  lessonSchema,
  weekDefinitionRefSchema,
} from '@filcdev/api/domains/timetable/lesson';
import { movedLessonRowSchema } from '@filcdev/api/domains/timetable/moved-lesson';
import { periodSelectSchema } from '@filcdev/api/domains/timetable/period';
import { placementSchema } from '@filcdev/api/domains/timetable/placement';
import {
  cohortSchema,
  divisionSchema,
  groupSchema,
  subjectSchema,
} from '@filcdev/api/domains/timetable/reference';
import { requirementSchema } from '@filcdev/api/domains/timetable/requirement';
import { substitutionRowSchema } from '@filcdev/api/domains/timetable/substitution';
import {
  publicTeacherSchema,
  teacherListItemSchema,
} from '@filcdev/api/domains/timetable/teacher';
import { timeOffSchema } from '@filcdev/api/domains/timetable/time-off';
import {
  deleteTimetablePayloadSchema,
  timetableSelectSchema,
} from '@filcdev/api/domains/timetable/timetables';
/**
 * Text ids exactly as the aSc import and the seeded full-week fixture write
 * them. The timetable tables store them in `text` columns, so every wire schema
 * has to accept them; declaring one `z.uuid()` fails here instead of at the
 * RPC output validation of a real page.
 */
const TIMETABLE_ID = 'timetable-asc-full-week';
const COHORT_ID = 'class-848779A2BAACADF3';
const GROUP_ID = 'group-1EF41F6D1BC30C11';
const TEACHER_ID = 'teacher-02943DE44907D3AB';
const SUBJECT_ID = 'subject-08420F4C6A24E94C';
const DAY_ID = 'day-1';
const PERIOD_ID = 'period-1';
const WEEK_ID = 'week-all';
const ROOM_ID = 'room-91CBABB6531DA2FE';
const BUILDING_ID = 'building-a';
const SUBSTITUTION_ID = 'substitution-1';
const MOVED_LESSON_ID = 'moved-lesson-1';
const LESSON_ID = 'placement-0';
const TERM_ID = 'term-1';
/** Ids the database owns: uuid columns (`division`, `lesson_requirement`, …). */
const DIVISION_ID = '00000000-0000-4000-8000-0000000000e1';
const REQUIREMENT_ID = '00000000-0000-4000-8000-0000000000d1';
const CONSTRAINT_ID = '00000000-0000-4000-8000-0000000000f1';
const GENERATION_ID = '00000000-0000-4000-8000-0000000000a1';

const now = new Date('2026-01-01T00:00:00Z');

const rows: Record<
  string,
  { schema: { parse: (value: unknown) => unknown }; row: unknown }
> = {
  building: {
    schema: buildingRowSchema,
    row: {
      description: '',
      id: BUILDING_ID,
      mapped: true,
      name: 'A',
      x: 0,
      y: 0,
    },
  },
  classroom: {
    schema: classroomRowSchema,
    row: {
      building_id: BUILDING_ID,
      capacity: 30,
      description: '',
      id: ROOM_ID,
      mapped: true,
      name: 'A.001',
      rotation: 0,
      short: 'A001',
      size_x: 6,
      size_y: 6,
      size_z: 3,
      storey: 0,
      type_id: null,
      x: 0,
      y: 0,
    },
  },
  classroomType: {
    schema: classroomTypeRowSchema,
    row: {
      colorhex: '#1a2b3c',
      createdAt: now,
      id: 'type-1',
      name: 'Tanóra',
      updatedAt: now,
    },
  },
  timetable: {
    schema: timetableSelectSchema,
    row: {
      createdAt: now,
      id: TIMETABLE_ID,
      name: 'asc-full-week',
      status: 'draft',
      updatedAt: now,
      validFrom: null,
      validTo: null,
      version: 0,
    },
  },
  period: {
    schema: periodSelectSchema,
    row: {
      endTime: '7:55',
      id: PERIOD_ID,
      period: 1,
      startTime: '7:10',
    },
  },
  dayDefinition: {
    schema: dayDefinitionRowSchema,
    row: {
      createdAt: now,
      days: ['1'],
      id: DAY_ID,
      name: 'Hétfő',
      short: 'Hé',
      updatedAt: now,
    },
  },
  weekDefinition: {
    schema: weekDefinitionRefSchema,
    row: { id: WEEK_ID, name: 'Minden hét', short: 'M', weeks: ['A', 'B'] },
  },
  subject: {
    schema: subjectSchema,
    row: {
      createdAt: now,
      id: SUBJECT_ID,
      name: 'Adatbázis-kezelés I.',
      short: 'Adb.I',
      updatedAt: now,
    },
  },
  teacher: {
    schema: publicTeacherSchema,
    row: {
      firstName: 'Babusa',
      id: TEACHER_ID,
      lastName: 'Tamás Gyula',
      short: 'Babusa',
    },
  },
  teacherListItem: {
    schema: teacherListItemSchema,
    row: {
      email: null,
      firstName: 'Babusa',
      id: TEACHER_ID,
      lastName: 'Tamás Gyula',
      short: 'Babusa',
      user: null,
      userId: null,
    },
  },
  cohort: {
    schema: cohortSchema,
    row: {
      classroomIds: [],
      id: COHORT_ID,
      name: '9.KNY',
      schoolYear: 2024,
      short: '9.KNY',
    },
  },
  division: {
    schema: divisionSchema,
    row: { cohortId: COHORT_ID, id: DIVISION_ID, name: 'angol', order: 1 },
  },
  group: {
    schema: groupSchema,
    row: {
      cohortId: COHORT_ID,
      divisionId: null,
      entireClass: true,
      id: GROUP_ID,
      name: 'Egész osztály',
      order: 0,
      studentCount: 0,
    },
  },
  groupResponse: {
    schema: groupResponseSchema,
    row: {
      divisionLabel: null,
      divisionTag: null,
      entireClass: true,
      id: GROUP_ID,
      name: 'Egész osztály',
      selected: false,
      studentCount: 0,
      teacherId: null,
    },
  },
  requirement: {
    schema: requirementSchema,
    row: {
      allowedClassroomIds: [],
      blockLengths: [1, 1],
      cohortIds: [COHORT_ID],
      createdAt: now,
      groupIds: [],
      id: REQUIREMENT_ID,
      minCapacity: null,
      notes: null,
      pinnedDayId: null,
      pinnedPeriodId: null,
      priority: 0,
      requiredRoomTypeId: null,
      schoolYear: 2024,
      subjectId: SUBJECT_ID,
      teacherIds: [TEACHER_ID],
      updatedAt: now,
      weekDefinitionId: WEEK_ID,
    },
  },
  lesson: {
    schema: lessonSchema,
    row: {
      classrooms: [],
      cohorts: [],
      groups: [],
      groupsIds: [GROUP_ID],
      id: LESSON_ID,
      period: null,
      periodsPerWeek: 2,
      subject: null,
      teachers: [],
      termDefinitionId: TERM_ID,
      weekDefinition: null,
      weeksDefinitionId: WEEK_ID,
    },
  },
  placement: {
    schema: placementSchema,
    row: {
      classroomIds: [ROOM_ID],
      cohortIds: [COHORT_ID],
      dayDefinitionId: DAY_ID,
      groupIds: [GROUP_ID],
      id: LESSON_ID,
      locked: false,
      periodId: PERIOD_ID,
      requirementId: REQUIREMENT_ID,
      subjectId: SUBJECT_ID,
      teacherIds: [TEACHER_ID],
      weekDefinitionId: WEEK_ID,
    },
  },
  timeOff: {
    schema: timeOffSchema,
    row: {
      dayDefinitionId: DAY_ID,
      periodId: PERIOD_ID,
      scope: 'class',
      scopeId: COHORT_ID,
      state: 'forbidden',
      weekDefinitionId: WEEK_ID,
    },
  },
  constraint: {
    schema: constraintSchema,
    row: {
      createdAt: now,
      enabled: true,
      id: CONSTRAINT_ID,
      kind: 'teacher.maxPerDay',
      note: null,
      params: { max: 6 },
      scopeIds: [TEACHER_ID],
      scopeType: 'teacher',
      strict: true,
      updatedAt: now,
      weekDefinitionId: null,
    },
  },
  generationRun: {
    schema: generationRunSchema,
    row: {
      bestFitness: null,
      complexity: 'normal',
      error: null,
      finishedAt: null,
      hardViolations: null,
      id: GENERATION_ID,
      mode: 'draft',
      placed: 0,
      progress: 0,
      // The column is `text[]`, so it stays `z.string()` even though today the
      // values happen to be constraint uuids.
      relaxedConstraintIds: [CONSTRAINT_ID],
      seed: 1,
      startedAt: null,
      status: 'queued',
      timetableId: TIMETABLE_ID,
      total: 0,
      unplacedReasons: [
        { missing: 1, reason: 'no-slot', requirementId: REQUIREMENT_ID },
      ],
      trace: [{ fitness: 1, generation: 0 }],
      violations: [],
    },
  },
  substitution: {
    schema: substitutionRowSchema,
    row: {
      comment: null,
      date: now,
      id: SUBSTITUTION_ID,
      substituter: TEACHER_ID,
    },
  },
  movedLesson: {
    schema: movedLessonRowSchema,
    row: {
      comment: null,
      date: now,
      id: MOVED_LESSON_ID,
      manualCohortIds: [COHORT_ID],
      manualSourceRoomId: ROOM_ID,
      manualSubjectId: SUBJECT_ID,
      manualTeacherIds: [TEACHER_ID],
      room: null,
      startingDay: DAY_ID,
      startingPeriod: PERIOD_ID,
    },
  },
  deleteTimetable: {
    schema: deleteTimetablePayloadSchema,
    row: { id: TIMETABLE_ID },
  },
};

describe('timetable wire ids match the text columns', () => {
  for (const [name, { schema, row }] of Object.entries(rows)) {
    test(`${name} accepts a text id`, () => {
      expect(() => schema.parse(row)).not.toThrow();
    });
  }

  test('uuid columns still reject a text id', () => {
    expect(
      divisionSchema.safeParse({
        cohortId: COHORT_ID,
        id: 'division-848779A2BAACADF3-1',
        name: 'angol',
        order: 1,
      }).success
    ).toBe(false);
    expect(
      requirementSchema.safeParse({
        ...(rows.requirement?.row as object),
        id: 'requirement-0',
      }).success
    ).toBe(false);
    expect(
      constraintSchema.safeParse({
        ...(rows.constraint?.row as object),
        id: 'constraint-1',
      }).success
    ).toBe(false);
  });
});

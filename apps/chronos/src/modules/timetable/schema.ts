import type {
  GenerationSubset,
  PlannedPlacement,
  UnplacedReason,
  Violation,
} from '@filcdev/timetable';
import { sql } from 'drizzle-orm';
import {
  bit,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  type PgColumn,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { timestamps } from '@/database/helpers';
import { user } from '@/database/schema/authentication';
import { classroom, classroomType } from '@/modules/campus/schema';

export const timetableStatus = pgEnum('timetable_status', [
  'draft',
  'published',
  'archived',
]);

export const timeOffScope = pgEnum('time_off_scope', [
  'class',
  'teacher',
  'subject',
  'room',
]);

export const timeOffState = pgEnum('time_off_state', ['maybe', 'forbidden']);

export const constraintScopeType = pgEnum('constraint_scope_type', [
  'school',
  'teacher',
  'class',
  'subject',
  'room',
  'lesson',
]);

export const generationStatus = pgEnum('generation_status', [
  'queued',
  'running',
  'done',
  'failed',
  'cancelled',
]);

export const generationMode = pgEnum('generation_mode', [
  'normal',
  'draft',
  'test',
]);

export const generationComplexity = pgEnum('generation_complexity', [
  'normal',
  'large',
  'max',
]);

// The campus owns the rooms and buildings; re-exported here so the timetable's
// own importers keep reading them from the module they belong to.
export { building, classroom, classroomType } from '@/modules/campus/schema';

export const timetable = pgTable(
  'timetable',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    status: timetableStatus('status').notNull().default('draft'),
    validFrom: date('valid_from'),
    validTo: date('valid_to'),
    /** The published timetable a draft was copied from. */
    sourceTimetableId: text('source_timetable_id'),
    /** Optimistic lock for placement saves. */
    version: integer('version').notNull().default(0),
    /** Hard edit lock: one editor at a time. Null when free. */
    editLockUserId: uuid('edit_lock_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    editLockAcquiredAt: timestamp('edit_lock_acquired_at'),
    editLockHeartbeatAt: timestamp('edit_lock_heartbeat_at'),
    ...timestamps,
  },
  (t) => [
    index('timetable_status_idx').on(t.status),
    index('timetable_source_timetable_id_idx').on(t.sourceTimetableId),
  ]
);

export const period = pgTable('period', {
  endTime: time('end_time').notNull(),
  id: text('id').primaryKey(),
  period: integer('period').notNull(),
  startTime: time('start_time').notNull(),
  ...timestamps,
});

export const dayDefinition = pgTable('day_definition', {
  // `id` first for the same left-join reason as `teacher`.
  id: text('id').primaryKey(),
  days: text('days').array(),
  name: text('name').notNull(),
  short: text('short').notNull(),
  ...timestamps,
});

// TODO: rewiew whether this column is necessary
export const weekDefinition = pgTable('week_definition', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  short: text('short').notNull(),
  weeks: text('weeks').array(),
  ...timestamps,
});

export const termDefinition = pgTable('term_definition', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  short: text('short').notNull(),
  terms: text('terms').array(),
  ...timestamps,
});

export const subject = pgTable('subject', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  short: text('short').notNull(),
  ...timestamps,
});

export const teacher = pgTable(
  'teacher',
  {
    // `id` must stay the first field: drizzle's left-join result mapper nulls a
    // whole nested object when its first selected column is NULL, so a nullable
    // column up front (e.g. `email`) would collapse real joined rows into null
    // and turn substituted lessons into "cancelled" on every client.
    id: text('id').primaryKey(),
    email: text('email'),
    /** Card colour. Null = deterministic from the id. */
    color: text('color'),
    firstName: text('first_name').notNull(),
    gender: bit({ dimensions: 1 }),
    lastName: text('last_name').notNull(),
    short: text('short').notNull(),
    userId: uuid('user_id').references((): PgColumn => user.id),
  },
  // Every "is this account a teacher" lookup — `getMyTeacher` and the
  // notification engine's per-recipient role default — filters on this column.
  (t) => [index('teacher_user_id_idx').on(t.userId)]
);

export const cohort = pgTable(
  'cohort',
  {
    // TODO: review if we need to store multiple classrooms
    classroomIds: text('classroom_ids').array(),
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    schoolYear: integer('school_year').notNull(),
    short: text('short').notNull(),
    teacherId: text('teacher_id').references(() => teacher.id),
    timetableId: text('timetable_id').references(() => timetable.id, {
      onDelete: 'set null',
    }),
    // TODO: review if school uses this
    // grade: integer('grade').notNull();
  },
  (t) => [index('cohort_school_year_idx').on(t.schoolYear)]
);

export const division = pgTable(
  'division',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cohortId: text('cohort_id')
      .notNull()
      .references(() => cohort.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Display and generation order. */
    order: integer('order').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    unique('division_cohort_name_unique').on(t.cohortId, t.name),
    index('division_cohort_id_idx').on(t.cohortId),
  ]
);

export const cohortGroup = pgTable(
  'group',
  {
    cohortId: text('cohort_id').references(() => cohort.id, {
      onDelete: 'set null',
    }),
    divisionId: uuid('division_id').references(() => division.id, {
      onDelete: 'set null',
    }),
    divisionTag: text('division_tag'),
    entireClass: boolean('entire_class').notNull(),
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    order: integer('order').notNull().default(0),
    // TODO: review if school uses this
    studentCount: integer('student_count').notNull(),
    teacherId: text('teacher_id').references(() => teacher.id),
  },
  (t) => [index('group_division_id_idx').on(t.divisionId)]
);

export const userGroup = pgTable(
  'user_group',
  {
    groupId: text('group_id')
      .notNull()
      .references(() => cohortGroup.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index('user_group_user_id_idx').on(t.userId),
    index('user_group_group_id_idx').on(t.groupId),
  ]
);

export const lessonRequirement = pgTable(
  'lesson_requirement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolYear: integer('school_year').notNull(),
    subjectId: text('subject_id')
      .notNull()
      .references(() => subject.id, { onDelete: 'cascade' }),
    cohortIds: text('cohort_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    groupIds: text('group_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** May be empty: aSc allows lessons without a teacher (shown pink). */
    teacherIds: text('teacher_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** `[2,2,1]`. The weekly load is the sum. */
    blockLengths: integer('block_lengths')
      .array()
      .notNull()
      .default(sql`'{1}'::integer[]`),
    weeksDefinitionId: text('weeks_definition_id')
      .notNull()
      .references(() => weekDefinition.id),
    /** Room rules; all empty means "any room or none". */
    allowedClassroomIds: text('allowed_classroom_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    requiredRoomTypeId: text('required_room_type_id').references(
      () => classroomType.id,
      { onDelete: 'set null' }
    ),
    minCapacity: integer('min_capacity'),
    /** Optional hard pin, both or neither. */
    pinnedDayId: text('pinned_day_id').references(() => dayDefinition.id),
    pinnedPeriodId: text('pinned_period_id').references(() => period.id),
    priority: integer('priority').notNull().default(5),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('lesson_requirement_school_year_idx').on(t.schoolYear),
    index('lesson_requirement_subject_id_idx').on(t.subjectId),
    index('lesson_requirement_cohort_ids_idx').using('gin', t.cohortIds),
    index('lesson_requirement_teacher_ids_idx').using('gin', t.teacherIds),
  ]
);

export const lesson = pgTable(
  'lesson',
  {
    classroomIds: text('classroom_ids').array(),
    dayDefinitionId: text('day_definition_id')
      .notNull()
      .references(() => dayDefinition.id),
    groupsIds: text('group_ids').array(),
    id: text('id').primaryKey(),
    locked: boolean('locked').notNull().default(false),
    periodId: text('period_id')
      .notNull()
      .references(() => period.id),
    periodsPerWeek: integer('periods_per_week').notNull(),
    requirementId: uuid('requirement_id'),
    subjectId: text('subject_id').references(() => subject.id),
    teacherIds: text('teacher_ids').array(),
    termDefinitionId: text('term_definition_id')
      // .notNull()
      .references(() => termDefinition.id),
    timetableId: text('timetable_id')
      .references(() => timetable.id, {
        onDelete: 'cascade',
      })
      .notNull(),
    weeksDefinitionId: text('weeks_definition_id')
      .notNull()
      .references(() => weekDefinition.id),
    // TODO: figure out if we need this
    // TLDR: We don't need this.
    // capacity: integer('capacity').notNull(),
  },
  (t) => [
    index('lesson_timetable_slot_idx').on(
      t.timetableId,
      t.dayDefinitionId,
      t.periodId
    ),
    index('lesson_requirement_id_idx').on(t.requirementId),
    index('lesson_teacher_ids_idx').using('gin', t.teacherIds),
    index('lesson_classroom_ids_idx').using('gin', t.classroomIds),
    index('lesson_group_ids_idx').using('gin', t.groupsIds),
  ]
);

export const cohortTimetableMtm = pgTable(
  'cohort_timetable_mtm',
  {
    cohortId: text('cohort_id')
      .notNull()
      .references(() => cohort.id, { onDelete: 'cascade' }),
    timetableId: text('timetable_id')
      .notNull()
      .references(() => timetable.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.cohortId, t.timetableId] }),
    index('cohort_timetable_mtm_timetable_id_idx').on(t.timetableId),
  ]
);

export const lessonCohortMTM = pgTable(
  'lesson_cohort_mtm',
  {
    cohortId: text('cohort_id')
      .references(() => cohort.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: text('lesson_id')
      .references(() => lesson.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lessonId, t.cohortId] }),
    index('lesson_cohort_mtm_cohort_id_idx').on(t.cohortId),
  ]
);

export const timeOff = pgTable(
  'time_off',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    scope: timeOffScope('scope').notNull(),
    scopeId: text('scope_id').notNull(),
    dayDefinitionId: text('day_definition_id')
      .notNull()
      .references(() => dayDefinition.id, { onDelete: 'cascade' }),
    periodId: text('period_id')
      .notNull()
      .references(() => period.id, { onDelete: 'cascade' }),
    weekDefinitionId: text('weeks_definition_id')
      .notNull()
      .references(() => weekDefinition.id),
    state: timeOffState('state').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('time_off_unique').on(
      t.scope,
      t.scopeId,
      t.dayDefinitionId,
      t.periodId,
      t.weekDefinitionId
    ),
    index('time_off_scope_idx').on(t.scope, t.scopeId),
  ]
);

export const timetableConstraint = pgTable(
  'timetable_constraint',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Discriminates `params`; enumerated in `@filcdev/timetable`. */
    kind: text('kind').notNull(),
    scopeType: constraintScopeType('scope_type').notNull(),
    scopeIds: text('scope_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Typed per kind; zod-validated on write and on read. */
    params: jsonb('params').$type<Record<string, unknown>>().notNull(),
    /** true = hard, false = weighted soft and reported as relaxed. */
    strict: boolean('strict').notNull().default(true),
    enabled: boolean('enabled').notNull().default(true),
    /** null = applies to both weeks. */
    weekDefinitionId: text('weeks_definition_id').references(
      () => weekDefinition.id,
      { onDelete: 'set null' }
    ),
    note: text('note'),
    ...timestamps,
  },
  (t) => [
    index('timetable_constraint_kind_idx').on(t.kind),
    index('timetable_constraint_scope_idx').on(t.scopeType, t.scopeIds),
  ]
);

export const generationRun = pgTable(
  'generation_run',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    timetableId: text('timetable_id')
      .notNull()
      .references(() => timetable.id, { onDelete: 'cascade' }),
    /** The lock holder that may apply the result. */
    userId: uuid('user_id').notNull(),
    mode: generationMode('mode').notNull(),
    complexity: generationComplexity('complexity').notNull(),
    /** M1: subset selector, e.g. cohorts/teachers/rooms/subjects. */
    subset: jsonb('subset').$type<GenerationSubset>().notNull(),
    status: generationStatus('status').notNull().default('queued'),
    progress: integer('progress').notNull().default(0),
    /** Cards placed / total cards. */
    placed: integer('placed').notNull().default(0),
    total: integer('total').notNull().default(0),
    bestFitness: doublePrecision('best_fitness'),
    hardViolations: integer('hard_violations'),
    /** Constraint ids that the result relaxes. */
    relaxedConstraintIds: text('relaxed_constraint_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Requirements the run could not place, with why. */
    unplacedReasons: jsonb('unplaced_reasons')
      .$type<UnplacedReason[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    seed: integer('seed').notNull(),
    baseVersion: integer('base_version').notNull(),
    trace: jsonb('trace').$type<{ fitness: number; generation: number }[]>(),
    result: jsonb('result').$type<PlannedPlacement[]>(),
    violations: jsonb('violations').$type<Violation[]>(),
    error: text('error'),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
    ...timestamps,
  },
  (t) => [
    index('generation_run_timetable_id_idx').on(t.timetableId, t.createdAt),
    index('generation_run_status_idx').on(t.status),
  ]
);

export const timetableSetting = pgTable('timetable_setting', {
  id: integer('id').primaryKey().default(1),
  /** A double lesson may not span a break longer than this. */
  longBreakMinutes: integer('long_break_minutes').notNull().default(15),
  /** "Late" days start here for the teacher soft constraint. */
  latePeriodThreshold: integer('late_period_threshold').notNull().default(8),
  /** Defaults applied to a teacher with no explicit limit constraint. */
  defaultTeacherMaxPerDay: integer('default_teacher_max_per_day'),
  defaultTeacherMaxPerWeek: integer('default_teacher_max_per_week'),
  ...timestamps,
});

export const substitution = pgTable('substitution', {
  comment: text('comment'),
  date: date('date', { mode: 'date' }).notNull(),
  id: text('id').primaryKey(),
  substituter: text('substituter').references(() => teacher.id), // If null, then cancelled.
});

export const substitutionLessonMTM = pgTable(
  'substitution_lesson_mtm',
  {
    lessonId: text('lesson_id')
      .references(() => lesson.id, { onDelete: 'cascade' })
      .notNull(),
    substitutionId: text('substitution_id')
      .references(() => substitution.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [primaryKey({ columns: [t.lessonId, t.substitutionId] })]
);

export const movedLesson = pgTable('moved_lesson', {
  comment: text('comment'),
  date: date('date', { mode: 'date' }).notNull(),
  id: text('id').primaryKey(),
  // A manual moved lesson is built from a subject + cohorts + teachers instead
  // of linked lessons. The cohort/teacher ids are text arrays (mirroring
  // `lesson.teacherIds`): ids are validated on write, and a cohort or teacher
  // that is later removed simply stops matching. These columns are only set
  // for manual moves; linked moves keep them empty (or a null subject).
  manualCohortIds: text('manual_cohort_ids')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  // The room a manual move starts FROM (the target is `room`). Optional — a
  // manual move may not have a known source room.
  manualSourceRoomId: text('manual_source_room_id').references(
    () => classroom.id,
    { onDelete: 'set null' }
  ),
  manualSubjectId: text('manual_subject_id').references(() => subject.id, {
    onDelete: 'set null',
  }),
  manualTeacherIds: text('manual_teacher_ids')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  room: text('room').references(() => classroom.id),
  startingDay: text('starting_day').references(() => dayDefinition.id),
  startingPeriod: text('starting_period').references(() => period.id),
});

export const movedLessonLessonMTM = pgTable(
  'moved_lesson_lesson_mtm',
  {
    lessonId: text('lesson_id')
      .references(() => lesson.id, { onDelete: 'cascade' })
      .notNull(),
    movedLessonId: text('moved_lesson_id')
      .references(() => movedLesson.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [primaryKey({ columns: [t.lessonId, t.movedLessonId] })]
);

export const timetableSchema = {
  cohort,
  cohortGroup,
  cohortTimetableMtm,
  dayDefinition,
  division,
  generationRun,
  lesson,
  lessonCohortMTM,
  lessonRequirement,
  movedLesson,
  movedLessonLessonMTM,
  period,
  subject,
  substitution,
  substitutionLessonMTM,
  teacher,
  termDefinition,
  timeOff,
  timetable,
  timetableConstraint,
  timetableSetting,
  userGroup,
  weekDefinition,
};

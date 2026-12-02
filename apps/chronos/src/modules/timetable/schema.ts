import { sql } from 'drizzle-orm';
import {
  bit,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  type PgColumn,
  pgTable,
  primaryKey,
  text,
  time,
  uuid,
} from 'drizzle-orm/pg-core';

import { timestamps } from '@/database/helpers';
import { user } from '@/database/schema/authentication';

export const timetable = pgTable('timetable', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  validFrom: date('valid_from'),
  validTo: date('valid_to'),
  ...timestamps,
});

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

// `building` and `classroom` are shared with the campus model: the Navigator
// columns they carry, and the classroom columns themselves, keep the upstream
// snake_case field names as their TypeScript property names, because selected
// rows are served to the kiosk and the 3D editor as the wire shape verbatim.

export const building = pgTable('building', {
  description: text('description').notNull().default(''),
  id: text('id').primaryKey(),
  /** Whether the campus has placed this building on the map. */
  mapped: boolean('mapped').notNull().default(false),
  name: text('name').notNull(),
  x: doublePrecision('x').notNull().default(0),
  y: doublePrecision('y').notNull().default(0),
});

/** A classroom category; `colorhex` is the fill colour used in the 3D views. */
export const classroomType = pgTable('classroom_type', {
  colorhex: text('colorhex').notNull(),
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ...timestamps,
});

/**
 * A room on a storey of a building. Geometry is `doublePrecision` because the
 * 3D editor allows free rotation and free resizing; `type_id` and `capacity`
 * are nullable because the timetable import creates rooms before anyone has
 * placed them, and only placed rooms (`mapped`) reach the campus graph.
 */
export const classroom = pgTable(
  'classroom',
  {
    building_id: text('building_id')
      .notNull()
      .references(() => building.id),
    capacity: integer('capacity'),
    description: text('description').notNull().default(''),
    id: text('id').primaryKey(),
    mapped: boolean('mapped').notNull().default(false),
    name: text('name').notNull(),
    rotation: doublePrecision('rotation').notNull().default(0),
    short: text('short').notNull().default(''),
    size_x: doublePrecision('size_x').notNull().default(6),
    size_y: doublePrecision('size_y').notNull().default(6),
    size_z: doublePrecision('size_z').notNull().default(3),
    storey: integer('storey').notNull().default(0),
    type_id: text('type_id').references(() => classroomType.id, {
      onDelete: 'restrict',
    }),
    x: doublePrecision('x').notNull().default(0),
    y: doublePrecision('y').notNull().default(0),
  },
  (t) => [
    index('classroom_building_id_idx').on(t.building_id),
    index('classroom_type_id_idx').on(t.type_id),
  ]
);

export const cohort = pgTable('cohort', {
  // TODO: review if we need to store multiple classrooms
  classroomIds: text('classroom_ids').array(),
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  short: text('short').notNull(),
  teacherId: text('teacher_id').references(() => teacher.id),
  timetableId: text('timetable_id').references(() => timetable.id, {
    onDelete: 'set null',
  }),
  // TODO: review if school uses this
  // grade: integer('grade').notNull();
});

export const cohortGroup = pgTable('group', {
  cohortId: text('cohort_id').references(() => cohort.id, {
    onDelete: 'set null',
  }),
  divisionTag: text('division_tag'),
  entireClass: boolean('entire_class').notNull(),
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // TODO: review if school uses this
  studentCount: integer('student_count').notNull(),
  teacherId: text('teacher_id').references(() => teacher.id),
});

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

export const lesson = pgTable(
  'lesson',
  {
    classroomIds: text('classroom_ids').array(),
    dayDefinitionId: text('day_definition_id')
      .notNull()
      .references(() => dayDefinition.id),
    groupsIds: text('group_ids').array(),
    id: text('id').primaryKey(),
    // `import` rows are real timetable lessons; `manual` rows exist only to
    // carry a manual substitution and show only while a change links them.
    origin: text('origin').notNull().default('import'),
    periodId: text('period_id')
      .notNull()
      .references(() => period.id),
    periodsPerWeek: integer('periods_per_week').notNull(),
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
    check('lesson_origin_valid', sql`${t.origin} IN ('import', 'manual')`),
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
  (t) => [primaryKey({ columns: [t.lessonId, t.cohortId] })]
);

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
  building,
  classroom,
  classroomType,
  cohort,
  cohortGroup,
  cohortTimetableMtm,
  dayDefinition,
  lesson,
  lessonCohortMTM,
  movedLesson,
  movedLessonLessonMTM,
  period,
  subject,
  substitution,
  substitutionLessonMTM,
  teacher,
  termDefinition,
  timetable,
  userGroup,
  weekDefinition,
};

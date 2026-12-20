import { timestamps } from '@filcdev/kernel/database/helpers';
import { user } from '@filcdev/kernel/database/schema/authentication';
import {
  classroom,
  cohort,
  cohortGroup,
  teacher,
} from '@filcdev/module-school/schema';
import { sql } from 'drizzle-orm';
import {
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  time,
  uuid,
} from 'drizzle-orm/pg-core';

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

export const lesson = pgTable('lesson', {
  classroomIds: text('classroom_ids').array(),
  dayDefinitionId: text('day_definition_id')
    .notNull()
    .references(() => dayDefinition.id),
  groupsIds: text('group_ids').array(),
  id: text('id').primaryKey(),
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
});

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
  termDefinition,
  timetable,
  userGroup,
  weekDefinition,
};

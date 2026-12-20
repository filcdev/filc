import z from 'zod';

/** A cohort row, as stored in the `cohort` table. */
export const cohortSelectSchema = z.object({
  classroomIds: z.array(z.string()).nullable(),
  id: z.uuid(),
  name: z.string(),
  short: z.string(),
  teacherId: z.uuid().nullable(),
  timetableId: z.uuid().nullable(),
});

export type CohortSelect = z.infer<typeof cohortSelectSchema>;

/**
 * A classroom row as the timetable serves it in moved-lesson relations.
 * Declared locally so the timetable package does not depend on navigator's
 * schemas (navigator depends on timetable for the classroom-reference guard).
 */
export const classroomRowSchema = z.object({
  building_id: z.string(),
  capacity: z.number().int().nullable(),
  description: z.string(),
  id: z.string(),
  mapped: z.boolean(),
  name: z.string(),
  rotation: z.number(),
  short: z.string(),
  size_x: z.number(),
  size_y: z.number(),
  size_z: z.number(),
  storey: z.number().int(),
  type_id: z.string().nullable(),
  x: z.number(),
  y: z.number(),
});

// ---- cohort ----

export const getCohortsForTimetableParamsSchema = z.object({
  timetableId: z.uuid(),
});

export type GetCohortsForTimetableParamsInput = z.infer<
  typeof getCohortsForTimetableParamsSchema
>;

// ---- export ----

/** Date range filter for timetable exports. */
export const dateRangeQuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export type DateRangeQueryInput = z.infer<typeof dateRangeQuerySchema>;

// ---- groups ----

export const getGroupsForCohortParamsSchema = z.object({
  cohortId: z.uuid(),
});

export type GetGroupsForCohortParamsInput = z.infer<
  typeof getGroupsForCohortParamsSchema
>;

export const groupResponseSchema = z.object({
  divisionLabel: z.string().nullable(),
  divisionTag: z.string().nullable(),
  entireClass: z.boolean(),
  id: z.uuid(),
  name: z.string(),
  selected: z.boolean(),
  studentCount: z.number().nullable(),
  teacherId: z.uuid().nullable(),
});

export type GroupResponseInput = z.infer<typeof groupResponseSchema>;

export const selectGroupRequestSchema = z.object({
  groupId: z.uuid(),
});

export type SelectGroupRequestInput = z.infer<typeof selectGroupRequestSchema>;

/**
 * Payload after selecting a group: the group that is now selected for the
 * division the caller picked in.
 */
export const selectGroupPayloadSchema = z.object({
  divisionTag: z.string().nullable(),
  selectedGroupId: z.uuid().nullable(),
});

// ---- import ----

/** Payload of a successful timetable XML import. */
export const importPayloadSchema = z.object({
  ok: z.literal(true),
});

/** A `YYYY-MM-DD` value that is also a real calendar date (e.g. not 2026-02-30). */
const isRealDate = (value: string): boolean => {
  const [year, month, day] = value.split('-').map(Number);
  if (!(year && month && day)) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDate, 'Must be a valid calendar date');

/** Multipart payload for importing a timetable XML file (Oman or aSc 2012). */
export const importSchema = z.object({
  file: z.file(),
  name: z.string(),
  validFrom: dateString,
  validTo: dateString.optional(),
});

export type ImportTimetableInput = z.infer<typeof importSchema>;

// ---- period ----

/** A period definition: `startTime`/`endTime` are `time` columns. */
export const periodSelectSchema = z.object({
  endTime: z.string(),
  id: z.uuid(),
  period: z.number(),
  startTime: z.string(),
});

export const getPeriodsQuerySchema = z.object({
  timetableId: z.uuid().optional(),
});

export type GetPeriodsQueryInput = z.infer<typeof getPeriodsQuerySchema>;

// ---- subject ----

/** A `subject` row; the timestamps are real `Date`s over RPC. */
export const subjectSelectSchema = z.object({
  createdAt: z.date(),
  id: z.uuid(),
  name: z.string(),
  short: z.string(),
  updatedAt: z.date(),
});

// ---- teacher ----

/** A teacher row as returned by the admin list, with the linked user (if any). */
export const teacherListItemSchema = z.object({
  email: z.email().nullable(),
  firstName: z.string(),
  id: z.uuid(),
  lastName: z.string(),
  short: z.string(),
  user: z
    .object({
      email: z.email(),
      id: z.uuid(),
      name: z.string(),
    })
    .nullable(),
  userId: z.uuid().nullable(),
});

export type TeacherListItem = z.infer<typeof teacherListItemSchema>;

/**
 * Public teacher shape exposed by the timetable list and `/me` endpoints:
 * non-sensitive columns only (no email or linked user).
 */
export const publicTeacherSchema = z.object({
  firstName: z.string(),
  id: z.uuid(),
  lastName: z.string(),
  short: z.string(),
});

export type PublicTeacher = z.infer<typeof publicTeacherSchema>;

export const getTeacherParamsSchema = z.object({
  id: z.uuid(),
});

export type GetTeacherParamsInput = z.infer<typeof getTeacherParamsSchema>;

/** Manual overwrite of a teacher's email and/or linked user. */
export const updateTeacherPayload = z.object({
  email: z.email().nullable().optional(),
  userId: z.uuid().nullable().optional(),
});

export type UpdateTeacherInput = z.infer<typeof updateTeacherPayload>;

// ---- room ----

/**
 * A `classroom` row as the timetable serves it. `building_id`, `capacity` and
 * `type_id` are nullable because the timetable import creates rooms before
 * anyone has placed or categorised them; the snake_case names are the shared
 * wire shape with the Navigator columns.
 */
export const classroomSelectSchema = z.object({
  building_id: z.string().nullable(),
  capacity: z.number().int().nullable(),
  description: z.string(),
  id: z.string(),
  mapped: z.boolean(),
  name: z.string(),
  rotation: z.number(),
  short: z.string(),
  size_x: z.number(),
  size_y: z.number(),
  size_z: z.number(),
  storey: z.number().int(),
  type_id: z.string().nullable(),
  x: z.number(),
  y: z.number(),
});

/** Query for available classrooms at a given date and period. */
export const getAvailableClassroomsQuerySchema = z.object({
  date: z.coerce.date(),
  startingDay: z.uuid(),
  startingPeriod: z.uuid(),
  timetableId: z.uuid().optional(),
});

export type GetAvailableClassroomsQueryInput = z.infer<
  typeof getAvailableClassroomsQuerySchema
>;

// ---- lesson ----

export const getLessonsForCohortParamsSchema = z.object({
  cohortId: z.uuid(),
});

export type GetLessonsForCohortParamsInput = z.infer<
  typeof getLessonsForCohortParamsSchema
>;

export const getLessonsQuerySchema = z.object({
  timetableId: z.uuid().optional(),
});

export type GetLessonsQueryInput = z.infer<typeof getLessonsQuerySchema>;

export const getLessonsForTeacherParamsSchema = z.object({
  teacherId: z.uuid(),
});

export type GetLessonsForTeacherParamsInput = z.infer<
  typeof getLessonsForTeacherParamsSchema
>;

export const getLessonsForRoomParamsSchema = z.object({
  classroomId: z.uuid(),
});

export type GetLessonsForRoomParamsInput = z.infer<
  typeof getLessonsForRoomParamsSchema
>;

export const getLessonForIdParamsSchema = z.object({
  lessonId: z.uuid(),
});

export type GetLessonForIdParamsInput = z.infer<
  typeof getLessonForIdParamsSchema
>;

export const teacherLessonsBatchRequestSchema = z.object({
  teacherIds: z.array(z.uuid()).min(1),
});

export type TeacherLessonsBatchRequestInput = z.infer<
  typeof teacherLessonsBatchRequestSchema
>;

export const substitutionCandidatesRequestSchema = z.object({
  date: z.coerce.date(),
  missingTeacherId: z.uuid(),
  selectedLessonIds: z.array(z.uuid()).default([]),
  teacherIds: z.array(z.uuid()).min(1),
});

export type SubstitutionCandidatesRequestInput = z.infer<
  typeof substitutionCandidatesRequestSchema
>;

export const substitutionCandidateSchema = z.object({
  hasH1: z.boolean(),
  hasH2: z.boolean(),
  teacher: z.object({
    firstName: z.string(),
    id: z.uuid(),
    lastName: z.string(),
    short: z.string(),
  }),
});

export type SubstitutionCandidateInput = z.infer<
  typeof substitutionCandidateSchema
>;

/** `day_definition` row, as it is nested into an enriched lesson. */
export const dayDefinitionRowSchema = z.object({
  createdAt: z.date(),
  days: z.string().array().nullable(),
  id: z.uuid(),
  name: z.string(),
  short: z.string(),
  updatedAt: z.date(),
});

/** The week definition an enriched lesson belongs to. */
export const weekDefinitionRefSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  short: z.string(),
  weeks: z.string().array(),
});

/**
 * A lightweight reference to a named entity that carries a short code — used
 * for the classroom/cohort/subject/teacher projections on a linked lesson.
 *
 * One schema rather than four identical ones: they are the same projection of
 * different tables, the field name at the use site is what says which, and four
 * copies would let a change to one silently diverge from the rest.
 */
export const entityRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
});

export const groupRefSchema = z.object({
  divisionTag: z.string().nullable(),
  entireClass: z.boolean(),
  id: z.uuid(),
  name: z.string(),
});

/** A lesson as returned by the `timetable.lessons.*` lookups and embedded into substitutions and moved lessons. */
export const lessonSchema = z.object({
  classrooms: entityRefSchema.array(),
  cohorts: entityRefSchema.array(),
  day: dayDefinitionRowSchema.optional(),
  groups: groupRefSchema.array(),
  groupsIds: z.array(z.uuid()),
  id: z.uuid(),
  period: periodSelectSchema.nullable(),
  periodsPerWeek: z.number(),
  subject: entityRefSchema.nullable(),
  teachers: entityRefSchema.array(),
  termDefinitionId: z.uuid().nullable(),
  weekDefinition: weekDefinitionRefSchema.nullable(),
  weeksDefinitionId: z.uuid(),
});

export type Lesson = z.infer<typeof lessonSchema>;

/** Single lesson lookup: the lesson plus the substituted cohort name. */
export const lessonDetailSchema = lessonSchema.extend({
  substitutionCohortName: z.string().nullable(),
});

export const teacherLessonsBatchResultSchema = z.object({
  lessons: lessonSchema.array(),
  teacherId: z.uuid(),
});

export const substitutionCandidatesResultSchema = z.object({
  availableLessons: lessonSchema.array(),
  parallelLessons: lessonSchema.array(),
  substituteCandidates: substitutionCandidateSchema.array(),
});

// ---- substitution ----

/** Path parameters for substitution endpoints addressed by substitution id. */
export const substitutionIdParamsSchema = z.object({
  id: z.uuid(),
});

export type SubstitutionIdParamsInput = z.infer<
  typeof substitutionIdParamsSchema
>;

/** Path parameters for substitution endpoints scoped to a cohort. */
export const cohortIdParamsSchema = z.object({
  cohortId: z.uuid(),
});

export type CohortIdParamsInput = z.infer<typeof cohortIdParamsSchema>;

/**
 * Payload for creating a substitution by linking existing lesson ids.
 *
 * Note: the enriched response schemas for substitution endpoints mix
 * drizzle-derived schemas (`createSelectSchema`) with hand-written fields and
 * therefore remain in apps/chronos.
 */
export const manualCreateSchema = z.object({
  cohortId: z.uuid(),
  comment: z.string().nullable().optional(),
  date: z.coerce.date<Date>(),
  periodId: z.uuid(),
  subjectId: z.uuid().nullable(),
  substituter: z.uuid().nullable(),
  teacherId: z.uuid(),
});

export type ManualCreateInput = z.infer<typeof manualCreateSchema>;

/** `substitution` row. */
export const substitutionRowSchema = z.object({
  comment: z.string().nullable(),
  date: z.date(),
  id: z.uuid(),
  substituter: z.uuid().nullable(),
});

/**
 * Substitution with its linked lessons already enriched.
 *
 * These three responses are unauthenticated, so `teacher` is the public shape:
 * the substituter's name is what the timetable shows, and their email and
 * linked user account are not public data.
 */
export const substitutionWithRelationsSchema = z.object({
  lessons: lessonSchema.array(),
  substitution: substitutionRowSchema,
  teacher: publicTeacherSchema.nullable(),
});

/** Substitution carrying bare linked lesson ids. */
export const substitutionWithLessonIdsSchema = z.object({
  lessons: z.array(z.uuid()),
  substitution: substitutionRowSchema,
  teacher: publicTeacherSchema.nullable(),
});

export const substitutionsByCohortSchema = z.object({
  cohortId: z.uuid(),
  substitutions: substitutionWithLessonIdsSchema.array(),
});

/** Body of `timetable.substitutions.create` (path params excluded). */
export const createSubstitutionSchema = z.object({
  comment: z.string().nullable().optional(),
  date: z.coerce.date<Date>(),
  lessonIds: z.array(z.uuid()).min(1),
  substituter: z.uuid().nullable().optional(),
});

/** Body of `timetable.substitutions.update` (path params excluded). */
export const updateSubstitutionSchema = z.object({
  comment: z.string().nullable().optional(),
  date: z.coerce.date<Date>().optional(),
  lessonIds: z.array(z.uuid()).nullable(),
  substituter: z.uuid().nullable().optional(),
});

// ---- moved-lesson ----

/** Path parameters for moved lesson endpoints addressed by moved lesson id. */
export const movedLessonIdParamsSchema = z.object({
  id: z.uuid(),
});

export type MovedLessonIdParamsInput = z.infer<
  typeof movedLessonIdParamsSchema
>;

/**
 * A dedup-checked uuid list: the shared refine behind every id-list field in
 * these shapes. Duplicates in `lessonIds` would hit the MTM primary key and
 * surface as a 500; duplicates in a manual id array would silently store the
 * same id twice. Both are rejected as the malformed request they are.
 */
const uniqueUuidList = (label: string) =>
  z
    .uuid()
    .array()
    .refine(
      (ids) => new Set(ids).size === ids.length,
      `${label} must be unique`
    );

/**
 * The lesson-id list both write shapes take. `min(1)` is deliberately absent:
 * the create shape enforces "at least one lesson or a manual source" in its
 * superRefine, and the update shape is a partial patch where an absent field
 * means "leave it as it is".
 */
const lessonIdsSchema = uniqueUuidList('Lesson ids');

const manualCohortIdsSchema = uniqueUuidList('Cohort ids');
const manualTeacherIdsSchema = uniqueUuidList('Teacher ids');

/** Payload for updating an existing moved lesson. Every field is optional and an
 * omitted one means "leave as it is" — the handler reads `undefined` that way.
 * `room` is nullable because the column is, and a moved lesson may have no room.
 */
export const updateSchema = z.object({
  comment: z.string().nullable().optional(),
  date: z.coerce.date().optional(),
  lessonIds: lessonIdsSchema.optional(),
  manualCohortIds: manualCohortIdsSchema.optional(),
  manualSourceRoomId: z.uuid().nullable().optional(),
  manualSubjectId: z.uuid().optional(),
  manualTeacherIds: manualTeacherIdsSchema.optional(),
  room: z.string().nullable().optional(),
  startingDay: z.uuid().optional(),
  startingPeriod: z.uuid().optional(),
});

export type UpdateMovedLessonInput = z.infer<typeof updateSchema>;

/** `period` row, as returned alongside a moved lesson. */
export const periodRowSchema = z.object({
  createdAt: z.date(),
  endTime: z.string(),
  id: z.uuid(),
  period: z.number().int(),
  startTime: z.string(),
  updatedAt: z.date(),
});

/** `moved_lesson` row. */
export const movedLessonRowSchema = z.object({
  comment: z.string().nullable(),
  date: z.date(),
  id: z.uuid(),
  manualCohortIds: z.string().array(),
  manualSourceRoomId: z.uuid().nullable(),
  manualSubjectId: z.uuid().nullable(),
  manualTeacherIds: z.string().array(),
  room: z.string().nullable(),
  startingDay: z.uuid().nullable(),
  startingPeriod: z.uuid().nullable(),
});

/** A moved lesson with its target joins and linked, enriched lessons. */
export const movedLessonWithRelationsSchema = z.object({
  classroom: classroomRowSchema.nullable(),
  dayDefinition: dayDefinitionRowSchema.nullable(),
  lessons: lessonSchema.array(),
  manual: z
    .object({
      cohorts: entityRefSchema.array(),
      sourceRoom: entityRefSchema.nullable(),
      subject: subjectSelectSchema.nullable(),
      teachers: entityRefSchema.array(),
    })
    .nullable(),
  movedLesson: movedLessonRowSchema,
  period: periodRowSchema.nullable(),
});

/** A moved lesson with its target joins and linked or manual source data. */
export type MovedLessonWithRelations = z.infer<
  typeof movedLessonWithRelationsSchema
>;

/**
 * Body of `timetable.movedLessons.create` (path params excluded). A moved
 * lesson has exactly one source: either linked lessons (`lessonIds`) or a
 * manual source (`manualSubjectId` together with at least one `manualCohortIds`).
 */
export const createMovedLessonSchema = z
  .object({
    comment: z.string().nullable().optional(),
    date: z.coerce.date(),
    lessonIds: lessonIdsSchema.optional(),
    manualCohortIds: manualCohortIdsSchema.optional(),
    manualSourceRoomId: z.uuid().optional(),
    manualSubjectId: z.uuid().optional(),
    manualTeacherIds: manualTeacherIdsSchema.optional(),
    room: z.string().nullable().optional(),
    startingDay: z.uuid().nullable().optional(),
    startingPeriod: z.uuid().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const hasLessons = (value.lessonIds?.length ?? 0) > 0;
    const hasManual =
      value.manualSubjectId !== undefined &&
      (value.manualCohortIds?.length ?? 0) > 0;

    if (hasLessons && hasManual) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide either lessonIds or a manual source, not both',
      });
      return;
    }

    if (!(hasLessons || hasManual)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Provide either at least one lessonId or a manual subject with at least one cohort',
      });
    }
  });

// ---- timetables ----

/** Path parameter for timetable endpoints addressed by id. */
export const timetableIdParamsSchema = z.object({
  id: z.uuid(),
});

export type TimetableIdParamsInput = z.infer<typeof timetableIdParamsSchema>;

/** Payload for updating a timetable's validity window. */
export const updateTimetableSchema = z.object({
  name: z.string().optional(),
  validFrom: z.string().optional(),
  validTo: z.string().nullable().optional(),
});

export type UpdateTimetableInput = z.infer<typeof updateTimetableSchema>;

/**
 * A `timetable` row. `validFrom`/`validTo` are `date` columns, so they stay
 * strings; the timestamps are real `Date`s over RPC.
 */
export const timetableSelectSchema = z.object({
  createdAt: z.date(),
  id: z.uuid(),
  name: z.string(),
  updatedAt: z.date(),
  validFrom: z.string().nullable(),
  validTo: z.string().nullable(),
});

/** Payload of a timetable deletion; the id is all the caller needs to know. */
export const deleteTimetablePayloadSchema = z.object({
  id: z.uuid(),
});

/** Response previewing the effects of deleting a timetable. */
export const previewDeletePayloadSchema = z.object({
  cohorts: z.array(
    z.object({
      becomesOrphaned: z.boolean(),
      id: z.uuid(),
      name: z.string(),
    })
  ),
  isCurrentTimetable: z.boolean(),
  targetTimetable: z
    .object({
      id: z.uuid(),
      name: z.string(),
    })
    .nullable(),
  totals: z.object({
    danglingUsersCleaned: z.number(),
    lessonsDeleted: z.number(),
    movedLessonsDeleted: z.number(),
    orphanedCohorts: z.number(),
    substitutionsDeleted: z.number(),
    survivingCohorts: z.number(),
  }),
});

/** Response of cleaning up orphaned cohorts and unassigned teachers. */
export const cleanupOrphanedCohortsPayloadSchema = z.object({
  affectedUserCount: z.number(),
  deletedCohortIds: z.array(z.uuid()),
  deletedTeacherIds: z.array(z.uuid()),
});

/** Display values for split-class lessons in the timetable. */
export const timetableGroupDisplayValues = ['highlight', 'hide'] as const;

export type TimetableGroupDisplay =
  (typeof timetableGroupDisplayValues)[number];

/** Per-user timetable display preferences (the timetable module payload). */
export const timetableSettingsSchema = z.object({
  timetableClassColors: z.record(z.string(), z.number()),
  timetableGroupDisplay: z.enum(timetableGroupDisplayValues),
  timetableNowHighlight: z.boolean(),
  timetableView: z.string(),
});

export type TimetableSettings = z.infer<typeof timetableSettingsSchema>;

export const updateTimetableSettingsSchema = z.object({
  timetableClassColors: z.record(z.string(), z.number()).optional(),
  timetableGroupDisplay: z.enum(timetableGroupDisplayValues).optional(),
  timetableNowHighlight: z.boolean().optional(),
  timetableView: z.string().optional(),
});

export type UpdateTimetableSettingsInput = z.infer<
  typeof updateTimetableSettingsSchema
>;

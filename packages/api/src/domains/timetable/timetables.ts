import z from 'zod';

/** Path parameter for timetable endpoints addressed by id. */
export const timetableIdParamsSchema = z.object({
  id: z.string(),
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
  id: z.string(),
  name: z.string(),
  status: z.enum(['draft', 'published', 'archived']),
  updatedAt: z.date(),
  validFrom: z.string().nullable(),
  validTo: z.string().nullable(),
  version: z.number().int(),
});

export const publishTimetableSchema = z.object({
  id: z.string(),
  validFrom: z.string().optional(),
  force: z.boolean().optional(),
});

export const createDraftSchema = z.object({
  id: z.string(),
});

export const duplicateTimetableSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
});

export const lockStateSchema = z.object({
  locked: z.boolean(),
  userId: z.uuid().nullable(),
  userName: z.string().nullable(),
  acquiredAt: z.date().nullable(),
  stale: z.boolean(), // heartbeat older than 2 minutes
});

export const teacherStatSchema = z.object({
  id: z.string(),
  name: z.string(),
  cards: z.number(),
  periods: z.number(),
  days: z.number(),
  gaps: z.number(),
  maxGapsPerDay: z.number(),
  firstPeriod: z.number().nullable(),
  lastPeriod: z.number().nullable(),
  longestRun: z.number(),
  buildings: z.number(),
});

export const classStatSchema = teacherStatSchema.extend({
  cohortId: z.string(),
});

export const roomStatSchema = z.object({
  id: z.string(),
  name: z.string(),
  cards: z.number(),
  usedPeriods: z.number(),
  freePeriods: z.number(),
  utilisation: z.number(),
});

export const subjectStatSchema = z.object({
  id: z.string(),
  name: z.string(),
  periods: z.number(),
  classes: z.number(),
  teachers: z.number(),
  perClass: z.array(z.object({ cohortId: z.string(), periods: z.number() })),
});

export const statisticsSchema = z.object({
  teachers: z.array(teacherStatSchema),
  classes: z.array(classStatSchema),
  rooms: z.array(roomStatSchema),
  subjects: z.array(subjectStatSchema),
  totals: z.object({
    cards: z.number(),
    periods: z.number(),
    violationsHard: z.number(),
    violationsSoft: z.number(),
    unplaced: z.number(),
  }),
});

export const nameRowSchema = z.object({
  kind: z.enum(['teachers', 'classes', 'groups', 'subjects', 'rooms']),
  ourName: z.string(),
  normalized: z.string(),
  status: z.enum(['match', 'missing', 'ambiguous']),
  suggestion: z.string().nullable(),
});

/** Payload of a timetable deletion; the id is all the caller needs to know. */
export const deleteTimetablePayloadSchema = z.object({
  id: z.string(),
});

/** Response previewing the effects of deleting a timetable. */
export const previewDeletePayloadSchema = z.object({
  cohorts: z.array(
    z.object({
      becomesOrphaned: z.boolean(),
      id: z.string(),
      name: z.string(),
    })
  ),
  isCurrentTimetable: z.boolean(),
  targetTimetable: z
    .object({
      id: z.string(),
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

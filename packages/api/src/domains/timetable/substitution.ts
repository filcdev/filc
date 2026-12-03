import z from 'zod';

import { lessonSchema } from './lesson';
import { publicTeacherSchema } from './teacher';

/** Path parameters for substitution endpoints addressed by substitution id. */
export const substitutionIdParamsSchema = z.object({
  id: z.string(),
});

export type SubstitutionIdParamsInput = z.infer<
  typeof substitutionIdParamsSchema
>;

/** Path parameters for substitution endpoints scoped to a cohort. */
export const cohortIdParamsSchema = z.object({
  cohortId: z.string(),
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
  cohortId: z.string(),
  comment: z.string().nullable().optional(),
  date: z.coerce.date<Date>(),
  periodId: z.string(),
  subjectId: z.string().nullable(),
  substituter: z.string().nullable(),
  teacherId: z.string(),
});

export type ManualCreateInput = z.infer<typeof manualCreateSchema>;

/** `substitution` row. */
export const substitutionRowSchema = z.object({
  comment: z.string().nullable(),
  date: z.date(),
  id: z.string(),
  substituter: z.string().nullable(),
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
  lessons: z.array(z.string()),
  substitution: substitutionRowSchema,
  teacher: publicTeacherSchema.nullable(),
});

export const substitutionsByCohortSchema = z.object({
  cohortId: z.string(),
  substitutions: substitutionWithLessonIdsSchema.array(),
});

/** Body of `timetable.substitutions.create` (path params excluded). */
export const createSubstitutionSchema = z.object({
  comment: z.string().nullable().optional(),
  date: z.coerce.date<Date>(),
  lessonIds: z.array(z.string()).min(1),
  substituter: z.string().nullable().optional(),
});

/** Body of `timetable.substitutions.update` (path params excluded). */
export const updateSubstitutionSchema = z.object({
  comment: z.string().nullable().optional(),
  date: z.coerce.date<Date>().optional(),
  lessonIds: z.array(z.string()).nullable(),
  substituter: z.string().nullable().optional(),
});

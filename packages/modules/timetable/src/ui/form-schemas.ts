import { z } from 'zod';

export const substitutionSchema = z.object({
  comment: z.string().nullable().optional(),
  date: z.date(),
  lessonIds: z.array(z.string()).min(1, 'Select at least one lesson'),
  substituter: z.string().nullable(),
});

export const movedLessonSchema = z.object({
  date: z.date(),
  lessonIds: z.array(z.string()).min(1, 'Select at least one lesson'),
  room: z.string().optional(),
  startingDay: z.string().optional(),
  startingPeriod: z.string().optional(),
});

export const timetableImportSchema = z.object({
  file: z.instanceof(File),
  name: z.string().min(1, 'Name is required'),
  validFrom: z.date({ error: 'Start date is required' }),
  validTo: z.date().optional(),
});

export const timetableEditSchema = z.object({
  name: z.string(),
  validFrom: z.date().optional(),
  validTo: z.date().optional(),
});

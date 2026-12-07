import z from 'zod';

import { placementSchema, violationSchema } from './placement';

export const generationSubsetSchema = z.object({
  cohortIds: z.array(z.string()).optional(),
  teacherIds: z.array(z.string()).optional(),
  classroomIds: z.array(z.string()).optional(),
  subjectIds: z.array(z.string()).optional(),
});

export const startGenerationSchema = z.object({
  timetableId: z.string(),
  mode: z.enum(['normal', 'draft']),
  complexity: z.enum(['normal', 'large', 'max']),
  subset: generationSubsetSchema.default({}),
  seed: z.number().int().optional(),
});

export const unplacedReasonSchema = z.object({
  requirementId: z.string(),
  missing: z.number().int(),
  reason: z.enum([
    'no-slot',
    'teacher-busy',
    'class-busy',
    'room',
    'time-off',
    'block',
  ]),
});

export const generationResultSchema = z.object({
  placements: z.array(placementSchema),
});

export const generationRunSchema = z.object({
  id: z.uuid(),
  timetableId: z.string(),
  mode: z.enum(['normal', 'draft', 'test']),
  complexity: z.enum(['normal', 'large', 'max']),
  status: z.enum(['queued', 'running', 'done', 'failed', 'cancelled']),
  progress: z.number().int(),
  placed: z.number().int(),
  total: z.number().int(),
  bestFitness: z.number().nullable(),
  hardViolations: z.number().int().nullable(),
  relaxedConstraintIds: z.array(z.string()),
  unplacedReasons: z.array(unplacedReasonSchema),
  trace: z.array(z.object({ generation: z.number(), fitness: z.number() })),
  violations: z.array(violationSchema),
  seed: z.number().int(),
  error: z.string().nullable(),
  startedAt: z.date().nullable(),
  finishedAt: z.date().nullable(),
});

export const generationListQuerySchema = z.object({
  timetableId: z.string(),
});

export const generationParamsSchema = z.object({
  id: z.uuid(),
});

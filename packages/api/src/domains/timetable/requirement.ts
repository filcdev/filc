import type { ModelInput } from '@filcdev/timetable';
import z from 'zod';

import {
  cohortSchema,
  divisionSchema,
  groupSchema,
  subjectSchema,
} from './reference';

export const requirementSchema = z.object({
  id: z.uuid(),
  schoolYear: z.number().int(),
  subjectId: z.string(),
  cohortIds: z.array(z.string()).min(1),
  groupIds: z.array(z.string()),
  teacherIds: z.array(z.string()),
  blockLengths: z.array(z.number().int().min(1).max(8)).min(1).max(12),
  weekDefinitionId: z.string(),
  allowedClassroomIds: z.array(z.string()),
  requiredRoomTypeId: z.string().nullable(),
  minCapacity: z.number().int().nullable(),
  pinnedDayId: z.string().nullable(),
  pinnedPeriodId: z.string().nullable(),
  priority: z.number().int().min(0).max(9),
  notes: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

const requirementWriteObject = requirementSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const requirementWriteSchema = requirementWriteObject.refine(
  (r) =>
    r.blockLengths.reduce((s, n) => s + n, 0) <= 50 &&
    (r.pinnedDayId === null) === (r.pinnedPeriodId === null),
  'invalid requirement'
);

export const gridSchema = z.object({
  schoolYear: z.number().int(),
  cohorts: z.array(cohortSchema),
  subjects: z.array(subjectSchema),
  divisions: z.array(divisionSchema),
  groups: z.array(groupSchema),
  requirements: z.array(requirementSchema),
});

export const upsertCellSchema = z.object({
  subjectId: z.string(),
  cohortIds: z.array(z.string()).min(1),
  groupIds: z.array(z.string()),
  blockLengths: z.array(z.number().int().min(1).max(8)).min(1).max(12),
  weekDefinitionId: z.string(),
  teacherIds: z.array(z.string()).optional(),
  allowedClassroomIds: z.array(z.string()).optional(),
  requiredRoomTypeId: z.string().nullable().optional(),
  minCapacity: z.number().int().nullable().optional(),
  schoolYear: z.number().int().optional(),
});

export const requirementIdParamsSchema = z.object({
  id: z.uuid(),
});

export const updateLessonSchema = requirementIdParamsSchema.extend(
  requirementWriteObject.partial().shape
);

export const copyRequirementsSchema = z.object({
  requirementIds: z.array(z.uuid()).min(1),
  targetCohortIds: z.array(z.string()).min(1),
  overwrite: z.boolean().optional(),
});

export const splitRequirementSchema = z.object({
  id: z.uuid(),
  divisionId: z.uuid(),
});

export const joinRequirementsSchema = z.object({
  requirementIds: z.array(z.uuid()).min(2),
});

export const removeCellSchema = z.object({
  subjectId: z.string(),
  cohortId: z.string(),
  weekDefinitionId: z.string().optional(),
  schoolYear: z.number().int().optional(),
});

export const requirementContractsParamsSchema = z.object({
  teacherId: z.string(),
});

export const requirementContractsQuerySchema = z.object({
  schoolYear: z.number().int().optional(),
});

export type RequirementContractsInput = z.infer<
  typeof requirementContractsParamsSchema
> &
  z.infer<typeof requirementContractsQuerySchema>;

/** Compile-time proof that the editor payload satisfies the core model input. */
type GridCoversModelInput =
  z.infer<typeof gridSchema> extends Pick<ModelInput, 'requirements'>
    ? true
    : never;
const _gridCoversModelInput: GridCoversModelInput = true;
void _gridCoversModelInput;

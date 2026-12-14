import type { ModelInput } from '@filcdev/timetable';
import z from 'zod';

import { classroomTypeSchema } from '../campus/classroom-type';
import { constraintSchema } from './constraint';
import {
  classroomSchema,
  cohortSchema,
  daySchema,
  divisionSchema,
  groupSchema,
  periodSchema,
  subjectSchema,
  teacherSchema,
  weekSchema,
} from './reference';
import { requirementSchema } from './requirement';
import { timetableSettingSchema } from './settings';
import { timeOffSchema } from './time-off';
import { timetableSelectSchema } from './timetables';

export const placementSchema = z.object({
  id: z.string(),
  requirementId: z.uuid().nullable(),
  subjectId: z.string().nullable(),
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  cohortIds: z.array(z.string()),
  groupIds: z.array(z.string()),
  teacherIds: z.array(z.string()),
  classroomIds: z.array(z.string()),
  locked: z.boolean(),
});

export const placementInputSchema = placementSchema.extend({
  id: z.string().optional(),
});

export const placementChangeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('upsert'), placement: placementInputSchema }),
  z.object({ op: z.literal('delete'), id: z.string() }),
]);

export const savePlacementsSchema = z.object({
  timetableId: z.string(),
  version: z.number().int().min(0),
  changes: z.array(placementChangeSchema).max(4000),
});

export const violationSchema = z.object({
  code: z.string(),
  severity: z.enum(['hard', 'soft', 'info']),
  weight: z.number(),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  placementIds: z.array(z.string()),
  requirementId: z.uuid().nullable(),
  constraintId: z.uuid().nullable(),
});

export const placementResultSchema = z.object({
  timetableId: z.string(),
  version: z.number().int(),
  violations: z.array(violationSchema),
});

export const editorPayloadSchema = z.object({
  timetable: timetableSelectSchema,
  version: z.number().int(),
  settings: timetableSettingSchema,
  cohorts: z.array(cohortSchema),
  divisions: z.array(divisionSchema),
  groups: z.array(groupSchema),
  teachers: z.array(teacherSchema),
  subjects: z.array(subjectSchema),
  classrooms: z.array(classroomSchema),
  classroomTypes: z.array(classroomTypeSchema),
  days: z.array(daySchema),
  periods: z.array(periodSchema),
  weeks: z.array(weekSchema),
  requirements: z.array(requirementSchema),
  placements: z.array(placementSchema),
  timeOff: z.array(timeOffSchema),
  constraints: z.array(constraintSchema),
});

export const slotSuggestionSchema = z.object({
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  classroomIds: z.array(z.string()),
  hardViolations: z.number().int(),
  softScore: z.number(),
});

export const placementTimetableParamsSchema = z.object({
  timetableId: z.string(),
});

export const suggestSlotsQuerySchema = z.object({
  timetableId: z.string(),
  requirementId: z.uuid(),
  /** The card being moved; its consecutive block is left out of occupancy. */
  placementId: z.string().optional(),
  /** Block length of the card being moved; defaults to the longest missing. */
  blockLength: z.coerce.number().int().min(1).max(12).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const whatFitsQuerySchema = z.object({
  timetableId: z.string(),
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

type EditorPayloadCoversModelInput =
  z.infer<typeof editorPayloadSchema> extends ModelInput & {
    timetable: unknown;
    version: number;
    settings: unknown;
  }
    ? true
    : never;
const _editorPayloadCoversModelInput: EditorPayloadCoversModelInput = true;
void _editorPayloadCoversModelInput;

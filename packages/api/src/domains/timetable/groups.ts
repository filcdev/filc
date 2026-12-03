import z from 'zod';

import { groupSchema } from './reference';

/**
 * The admin shape of a group (the lesson grid and its picker). The public
 * `groupResponseSchema` below stays untouched for `getForCohort`/`select`.
 */
export const groupAdminSchema = groupSchema;

export const getGroupsForCohortParamsSchema = z.object({
  cohortId: z.string(),
});

export type GetGroupsForCohortParamsInput = z.infer<
  typeof getGroupsForCohortParamsSchema
>;

export const groupResponseSchema = z.object({
  divisionLabel: z.string().nullable(),
  divisionTag: z.string().nullable(),
  entireClass: z.boolean(),
  id: z.string(),
  name: z.string(),
  selected: z.boolean(),
  studentCount: z.number().nullable(),
  teacherId: z.string().nullable(),
});

export type GroupResponseInput = z.infer<typeof groupResponseSchema>;

export const selectGroupRequestSchema = z.object({
  groupId: z.string(),
});

export type SelectGroupRequestInput = z.infer<typeof selectGroupRequestSchema>;

/**
 * Payload after selecting a group: the group that is now selected for the
 * division the caller picked in.
 */
export const selectGroupPayloadSchema = z.object({
  divisionTag: z.string().nullable(),
  selectedGroupId: z.string().nullable(),
});

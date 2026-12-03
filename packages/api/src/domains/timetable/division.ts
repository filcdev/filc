import z from 'zod';

import { divisionSchema, groupSchema } from './reference';

export const divisionWithGroupsSchema = divisionSchema.extend({
  groups: groupSchema.array(),
});

export const divisionParamsSchema = z.object({
  id: z.uuid(),
});

export const divisionForCohortQuerySchema = z.object({
  cohortId: z.string(),
});

export const createDivisionSchema = z.object({
  cohortId: z.string(),
  name: z.string(),
  groupNames: z.array(z.string()),
});

export const updateDivisionSchema = divisionParamsSchema.extend({
  name: z.string().optional(),
  groups: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string(),
    })
  ),
});

export const createGroupSchema = z.object({
  cohortId: z.string(),
  divisionId: z.uuid(),
  name: z.string(),
  entireClass: z.boolean().optional(),
  studentCount: z.number().int().optional(),
});

export const updateGroupSchema = z.object({ id: z.string() }).extend(
  z.object({
    name: z.string().optional(),
    order: z.number().int().optional(),
    studentCount: z.number().int().optional(),
  }).shape
);

export const groupParamsSchema = z.object({
  id: z.string(),
});

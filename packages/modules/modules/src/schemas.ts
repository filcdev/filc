import { listResponse } from '@filcdev/kernel/contracts/list';
import z from 'zod';

/** Runtime state of one registered module, as the admin API exposes it. */
export const moduleStateSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  required: z.boolean(),
  dependsOn: z.array(z.string()),
  dependents: z.array(z.string()),
  available: z.boolean(),
  togglable: z.boolean(),
});

export type ModuleState = z.infer<typeof moduleStateSchema>;

/** Response payload for `GET /modules`. */
export const moduleListResponseSchema = listResponse(moduleStateSchema);

/** Body + path parameter for `PATCH /modules/{id}`. */
export const updateModuleSchema = z.object({
  enabled: z.boolean(),
  id: z.string().min(1),
});

export type UpdateModuleInput = z.infer<typeof updateModuleSchema>;

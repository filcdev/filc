import z from 'zod';

export const timeOffSchema = z.object({
  scope: z.enum(['class', 'teacher', 'subject', 'room']),
  scopeId: z.string(),
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  state: z.enum(['maybe', 'forbidden']),
});

export const timeOffSetSchema = z.object({
  scope: timeOffSchema.shape.scope,
  scopeId: z.string(),
  state: timeOffSchema.shape.state.nullable(),
  cells: z
    .array(
      timeOffSchema.pick({
        dayDefinitionId: true,
        periodId: true,
        weekDefinitionId: true,
      })
    )
    .min(1)
    .max(2000),
});

export const timeOffGetSchema = z.object({
  scope: timeOffSchema.shape.scope,
  scopeId: z.string(),
  weekDefinitionId: z.string().optional(),
});

import { CONSTRAINT_KINDS, validateParamsByKind } from '@filcdev/timetable';
import z from 'zod';

export const constraintSchema = z.object({
  id: z.uuid(),
  kind: z.enum(CONSTRAINT_KINDS),
  scopeType: z.enum([
    'school',
    'teacher',
    'class',
    'subject',
    'room',
    'lesson',
  ]),
  scopeIds: z.array(z.string()),
  params: z.record(z.string(), z.unknown()),
  strict: z.boolean(),
  enabled: z.boolean(),
  weekDefinitionId: z.string().nullable(),
  note: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

const constraintWriteBaseSchema = z.object({
  kind: z.enum(CONSTRAINT_KINDS),
  scopeType: constraintSchema.shape.scopeType,
  scopeIds: z.array(z.string()).max(200),
  params: z.record(z.string(), z.unknown()),
  strict: z.boolean().default(true),
  enabled: z.boolean().default(true),
  weekDefinitionId: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
});

export const constraintWriteSchema = constraintWriteBaseSchema.superRefine(
  (value, ctx) => {
    const issue = validateParamsByKind(value.kind, value.params);
    if (issue) {
      ctx.addIssue({ code: 'custom', message: issue });
    }
  }
);

export const constraintListQuerySchema = z.object({
  scopeType: constraintSchema.shape.scopeType.optional(),
  scopeId: z.string().optional(),
  kind: z.enum(CONSTRAINT_KINDS).optional(),
  enabled: z.coerce.boolean().optional(),
});

export const constraintParamsSchema = z.object({
  id: z.uuid(),
});

export const updateConstraintSchema = constraintParamsSchema.extend(
  constraintWriteBaseSchema.partial().shape
);

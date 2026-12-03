import z from 'zod';

export const importPreviewSchema = z.object({
  kind: z.enum(['subjects', 'classes', 'teachers', 'rooms']),
  format: z.enum(['tsv', 'csv', 'xlsx']),
  data: z.file(),
});

export const importRowSchema = z.object({
  index: z.number().int(),
  values: z.record(z.string(), z.string()),
  match: z.enum(['new', 'existing', 'conflict']),
  error: z.string().nullable(),
});

export const importPreviewResultSchema = z.object({
  rows: importRowSchema.array(),
  summary: z.object({
    new: z.number().int(),
    existing: z.number().int(),
    conflict: z.number().int(),
    invalid: z.number().int(),
  }),
});

export const importCommitSchema = z.object({
  kind: z.enum(['subjects', 'classes', 'teachers', 'rooms']),
  rows: importRowSchema.array(),
});

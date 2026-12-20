import { z } from 'zod';

export const newsItemSchema = z.object({
  cohortIds: z.array(z.string()),
  content: z.array(z.object({ content: z.string(), type: z.string() })),
  title: z.string().min(1, 'Title is required'),
  validFrom: z.date(),
  validUntil: z.date(),
});

import z from 'zod';

export const getCohortsForTimetableParamsSchema = z.object({
  timetableId: z.string(),
});

export type GetCohortsForTimetableParamsInput = z.infer<
  typeof getCohortsForTimetableParamsSchema
>;

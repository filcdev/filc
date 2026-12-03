import z from 'zod';

export const timetableSettingSchema = z.object({
  longBreakMinutes: z.number().int().min(0).max(120),
  latePeriodThreshold: z.number().int().min(1).max(20),
  defaultTeacherMaxPerDay: z.number().int().nullable(),
  defaultTeacherMaxPerWeek: z.number().int().nullable(),
});

export const replacePeriodsSchema = z.object({
  periods: z.array(
    z.object({
      id: z.string().optional(),
      period: z.number().int(),
      startTime: z.string(),
      endTime: z.string(),
    })
  ),
});

export const replaceDaysSchema = z.object({
  days: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string(),
      short: z.string(),
      days: z.string().nullable(),
    })
  ),
});

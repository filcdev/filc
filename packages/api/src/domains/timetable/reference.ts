import z from 'zod';

/**
 * The reference data the timetable engine reads, in the wire shape the editor
 * and the core package share. Old text ids stay `z.string()`, the new uuid
 * columns are `z.uuid()`.
 */
export const refSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
});

export const daySchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  index: z.number().int(),
});

export const periodSchema = z.object({
  id: z.string(),
  period: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
});

export const weekSchema = z.object({
  id: z.string(),
  mask: z.enum(['10', '01', '11']),
  name: z.string(),
  short: z.string(),
});

export const teacherSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  short: z.string(),
  color: z.string().nullable(),
  email: z.string().nullable(),
});

export const subjectSchema = refSchema;

export const cohortSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  schoolYear: z.number().int(),
  classroomIds: z.array(z.string()),
});

export const divisionSchema = z.object({
  id: z.uuid(),
  cohortId: z.string(),
  name: z.string(),
  order: z.number().int(),
});

export const groupSchema = z.object({
  id: z.string(),
  cohortId: z.string(),
  divisionId: z.uuid().nullable(),
  name: z.string(),
  order: z.number().int(),
  entireClass: z.boolean(),
  studentCount: z.number().int(),
});

export const classroomSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  building_id: z.string(),
  type_id: z.string().nullable(),
  capacity: z.number().int().nullable(),
});

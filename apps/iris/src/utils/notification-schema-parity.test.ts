import { expect, test } from 'bun:test';

import { classroomRowSchema as navigatorClassroomRowSchema } from '@filcdev/module-navigator/schemas';
import { cohortSelectSchema as schoolCohortSelectSchema } from '@filcdev/module-school/schemas';
import {
  classroomRowSchema as timetableClassroomRowSchema,
  cohortSelectSchema as timetableCohortSelectSchema,
} from '@filcdev/module-timetable/schemas';
import { z } from 'zod';

test('cohort select schema stays in sync between school and timetable', () => {
  expect(z.toJSONSchema(timetableCohortSelectSchema)).toEqual(
    z.toJSONSchema(schoolCohortSelectSchema)
  );
});

test('classroom row schema stays in sync between navigator and timetable', () => {
  expect(z.toJSONSchema(timetableClassroomRowSchema)).toEqual(
    z.toJSONSchema(navigatorClassroomRowSchema)
  );
});

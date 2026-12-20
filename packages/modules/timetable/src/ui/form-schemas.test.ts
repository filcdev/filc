import { expect, test } from 'bun:test';

import { timetableEditSchema, timetableImportSchema } from './form-schemas';

test('timetable import schema requires a file and name', () => {
  expect(
    timetableImportSchema.safeParse({
      file: new File(['xml'], 'timetable.xml'),
      name: 'Spring',
      validFrom: new Date('2026-01-01'),
    }).success
  ).toBe(true);
  expect(
    timetableImportSchema.safeParse({
      file: new File(['xml'], 'timetable.xml'),
      name: '',
      validFrom: new Date('2026-01-01'),
    }).success
  ).toBe(false);
});

test('timetable edit schema accepts valid fields and rejects wrong types', () => {
  expect(timetableEditSchema.safeParse({ name: 'Spring' }).success).toBe(true);
  expect(timetableEditSchema.safeParse({ name: 42 }).success).toBe(false);
});

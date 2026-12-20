import { expect, test } from 'bun:test';

import { newsItemSchema } from './form-schemas';

test('news item schema requires a title and accepts content blocks', () => {
  const valid = newsItemSchema.safeParse({
    cohortIds: [],
    content: [{ content: 'Body', type: 'text' }],
    title: 'Title',
    validFrom: new Date('2026-01-01T00:00:00Z'),
    validUntil: new Date('2026-01-02T00:00:00Z'),
  });
  expect(valid.success).toBe(true);
  expect(
    newsItemSchema.safeParse({
      cohortIds: [],
      content: [],
      title: '',
      validFrom: new Date(),
      validUntil: new Date(),
    }).success
  ).toBe(false);
});

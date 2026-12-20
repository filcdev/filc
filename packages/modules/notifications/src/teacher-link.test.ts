import { afterEach, expect, test } from 'bun:test';

import { sql } from 'drizzle-orm';

import { channelDefaultsForUser } from './channel-defaults';
import { registerTeacherLinkResolver } from './teacher-link';

afterEach(() => {
  registerTeacherLinkResolver(null);
});

test('falls back to the non-teacher default when no resolver is registered', async () => {
  expect(await channelDefaultsForUser('user-1')).toEqual({ email: false });
});

test('asks the registered resolver and returns to fallback after clearing', async () => {
  const asked: string[] = [];
  registerTeacherLinkResolver({
    isTeacherUser: (userId) => {
      asked.push(userId);
      return Promise.resolve(userId === 'teacher-1');
    },
    linkedTeacherExists: () => sql<boolean>`false`,
  });

  expect(await channelDefaultsForUser('teacher-1')).toEqual({ email: true });
  expect(await channelDefaultsForUser('student-1')).toEqual({ email: false });
  expect(asked).toEqual(['teacher-1', 'student-1']);

  registerTeacherLinkResolver(null);
  expect(await channelDefaultsForUser('teacher-1')).toEqual({ email: false });
});

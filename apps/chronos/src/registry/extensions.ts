import { isModuleEnabled } from '@filcdev/kernel/module';
import { registerNavigatorKioskKind } from '@filcdev/module-navigator/public';
import { registerNewsNotificationPreviews } from '@filcdev/module-news/public';
import { registerTeacherLinkResolver } from '@filcdev/module-notifications/public';
import {
  isTeacherUser,
  linkedTeacherExists,
} from '@filcdev/module-school/public';
import { registerTimetableNotificationPreviews } from '@filcdev/module-timetable/public';
import { sql } from 'drizzle-orm';

import { registerModuleAuthHooks } from '@/registry/auth-hooks';
import { registerModulePreferences } from '@/registry/preferences';

/** Install every module-owned auth hook and preference field once at boot. */
export function registerModuleExtensions(): void {
  registerModulePreferences();
  registerModuleAuthHooks();
  registerNavigatorKioskKind();
  registerNewsNotificationPreviews();
  registerTimetableNotificationPreviews();
  registerTeacherLinkResolver({
    isTeacherUser: async (userId) =>
      isModuleEnabled('school') ? isTeacherUser(userId) : false,
    linkedTeacherExists: (userId) =>
      isModuleEnabled('school')
        ? linkedTeacherExists(userId)
        : sql<boolean>`false`,
  });
}

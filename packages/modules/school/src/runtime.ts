import type { ModuleRuntime } from '@filcdev/kernel/module';
import { isModuleEnabled } from '@filcdev/kernel/module';
import { sql } from 'drizzle-orm';

import {
  isTeacherUser,
  linkedTeacherExists,
  registerSchoolAuthHooks,
} from './public';

export const schoolRuntime = {
  authHooks: () => {
    registerSchoolAuthHooks();
  },
  serverExtensions: (host) => {
    host.registerTeacherLinkResolver({
      isTeacherUser: async (userId) =>
        isModuleEnabled('school') ? isTeacherUser(userId) : false,
      linkedTeacherExists: (userId) =>
        isModuleEnabled('school')
          ? linkedTeacherExists(userId)
          : sql<boolean>`false`,
    });
  },
} satisfies ModuleRuntime;

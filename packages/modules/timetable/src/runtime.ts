import type { ModuleRuntime } from '@filcdev/kernel/module';

import { timetableJobs } from './jobs';
import { timetableNotifications } from './notifications';
import { timetablePreferences } from './preferences';
import { registerTimetableNotificationPreviews } from './previews';

export const timetableRuntime = {
  jobs: timetableJobs,
  notifications: timetableNotifications,
  preferences: [timetablePreferences],
  serverExtensions: () => {
    registerTimetableNotificationPreviews();
  },
} satisfies ModuleRuntime;

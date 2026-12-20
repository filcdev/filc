import type { ModuleRuntime } from '@filcdev/kernel/module';

import { notificationsJobs } from './jobs';
import { notificationsPreferences } from './preferences';

export const notificationsRuntime = {
  jobs: notificationsJobs,
  preferences: [notificationsPreferences],
} satisfies ModuleRuntime;

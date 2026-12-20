import type { ModuleRuntime } from '@filcdev/kernel/module';

import { doorlockJobs } from './jobs';
import { doorlockNotifications } from './notifications';

export const doorlockRuntime = {
  jobs: doorlockJobs,
  notifications: doorlockNotifications,
} satisfies ModuleRuntime;

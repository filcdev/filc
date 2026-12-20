import type { ModuleRuntime } from '@filcdev/kernel/module';

import { activityLogJobs } from './jobs';

export const activityLogRuntime = {
  jobs: activityLogJobs,
} satisfies ModuleRuntime;

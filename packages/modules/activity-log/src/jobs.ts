import { cleanUpActivityLogs } from './cleanup';

/** Activity-log scheduled work, merged into the app's Module runtime declaration. */
export const activityLogJobs = [
  {
    callback: cleanUpActivityLogs,
    cron: '@daily',
    name: 'clean-up-activity-logs',
  },
] as const;

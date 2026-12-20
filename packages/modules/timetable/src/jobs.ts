import { cleanupOrphanedCohorts } from './utils/cleanup';

/** Timetable scheduled work, merged into the app's Module runtime declaration. */
export const timetableJobs = [
  {
    callback: async () => {
      await cleanupOrphanedCohorts();
    },
    cron: '@daily',
    name: 'clean-up-orphaned-cohorts',
  },
] as const;

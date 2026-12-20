import { cleanUpOldNotifications } from './cleanup';

/** Notification scheduled work, merged into the app's Module runtime declaration. */
export const notificationsJobs = [
  {
    callback: cleanUpOldNotifications,
    cron: '@daily',
    name: 'clean-up-old-notifications',
  },
] as const;

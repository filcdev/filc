import { cleanUpOldDeviceAuditLogs } from './utils/cards';

/** Doorlock scheduled work, merged into the app's Module runtime declaration. */
export const doorlockJobs = [
  {
    callback: cleanUpOldDeviceAuditLogs,
    cron: '@monthly',
    name: 'clean-up-old-card-audit-logs',
  },
] as const;

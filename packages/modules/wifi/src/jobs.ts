import { cleanUpWifiAuthLogs } from './utils/cleanup';
import { syncSpeedProfiles } from './utils/sync';

/** WiFi scheduled work, merged into the app's Module runtime declaration. */
export const wifiJobs = [
  {
    callback: cleanUpWifiAuthLogs,
    cron: '@monthly',
    name: 'clean-up-wifi-auth-logs',
  },
  {
    callback: syncSpeedProfiles,
    cron: '@hourly',
    name: 'sync-wifi-speed-profiles',
  },
] as const;

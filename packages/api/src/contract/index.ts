import { activityLogContract } from '@filcdev/module-activity-log/contract';
import { adminApiKeysContract } from '@filcdev/module-api-keys/contract';
import { bugReportContract } from '@filcdev/module-bug-report/contract';
import { dashboardContract } from '@filcdev/module-dashboard/contract';
import { doorlockContract } from '@filcdev/module-doorlock/contract';
import { healthContract, pingContract } from '@filcdev/module-health/contract';
import { kioskContract } from '@filcdev/module-kiosk/contract';
import { modulesContract } from '@filcdev/module-modules/contract';
import { navigatorContract } from '@filcdev/module-navigator/contract';
import { newsContract } from '@filcdev/module-news/contract';
import { notificationsContract } from '@filcdev/module-notifications/contract';
import { rolesContract } from '@filcdev/module-roles/contract';
import { schoolContract } from '@filcdev/module-school/contract';
import { themeContract } from '@filcdev/module-theme/contract';
import { timetableContract } from '@filcdev/module-timetable/contract';
import { usersContract } from '@filcdev/module-users/contract';
import { wifiContract } from '@filcdev/module-wifi/contract';
import { oc } from '@orpc/contract';

/**
 * The whole Chronos API: one procedure per endpoint, implemented by
 * `apps/chronos/src/router.ts` and consumed by Iris directly and external
 * clients over the generated OpenAPI document.
 *
 * Each contract installs the shared `apiErrors` map exactly once, at its own
 * definition (`oc.errors(apiErrors).router(...)`). This composition only mounts
 * those contracts, so the error map is never applied a second time here.
 */
export const appContract = oc.router({
  activityLog: activityLogContract,
  adminApiKeys: adminApiKeysContract,
  bugReport: bugReportContract,
  cohort: schoolContract,
  dashboard: dashboardContract,
  doorlock: doorlockContract,
  health: healthContract,
  kiosk: kioskContract,
  modules: modulesContract,
  navigator: navigatorContract,
  news: newsContract,
  notifications: notificationsContract,
  ping: pingContract,
  roles: rolesContract,
  theme: themeContract,
  timetable: timetableContract,
  users: usersContract,
  wifi: wifiContract,
});

export type AppContract = typeof appContract;

import { auditLog } from '@filcdev/module-activity-log/public';
import { activityLogRouter } from '@filcdev/module-activity-log/router';
import { apiKeysRouter } from '@filcdev/module-api-keys/router';
import { bugReportRouter } from '@filcdev/module-bug-report/router';
import { dashboardRouter } from '@filcdev/module-dashboard/router';
import { doorlockRouter } from '@filcdev/module-doorlock/router';
import { healthRouter, pingRouter } from '@filcdev/module-health/router';
import { kioskRouter } from '@filcdev/module-kiosk/router';
import { modulesRouter } from '@filcdev/module-modules/router';
import { navigatorRouter } from '@filcdev/module-navigator/router';
import { newsRouter } from '@filcdev/module-news/router';
import { notificationsRouter } from '@filcdev/module-notifications/router';
import { rolesRouter } from '@filcdev/module-roles/router';
import { schoolRouter } from '@filcdev/module-school/router';
import { themeRouter } from '@filcdev/module-theme/router';
import { timetableRouter } from '@filcdev/module-timetable/router';
import { usersRouter } from '@filcdev/module-users/router';
import { wifiRouter } from '@filcdev/module-wifi/router';

import { moduleGate } from '@/middleware/module-gate';
import { rateLimit } from '@/middleware/rate-limit';
import { base } from '@/orpc';

/**
 * The implemented contract. `base.router` type-checks this object against
 * `appContract`, so a missing, extra or mistyped procedure fails `tsc`.
 *
 * `use(rateLimit)` is the initial middleware for every procedure, so limiting
 * happens before any per-procedure guard — the order the pre-oRPC global
 * `rateLimiter` middleware had.
 */
export const appRouter = base
  .use(auditLog)
  .use(rateLimit)
  .use(moduleGate)
  .router({
    activityLog: activityLogRouter,
    adminApiKeys: apiKeysRouter,
    bugReport: bugReportRouter,
    cohort: schoolRouter,
    dashboard: dashboardRouter,
    doorlock: doorlockRouter,
    health: healthRouter,
    kiosk: kioskRouter,
    modules: modulesRouter,
    navigator: navigatorRouter,
    news: newsRouter,
    notifications: notificationsRouter,
    ping: pingRouter,
    roles: rolesRouter,
    theme: themeRouter,
    timetable: timetableRouter,
    users: usersRouter,
    wifi: wifiRouter,
  });

import type { ModuleManifest } from '@filcdev/kernel/module';
import { activityLogModule } from '@filcdev/module-activity-log/manifest';
import { apiKeysModule } from '@filcdev/module-api-keys/manifest';
import { bugReportModule } from '@filcdev/module-bug-report/manifest';
import { dashboardModule } from '@filcdev/module-dashboard/manifest';
import { doorlockModule } from '@filcdev/module-doorlock/manifest';
import { healthModule } from '@filcdev/module-health/manifest';
import { kioskModule } from '@filcdev/module-kiosk/manifest';
import { modulesModule } from '@filcdev/module-modules/manifest';
import { navigatorModule } from '@filcdev/module-navigator/manifest';
import { newsModule } from '@filcdev/module-news/manifest';
import { notificationsModule } from '@filcdev/module-notifications/manifest';
import { rolesModule } from '@filcdev/module-roles/manifest';
import { schoolModule } from '@filcdev/module-school/manifest';
import { themeModule } from '@filcdev/module-theme/manifest';
import { timetableModule } from '@filcdev/module-timetable/manifest';
import { usersModule } from '@filcdev/module-users/manifest';
import { wifiModule } from '@filcdev/module-wifi/manifest';

/**
 * Extracted module packages and the workspace package each manifest belongs
 * to. The boundary check verifies `dependsOn` matches the package's own
 * `@filcdev/module-*` dependencies, and `packageName` keeps that mapping
 * explicit even when the directory and id differ.
 */
export const extractedModulePackages = [
  {
    directory: 'activity-log',
    manifest: activityLogModule,
    packageName: '@filcdev/module-activity-log',
  },
  {
    directory: 'api-keys',
    manifest: apiKeysModule,
    packageName: '@filcdev/module-api-keys',
  },
  {
    directory: 'bug-report',
    manifest: bugReportModule,
    packageName: '@filcdev/module-bug-report',
  },
  {
    directory: 'dashboard',
    manifest: dashboardModule,
    packageName: '@filcdev/module-dashboard',
  },
  {
    directory: 'doorlock',
    manifest: doorlockModule,
    packageName: '@filcdev/module-doorlock',
  },
  {
    directory: 'health',
    manifest: healthModule,
    packageName: '@filcdev/module-health',
  },
  {
    directory: 'kiosk',
    manifest: kioskModule,
    packageName: '@filcdev/module-kiosk',
  },
  {
    directory: 'modules',
    manifest: modulesModule,
    packageName: '@filcdev/module-modules',
  },
  {
    directory: 'navigator',
    manifest: navigatorModule,
    packageName: '@filcdev/module-navigator',
  },
  {
    directory: 'news',
    manifest: newsModule,
    packageName: '@filcdev/module-news',
  },
  {
    directory: 'notifications',
    manifest: notificationsModule,
    packageName: '@filcdev/module-notifications',
  },
  {
    directory: 'roles',
    manifest: rolesModule,
    packageName: '@filcdev/module-roles',
  },
  {
    directory: 'school',
    manifest: schoolModule,
    packageName: '@filcdev/module-school',
  },
  {
    directory: 'theme',
    manifest: themeModule,
    packageName: '@filcdev/module-theme',
  },
  {
    directory: 'timetable',
    manifest: timetableModule,
    packageName: '@filcdev/module-timetable',
  },
  {
    directory: 'users',
    manifest: usersModule,
    packageName: '@filcdev/module-users',
  },
  {
    directory: 'wifi',
    manifest: wifiModule,
    packageName: '@filcdev/module-wifi',
  },
] as const;

export const moduleManifests: readonly ModuleManifest[] =
  extractedModulePackages.map((entry) => entry.manifest);

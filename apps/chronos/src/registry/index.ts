import { activityLogModule } from '@filcdev/module-activity-log/manifest';
import { activityLogJobs } from '@filcdev/module-activity-log/public';
import { doorlockModule } from '@filcdev/module-doorlock/manifest';
import {
  doorlockJobs,
  doorlockNotifications,
} from '@filcdev/module-doorlock/public';
import { newsModule } from '@filcdev/module-news/manifest';
import { newsNotifications } from '@filcdev/module-news/public';
import { notificationsModule } from '@filcdev/module-notifications/manifest';
import { notificationsJobs } from '@filcdev/module-notifications/public';
import { timetableModule } from '@filcdev/module-timetable/manifest';
import {
  timetableJobs,
  timetableNotifications,
} from '@filcdev/module-timetable/public';
import { wifiModule } from '@filcdev/module-wifi/manifest';
import { wifiJobs } from '@filcdev/module-wifi/public';

import { moduleManifests } from '@/registry/manifests';
import type { Module } from '@/registry/module';

/**
 * The single module registry: every manifest (extracted packages + app-local
 * modules) merged with the optional runtime behaviour it declares.
 *
 * `src/router.ts` deliberately still spells each feature out in a literal so
 * `base.router({...})` fails to compile when a procedure is missing, extra or
 * mistyped; the manifest's `routeKeys` is checked against the contract/router
 * keys by `check-modules.ts`.
 *
 * Tables live in `src/registry/schemas.ts` instead, which the database can
 * import without dragging runtime behaviour in with it.
 */
const activityLogRuntimeModule = {
  ...activityLogModule,
  jobs: activityLogJobs,
} satisfies Module;

const doorlockRuntimeModule = {
  ...doorlockModule,
  jobs: doorlockJobs,
  notifications: doorlockNotifications,
} satisfies Module;

const wifiRuntimeModule = {
  ...wifiModule,
  jobs: wifiJobs,
} satisfies Module;

const newsRuntimeModule = {
  ...newsModule,
  notifications: newsNotifications,
} satisfies Module;

const timetableRuntimeModule = {
  ...timetableModule,
  jobs: timetableJobs,
  notifications: timetableNotifications,
} satisfies Module;

const notificationsRuntimeModule = {
  ...notificationsModule,
  jobs: notificationsJobs,
} satisfies Module;

const runtimeModules = new Map<string, Module>(
  [
    activityLogRuntimeModule,
    doorlockRuntimeModule,
    newsRuntimeModule,
    notificationsRuntimeModule,
    timetableRuntimeModule,
    wifiRuntimeModule,
  ].map((module) => [module.id, module])
);

export const modules: readonly Module[] = moduleManifests.map((manifest) => {
  const runtime = runtimeModules.get(manifest.id);
  return runtime ? { ...manifest, ...runtime } : { ...manifest };
});

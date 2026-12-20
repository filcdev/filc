import type { ModuleManifest } from '@filcdev/kernel/module';

/** The automatic/domain audit log module. */
export const activityLogModule = {
  dependsOn: [],
  id: 'activity-log',
  required: true,
  routeKeys: ['activityLog'],
} as const satisfies ModuleManifest;

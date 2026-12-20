import type { ModuleManifest } from '@filcdev/kernel/module';

/** Admin dashboard statistics; reads school and timetable data. */
export const dashboardModule = {
  dependsOn: ['school', 'timetable'],
  id: 'dashboard',
  required: false,
  routeKeys: ['dashboard'],
} as const satisfies ModuleManifest;

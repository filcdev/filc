import type { ModuleManifest } from '@filcdev/kernel/module';

/** School structure and people: buildings, rooms, cohorts, groups and teachers. */
export const schoolModule = {
  dependsOn: [],
  id: 'school',
  required: false,
  routeKeys: ['cohort'],
} as const satisfies ModuleManifest;

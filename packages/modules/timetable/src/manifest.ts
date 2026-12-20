import type { ModuleManifest } from '@filcdev/kernel/module';

/** Timetables, lessons, substitutions, moved lessons and teachers. */
export const timetableModule = {
  dependsOn: ['notifications', 'school'],
  id: 'timetable',
  required: false,
  routeKeys: ['timetable'],
} as const satisfies ModuleManifest;

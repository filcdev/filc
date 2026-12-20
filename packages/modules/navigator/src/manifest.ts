import type { ModuleManifest } from '@filcdev/kernel/module';

/** Indoor navigator: campus graph, admin editor, translations and kiosk UI. */
export const navigatorModule = {
  dependsOn: ['school', 'kiosk', 'timetable'],
  id: 'navigator',
  required: false,
  routeKeys: ['navigator'],
} as const satisfies ModuleManifest;

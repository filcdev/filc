import type { ModuleManifest } from '@filcdev/kernel/module';

/** Site theme and the seasonal schedule. */
export const themeModule = {
  dependsOn: [],
  id: 'theme',
  required: false,
  routeKeys: ['theme'],
} as const satisfies ModuleManifest;

import type { ModuleManifest } from '@filcdev/kernel/module';

/** Admin API for listing and toggling module runtime state. */
export const modulesModule = {
  dependsOn: [],
  id: 'modules',
  required: true,
  routeKeys: ['modules'],
} as const satisfies ModuleManifest;

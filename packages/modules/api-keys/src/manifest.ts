import type { ModuleManifest } from '@filcdev/kernel/module';

/** Admin view over every user's API keys. */
export const apiKeysModule = {
  dependsOn: [],
  id: 'api-keys',
  required: false,
  routeKeys: ['adminApiKeys'],
} as const satisfies ModuleManifest;

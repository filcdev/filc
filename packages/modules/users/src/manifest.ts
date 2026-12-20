import type { ModuleManifest } from '@filcdev/kernel/module';

/** User administration and avatars; core for identity management. */
export const usersModule = {
  dependsOn: [],
  id: 'users',
  required: true,
  routeKeys: ['users'],
} as const satisfies ModuleManifest;

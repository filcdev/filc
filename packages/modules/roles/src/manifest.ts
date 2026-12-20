import type { ModuleManifest } from '@filcdev/kernel/module';

/** Role and permission administration; core for RBAC operation. */
export const rolesModule = {
  dependsOn: [],
  id: 'roles',
  required: true,
  routeKeys: ['roles'],
} as const satisfies ModuleManifest;

import type { ModuleManifest } from '@filcdev/kernel/module';

/** The readiness and connectivity diagnostics module (`/health`, `/ping*`). */
export const healthModule = {
  dependsOn: [],
  id: 'health',
  required: true,
  routeKeys: ['health', 'ping'],
} as const satisfies ModuleManifest;

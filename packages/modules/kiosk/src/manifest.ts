import type { ModuleManifest } from '@filcdev/kernel/module';

/** Kiosk registry and kiosk-facing feeds. */
export const kioskModule = {
  dependsOn: [],
  id: 'kiosk',
  required: false,
  routeKeys: ['kiosk'],
} as const satisfies ModuleManifest;

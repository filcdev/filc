import type { ModuleManifest } from '@filcdev/kernel/module';

/** WiFi administration and RADIUS authorization. */
export const wifiModule = {
  dependsOn: [],
  id: 'wifi',
  required: false,
  routeKeys: ['wifi'],
} as const satisfies ModuleManifest;

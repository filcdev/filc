import type { ModuleManifest } from '@filcdev/kernel/module';

/** The aegis door lock: cards, devices, logs and the device WebSocket. */
export const doorlockModule = {
  dependsOn: ['notifications'],
  id: 'doorlock',
  required: false,
  routeKeys: ['doorlock'],
} as const satisfies ModuleManifest;

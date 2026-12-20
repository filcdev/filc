import type { ModuleManifest } from '@filcdev/kernel/module';

/** Notification inbox, preferences, delivery engine and unsubscribe pages. */
export const notificationsModule = {
  dependsOn: [],
  id: 'notifications',
  required: false,
  routeKeys: ['notifications'],
} as const satisfies ModuleManifest;

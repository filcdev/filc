import type { ModuleManifest } from '@filcdev/kernel/module';

/** Announcements, blog posts and system messages. */
export const newsModule = {
  dependsOn: ['kiosk', 'notifications', 'school'],
  id: 'news',
  required: false,
  routeKeys: ['news'],
} as const satisfies ModuleManifest;

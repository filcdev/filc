import type { ModuleRuntime } from '@filcdev/kernel/module';

import { newsNotifications } from './notifications';
import { registerNewsNotificationPreviews } from './previews';

export const newsRuntime = {
  notifications: newsNotifications,
  serverExtensions: () => {
    registerNewsNotificationPreviews();
  },
} satisfies ModuleRuntime;

import type { IrisModuleSettingsPane } from '@filcdev/iris-runtime/settings';
import { Bell } from 'lucide-react';

import { NotificationsPane } from './notifications-pane';

/** Settings-dialog pane owned by the notifications module. */
export const moduleSettings = [
  {
    component: NotificationsPane,
    icon: Bell,
    id: 'notifications',
    labelKey: 'preferences.notifications',
    order: 5,
  },
] as const satisfies readonly IrisModuleSettingsPane[];

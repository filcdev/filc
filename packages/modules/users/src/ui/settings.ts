import type { IrisModuleSettingsPane } from '@filcdev/iris-runtime/settings';
import { CircleUserRound } from 'lucide-react';

import { ProfilePane } from './profile-pane';

/** Settings-dialog pane owned by the users module. */
export const moduleSettings = [
  {
    component: ProfilePane,
    icon: CircleUserRound,
    id: 'profile',
    labelKey: 'profile.title',
    order: 1,
  },
] as const satisfies readonly IrisModuleSettingsPane[];

import type { IrisModuleSettingsPane } from '@filcdev/iris-runtime/settings';
import { Users } from 'lucide-react';

import { GroupsPane } from './groups-pane';

/** Settings-dialog pane owned by the timetable module. */
export const moduleSettings = [
  {
    component: GroupsPane,
    icon: Users,
    id: 'groups',
    labelKey: 'preferences.myGroups',
    order: 4,
  },
] as const satisfies readonly IrisModuleSettingsPane[];

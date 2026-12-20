import type { IrisModuleSettingsPane } from '@filcdev/iris-runtime/settings';
import { KeyRound } from 'lucide-react';

import { ApiKeysPane } from './api-keys-pane';

/** Settings-dialog pane owned by the api-keys module. */
export const moduleSettings = [
  {
    component: ApiKeysPane,
    icon: KeyRound,
    id: 'apiKeys',
    labelKey: 'apiKeys.title',
    order: 6,
  },
] as const satisfies readonly IrisModuleSettingsPane[];

import type { ModuleRuntime } from '@filcdev/kernel/module';

import { registerNavigatorKioskKind } from './kiosk-kind';

export const navigatorRuntime = {
  serverExtensions: () => {
    registerNavigatorKioskKind();
  },
} satisfies ModuleRuntime;

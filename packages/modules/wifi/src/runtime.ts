import type { ModuleRuntime } from '@filcdev/kernel/module';

import { registerWifiAuthHooks } from './auth-hooks';
import { wifiEnv } from './env';
import { wifiJobs } from './jobs';

export const wifiRuntime = {
  authHooks: () => {
    registerWifiAuthHooks();
  },
  available: () => wifiEnv.wifiEnabled,
  jobs: wifiJobs,
} satisfies ModuleRuntime;

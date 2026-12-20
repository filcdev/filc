import { serviceUnavailable } from '@filcdev/kernel/http';
import { isModuleEnabled, refreshModuleState } from '@filcdev/kernel/module';

import { wifiBase } from './base';
import { wifiEnv } from './env';

/**
 * Every WiFi procedure except `status` is unavailable while the module is off.
 * `status` is gated by the global module gate like the rest, but keeps this
 * deployment-kill-switch check as a defense in depth.
 */
export const requireWifiEnabled = wifiBase.middleware(async ({ next }) => {
  await refreshModuleState();
  if (!wifiEnv.wifiEnabled || !isModuleEnabled('wifi')) {
    throw serviceUnavailable('WiFi is disabled.');
  }
  return next();
});

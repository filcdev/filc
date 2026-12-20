import { isModuleEnabledFresh } from '@filcdev/kernel/module';

import { wifiBase as base } from '../base';
import { wifiEnv } from '../env';

export const wifiStatus = base.status.handler(async () => ({
  enabled: await isModuleEnabledFresh('wifi'),
  ssid: wifiEnv.wifiSsid || null,
}));

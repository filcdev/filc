import { defineEnvFragment, envBoolean, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

const MIN_PORT = 1;
const MAX_PORT = 65_535;

/**
 * WiFi-owned environment fragment: the deployment switch, RADIUS secrets and
 * UniFi controller settings belong to the wifi module.
 */
export const wifiEnvFragment = defineEnvFragment({
  CHRONOS_FREERADIUS_IP: z.string().optional(),
  CHRONOS_FREERADIUS_SHARED_SECRET: z.string().optional(),
  CHRONOS_WIFI_CA_CERT_PATH: z.string().optional(),
  CHRONOS_WIFI_CONTROLLER_PROVIDER: z.enum(['none', 'unifi']).default('none'),
  CHRONOS_WIFI_ENABLED: envBoolean.default(false),
  CHRONOS_WIFI_ENCRYPTION_SECRET: z.string().optional(),
  CHRONOS_WIFI_SSID: z.string().optional(),
  UNIFI_HOST: z.string().optional(),
  UNIFI_INSECURE_TLS: envBoolean.default(false),
  UNIFI_PASSWORD: z.string().optional(),
  UNIFI_PORT: z.coerce.number().min(MIN_PORT).max(MAX_PORT).default(8443),
  UNIFI_USERNAME: z.string().optional(),
});

export const wifiEnv = moduleEnv(wifiEnvFragment);

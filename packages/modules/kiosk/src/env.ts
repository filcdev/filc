import { defineEnvFragment, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

/**
 * Kiosk-owned environment fragment: public kiosk feeds have their own external
 * API credentials and location, composed by the kernel at boot.
 */
export const kioskEnvFragment = defineEnvFragment({
  CHRONOS_BKK_API_KEY: z.string().optional(),
  CHRONOS_KIOSK_WEATHER_LOCATION: z
    .string()
    .default('47.50535837979173,19.090123083749727'),
  CHRONOS_WEATHER_API_KEY: z.string().optional(),
});

export const kioskEnv = moduleEnv(kioskEnvFragment);

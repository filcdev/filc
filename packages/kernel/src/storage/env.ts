import { defineEnvFragment, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

/** Shared object-storage (S3) configuration used by image-serving modules. */
export const storageEnvFragment = defineEnvFragment({
  CHRONOS_S3_ACCESS_KEY_ID: z.string().optional(),
  CHRONOS_S3_BUCKET: z.string().optional(),
  CHRONOS_S3_ENDPOINT: z.url().optional(),
  CHRONOS_S3_REGION: z.string().default('garage'),
  CHRONOS_S3_SECRET_ACCESS_KEY: z.string().optional(),
});

export const storageEnv = moduleEnv(storageEnvFragment);

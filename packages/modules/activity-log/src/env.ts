import { defineEnvFragment, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

/** Activity-log-owned environment fragment: audit retention policy. */
export const activityLogEnvFragment = defineEnvFragment({
  // Audit rows older than this many days are removed by the daily cleanup job.
  CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: z.coerce
    .number()
    .int()
    .min(1)
    .default(180),
});

export const activityLogEnv = moduleEnv(activityLogEnvFragment);

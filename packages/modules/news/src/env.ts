import { defineEnvFragment, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

/** News-owned notification delivery delays for announcements, system messages and blog posts. */
export const newsEnvFragment = defineEnvFragment({
  CHRONOS_NOTIFICATION_DELAY_ANNOUNCEMENT: z.coerce
    .number()
    .int()
    .min(0)
    .default(60),
  CHRONOS_NOTIFICATION_DELAY_BLOG_POST: z.coerce
    .number()
    .int()
    .min(0)
    .default(60),
  CHRONOS_NOTIFICATION_DELAY_SYSTEM_MESSAGE: z.coerce
    .number()
    .int()
    .min(0)
    .default(60),
});

export const newsEnv = moduleEnv(newsEnvFragment);

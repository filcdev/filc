import { defineEnvFragment, moduleEnv } from '@filcdev/kernel/env';
import z from 'zod';

/** Timetable-owned notification delivery delays for substitutions and moved lessons. */
export const timetableEnvFragment = defineEnvFragment({
  // Debounced types: an edit inside the window cancels and re-arms the timer,
  // so the window has to be at least one second. Zero would fire on the next
  // timer tick and defeat the debounce entirely.
  CHRONOS_NOTIFICATION_DELAY_MOVED_LESSON: z.coerce
    .number()
    .int()
    .min(1)
    .default(60),
  CHRONOS_NOTIFICATION_DELAY_SUBSTITUTION: z.coerce
    .number()
    .int()
    .min(1)
    .default(60),
});

export const timetableEnv = moduleEnv(timetableEnvFragment);

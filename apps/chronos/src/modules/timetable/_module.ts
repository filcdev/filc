import type { Module, ModuleJob } from '@/modules/module';
import { timetableNotifications } from '@/modules/timetable/_notifications';
import { cleanUpOldGenerationRuns } from '@/modules/timetable/generation/retention';

/**
 * The timetable: lessons, substitutions and moved lessons, and the four
 * notifications it raises. The daily cleanup job is gone in v0
 * (`validation.md` V8); generation runs are trimmed on the same daily tick.
 *
 * `immediate` runs the retention callback once at boot as well, which is what
 * turns a `running` row left by the previous process into `failed`
 * (`generator.md`).
 */
type ImmediateJob = ModuleJob & { immediate: boolean };

const jobs: ImmediateJob[] = [
  {
    callback: cleanUpOldGenerationRuns,
    cron: '@daily',
    immediate: true,
    name: 'clean-up-old-generation-runs',
  },
];

export const timetableModule = {
  jobs,
  notifications: timetableNotifications,
} satisfies Module;

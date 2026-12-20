import { requireAuthentication } from '@filcdev/kernel/guards';
import {
  getUserModulePreferences,
  updateUserModulePreferences,
} from '@filcdev/kernel/preferences-store';

import { timetableBase as base } from '../base';
import { timetableSettingsSchema } from '../schemas';

export const getTimetableSettings = base.settings
  .use(requireAuthentication)
  .handler(async ({ context }) => {
    const settings = await getUserModulePreferences(
      context.session.userId,
      'timetable'
    );
    return timetableSettingsSchema.parse(settings);
  });

export const updateTimetableSettings = base.updateSettings
  .use(requireAuthentication)
  .handler(async ({ context, input }) => {
    const settings = await updateUserModulePreferences(
      context.session.userId,
      'timetable',
      input
    );
    return timetableSettingsSchema.parse(settings);
  });

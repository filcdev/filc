import type { ChronosContext } from '@filcdev/kernel/context';
import { requireAuthentication } from '@filcdev/kernel/guards';
import {
  getUserModulePreferences,
  updateUserModulePreferences,
} from '@filcdev/kernel/preferences-store';
import { implement } from '@orpc/server';

import { themeContract } from './contract';
import { themeSettingsSchema } from './schemas';

const base = implement(themeContract).$context<ChronosContext>();

export const getThemeSettings = base.settings
  .use(requireAuthentication)
  .handler(async ({ context }) => {
    const settings = await getUserModulePreferences(
      context.session.userId,
      'theme'
    );
    return themeSettingsSchema.parse(settings);
  });

export const updateThemeSettings = base.updateSettings
  .use(requireAuthentication)
  .handler(async ({ context, input }) => {
    const settings = await updateUserModulePreferences(
      context.session.userId,
      'theme',
      input
    );
    return themeSettingsSchema.parse(settings);
  });

import type { ChronosContext } from '@filcdev/kernel/context';
import { requireAuthentication } from '@filcdev/kernel/guards';
import { CORE_PREFERENCE_DEFAULTS } from '@filcdev/kernel/preferences';
import {
  getUserLanguage,
  updateUserLanguage,
} from '@filcdev/kernel/preferences-store';
import { implement } from '@orpc/server';

import { usersContract } from './contract';

const base = implement(usersContract).$context<ChronosContext>();

export const getUsersSettings = base.settings
  .use(requireAuthentication)
  .handler(async ({ context }) => {
    const language =
      (await getUserLanguage(context.session.userId)) ??
      CORE_PREFERENCE_DEFAULTS.language;
    return { language };
  });

export const updateUsersSettings = base.updateSettings
  .use(requireAuthentication)
  .handler(async ({ context, input }) => ({
    language: await updateUserLanguage(context.session.userId, input.language),
  }));

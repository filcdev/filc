import type { ModuleRuntime } from '@filcdev/kernel/module';

import { themePreferences } from './public';

export const themeRuntime = {
  preferences: [themePreferences],
} satisfies ModuleRuntime;

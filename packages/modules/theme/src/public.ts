import {
  type PreferenceModuleDefinition,
  registerPreferenceModule,
} from '@filcdev/kernel/preferences';

import { colorSchemeSchema } from './schemas';

export { colorSchemeSchema } from './schemas';

const requireString = (value: unknown) => {
  if (typeof value !== 'string') {
    throw new Error('Expected a string preference value');
  }
  return value;
};

/** Theme owns the palette and seasonal skin preference fields. */
export const themePreferences: PreferenceModuleDefinition = {
  defaults: {
    colorScheme: 'default',
    siteThemeAcknowledged: null,
    siteThemeEnabled: true,
    theme: 'system',
  },
  moduleId: 'theme',
  parse: (stored) => ({
    colorScheme: colorSchemeSchema.catch('default').parse(stored.colorScheme),
    siteThemeAcknowledged:
      stored.siteThemeAcknowledged === null ||
      typeof stored.siteThemeAcknowledged === 'string'
        ? stored.siteThemeAcknowledged
        : null,
    siteThemeEnabled:
      typeof stored.siteThemeEnabled === 'boolean'
        ? stored.siteThemeEnabled
        : true,
    theme: typeof stored.theme === 'string' ? stored.theme : 'system',
  }),
  validate: (incoming) => {
    const values: Record<string, unknown> = {};
    if ('colorScheme' in incoming) {
      values.colorScheme = colorSchemeSchema.parse(incoming.colorScheme);
    }
    if ('theme' in incoming) {
      values.theme = requireString(incoming.theme);
    }
    if ('siteThemeAcknowledged' in incoming) {
      const acknowledged = incoming.siteThemeAcknowledged;
      if (acknowledged !== null && typeof acknowledged !== 'string') {
        throw new Error('Expected a string or null');
      }
      values.siteThemeAcknowledged = acknowledged;
    }
    if ('siteThemeEnabled' in incoming) {
      if (typeof incoming.siteThemeEnabled !== 'boolean') {
        throw new Error('Expected a boolean');
      }
      values.siteThemeEnabled = incoming.siteThemeEnabled;
    }
    return values;
  },
};

/** Register the theme preference payload definition. */
export function registerThemePreferences(): void {
  registerPreferenceModule(themePreferences);
}

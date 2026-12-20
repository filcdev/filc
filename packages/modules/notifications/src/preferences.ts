import {
  type PreferenceModuleDefinition,
  registerPreferenceModule,
} from '@filcdev/kernel/preferences';

import { notificationPreferencesSchema } from './schemas';
import {
  applyPreferencesPatch,
  completePreferences,
  type NotificationPreferences,
} from './types';

/**
 * Notifications owns the `notificationPreferences` payload's shape and patch
 * semantics (partial patches complete the stored record first, and a legacy
 * `channelsEnabled: false` still resolves to email off).
 */
export const notificationsPreferences: PreferenceModuleDefinition = {
  defaults: { notificationPreferences: {} },
  merge: (stored, incoming) => {
    if (!('notificationPreferences' in incoming)) {
      return stored;
    }
    return {
      notificationPreferences: applyPreferencesPatch(
        (stored.notificationPreferences as
          Partial<NotificationPreferences> | undefined) ?? {},
        incoming.notificationPreferences as Partial<NotificationPreferences>
      ),
    };
  },
  moduleId: 'notifications',
  parse: (stored) => ({
    notificationPreferences: completePreferences(
      stored.notificationPreferences as
        Partial<NotificationPreferences> | null | undefined
    ),
  }),
  validate: (incoming) => {
    if (!('notificationPreferences' in incoming)) {
      return {};
    }
    return {
      notificationPreferences: notificationPreferencesSchema
        .partial()
        .parse(incoming.notificationPreferences),
    };
  },
};

/** Register the notifications preference payload definition. */
export function registerNotificationsPreferences(): void {
  registerPreferenceModule(notificationsPreferences);
}

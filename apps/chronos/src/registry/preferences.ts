import { registerNotificationsPreferences } from '@filcdev/module-notifications/public';
import { registerThemePreferences } from '@filcdev/module-theme/public';
import { registerTimetablePreferences } from '@filcdev/module-timetable/public';

/**
 * Compose every module's module-scoped preference payload registrations.
 * Kernel owns the table, core language and helpers; this app-level wiring is
 * the only place that knows which modules register their payload definitions.
 */
export function registerModulePreferences(): void {
  registerNotificationsPreferences();
  registerThemePreferences();
  registerTimetablePreferences();
}

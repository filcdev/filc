import { registerKioskKind } from '@filcdev/module-kiosk/public';

import { navigatorKioskConfigSchema } from './schemas';

/**
 * Register the navigator kiosk kind with the kiosk module. Availability is
 * checked dynamically against the navigator module state, so a disabled
 * navigator rejects navigator kiosk config/create/heartbeat while TV kiosks
 * keep working.
 */
export function registerNavigatorKioskKind(): void {
  registerKioskKind({
    kind: 'navigator',
    moduleId: 'navigator',
    schema: navigatorKioskConfigSchema,
  });
}

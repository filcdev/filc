import { doorlockSchema } from '@filcdev/module-doorlock/schema';
import { kioskSchema } from '@filcdev/module-kiosk/schema';
import { navigatorSchema } from '@filcdev/module-navigator/schema';
import { newsSchema } from '@filcdev/module-news/schema';
import { notificationsSchema } from '@filcdev/module-notifications/schema';
import { schoolSchema } from '@filcdev/module-school/schema';
import { themeSchema } from '@filcdev/module-theme/schema';
import { timetableSchema } from '@filcdev/module-timetable/schema';
import { wifiSchema } from '@filcdev/module-wifi/schema';

/**
 * Every module's tables, merged into the one schema map Drizzle is built from.
 *
 * This list is separate from `modules` because it has to be importable on its
 * own: `src/database/index.ts` constructs `db` at module load, so pulling it
 * in must not drag a module's notification handlers — and through them the
 * notification engine, which queries `db` — back into the cycle. Schema files
 * import nothing but other schemas and the column helpers, so this list stays
 * a leaf.
 *
 * A module with tables adds itself here; a module with scheduled work or
 * notifications adds itself to `modules`.
 */
export const moduleSchemas = {
  ...doorlockSchema,
  ...kioskSchema,
  ...navigatorSchema,
  ...newsSchema,
  ...notificationsSchema,
  ...schoolSchema,
  ...themeSchema,
  ...timetableSchema,
  ...wifiSchema,
};

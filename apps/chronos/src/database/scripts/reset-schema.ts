import { apiKeySchema } from '@filcdev/kernel/database/schema/api-keys';
import { authenticationSchema } from '@filcdev/kernel/database/schema/authentication';
import { authorizationSchema } from '@filcdev/kernel/database/schema/authorization';
import { activityLogSchema } from '@filcdev/module-activity-log/schema';
import { doorlockSchema } from '@filcdev/module-doorlock/schema';
import { schoolSchema } from '@filcdev/module-school/schema';
import { timetableSchema } from '@filcdev/module-timetable/schema';
import { wifiSchema } from '@filcdev/module-wifi/schema';

/**
 * Tables wiped by the dev reset script. Audit history is always cleared: a
 * reset is meant to leave a clean database, and the reset's own audit row is
 * written afterwards.
 */
export const buildResetSchema = (nukeAuth: boolean) => ({
  ...(nukeAuth ? authenticationSchema : {}),
  ...(nukeAuth ? authorizationSchema : {}),
  ...(nukeAuth ? apiKeySchema : {}),
  ...activityLogSchema,
  ...doorlockSchema,
  ...schoolSchema,
  ...timetableSchema,
  ...wifiSchema,
});

import { configureEnv } from '@filcdev/kernel/env';
import { storageEnvFragment } from '@filcdev/kernel/storage';
import { activityLogEnvFragment } from '@filcdev/module-activity-log/env';
import { kioskEnvFragment } from '@filcdev/module-kiosk/env';
import { newsEnvFragment } from '@filcdev/module-news/env';
import { notificationsEnvFragment } from '@filcdev/module-notifications/env';
import { timetableEnvFragment } from '@filcdev/module-timetable/env';
import { wifiEnvFragment } from '@filcdev/module-wifi/env';

/**
 * Module-owned env fragments composed by the kernel. Imported for its side
 * effect as the first import of the Chronos entrypoint, before any module reads
 * `env`.
 */
configureEnv([
  activityLogEnvFragment,
  kioskEnvFragment,
  newsEnvFragment,
  notificationsEnvFragment,
  storageEnvFragment,
  timetableEnvFragment,
  wifiEnvFragment,
]);

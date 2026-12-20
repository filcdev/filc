import { permissions } from '@filcdev/kernel/contracts/permissions';

/** Every permission that grants access to some admin UI surface. */
export const ADMIN_UI_PERMISSIONS = [
  permissions.importTimetable,
  permissions.substitutionCreate,
  permissions.movedLessonCreate,
  permissions.announcementsCreate,
  permissions.systemMessagesManage,
  permissions.doorlockStatsRead,
  permissions.doorlockDevicesRead,
  permissions.doorlockCardsRead,
  permissions.doorlockLogsRead,
  permissions.usersRead,
  permissions.rolesRead,
  permissions.modulesManage,
  permissions.bugReportsRead,
  permissions.bugReportsWrite,
] as const;

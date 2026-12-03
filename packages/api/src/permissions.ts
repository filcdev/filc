/**
 * Canonical permission vocabulary for the Filc platform.
 *
 * These strings are the contract between Chronos (`requireAuthorization`)
 * and every client app (UI gating). They are also stored in the `roles`
 * table as role capability entries, so existing values must never be
 * renamed without a data migration.
 */
export const permissions = {
  activityLogRead: 'activity-log:read',
  announcementsCreate: 'announcements:create',
  bugReportsRead: 'bug-reports:read',
  bugReportsWrite: 'bug-reports:write',
  campusManage: 'campus:manage',
  doorlockCardsRead: 'doorlock:cards:read',
  doorlockCardsWrite: 'doorlock:cards:write',
  doorlockDevicesRead: 'doorlock:devices:read',
  doorlockDevicesWrite: 'doorlock:devices:write',
  doorlockLogsRead: 'doorlock:logs:read',
  doorlockStatsRead: 'doorlock:stats:read',
  kiosksManage: 'kiosks:manage',
  movedLessonCreate: 'movedLesson:create',
  movedLessonDelete: 'movedLesson:delete',
  movedLessonUpdate: 'movedLesson:update',
  navigatorManage: 'navigator:manage',
  newsBlogsManage: 'news:blogs',
  rolesManage: 'roles:manage',
  rolesRead: 'roles:read',
  siteThemeManage: 'site-theme:manage',
  substitutionCreate: 'substitution:create',
  substitutionDelete: 'substitution:delete',
  substitutionUpdate: 'substitution:update',
  systemMessagesManage: 'system-messages:manage',
  teacherManage: 'teacher:manage',
  timetableEdit: 'timetable:edit',
  timetableGenerate: 'timetable:generate',
  timetablePublish: 'timetable:publish',
  timetableSettings: 'timetable:settings',
  usersManage: 'users:manage',
  usersRead: 'users:read',
  wifiRead: 'wifi:read',
  wifiWrite: 'wifi:write',
} as const;

export type Permission = (typeof permissions)[keyof typeof permissions];

import { afterAll, describe, expect, mock, test } from 'bun:test';

import { getTableName } from 'drizzle-orm';

const previews = new Map<
  string,
  { moduleId: string | undefined; provider: { resolve: unknown } }
>();
const registeredModules: Array<{
  defaults: Record<string, unknown>;
  moduleId: string;
}> = [];
const noop = () => undefined;

await mock.module('./env', () => ({
  timetableEnv: {
    notificationDelayMovedLesson: 60,
    notificationDelaySubstitution: 60,
  },
}));
await mock.module('@filcdev/kernel/db', () => ({ db: {} }));
await mock.module('@filcdev/kernel/preferences', () => ({
  registerPreferenceModule: (definition: {
    defaults: Record<string, unknown>;
    moduleId: string;
  }) => {
    registeredModules.push(definition);
  },
}));
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: noop,
    error: noop,
    info: noop,
    trace: noop,
    warn: noop,
    warning: noop,
  }),
}));
await mock.module('@filcdev/module-notifications/public', () => ({
  WEEKDAY_NAMES_EN: [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ],
  WEEKDAY_NAMES_HU: [
    'Vasárnap',
    'Hétfő',
    'Kedd',
    'Szerda',
    'Csütörtök',
    'Péntek',
    'Szombat',
  ],
  createTranslator: () => (key: string, options?: Record<string, unknown>) =>
    options ? `${key} ${Object.values(options).join(' ')}` : key,
  formatMailDate: (date: Date) => date.toISOString().slice(0, 10),
  formatMailDateWithWeekday: (date: Date) => date.toISOString().slice(0, 10),
  normalizeLocale: (locale?: string) =>
    (locale ?? '').trim().toLowerCase().split('-')[0] === 'en' ? 'en' : 'hu',
  periodLabel: (period: number | string) => String(period),
  weekdayOn: (index: number) => String(index),
  cancelPendingNotification: noop,
  dispatchImmediateNotification: () => Promise.resolve(undefined),
  dispatchPendingNotification: () => Promise.resolve(undefined),
  enrichUsersWithLanguage: () => Promise.resolve([]),
  registerNotificationPreview: (
    type: string,
    provider: { resolve: unknown },
    moduleId?: string
  ) => {
    previews.set(type, { moduleId, provider });
  },
  resolveAudienceByCohortIds: () => Promise.resolve([]),
  resolveAudienceForUser: () => Promise.resolve([]),
  uniqueStrings: (values: unknown[]) => [
    ...new Set(
      values.filter((value): value is string => typeof value === 'string')
    ),
  ],
}));

const timetablePublic = await import('./public');
const schema = await import('./server/schema');

afterAll(() => {
  mock.restore();
});

describe('timetable public surface', () => {
  test('owns the timetable tables unchanged', () => {
    expect(
      Object.values(schema.timetableSchema)
        .map((table) => getTableName(table))
        .sort()
    ).toEqual([
      'cohort_timetable_mtm',
      'day_definition',
      'lesson',
      'lesson_cohort_mtm',
      'moved_lesson',
      'moved_lesson_lesson_mtm',
      'period',
      'subject',
      'substitution',
      'substitution_lesson_mtm',
      'term_definition',
      'timetable',
      'user_group',
      'week_definition',
    ]);
  });

  test('exports the daily orphan cleanup job', () => {
    expect(
      timetablePublic.timetableJobs.map((job) => [job.name, job.cron])
    ).toEqual([['clean-up-orphaned-cohorts', '@daily']]);
    expect(typeof timetablePublic.timetableJobs[0]?.callback).toBe('function');
  });

  test('registers the five notification handlers with their preferences', () => {
    expect(
      timetablePublic.timetableNotifications
        .map((handler) => handler.type)
        .sort()
    ).toEqual([
      'cohort_reselection_required',
      'moved_lesson',
      'moved_lesson_teacher',
      'substitution',
      'substitution_teacher',
    ]);
    const substitution = timetablePublic.timetableNotifications.find(
      (handler) => handler.type === 'substitution'
    );
    expect(substitution?.preferenceKey).toBe('substitution');
    expect(substitution?.getDelay()).toBe(60);
    const content = substitution?.buildContent(
      { date: new Date('2026-09-03'), lessons: [] },
      'en'
    );
    expect(content?.title.length).toBeGreaterThan(0);
    const reselect = timetablePublic.timetableNotifications.find(
      (handler) => handler.type === 'cohort_reselection_required'
    );
    expect(reselect?.getDelay()).toBe(0);
  });

  test('registers preview providers for substitution and moved-lesson types', () => {
    timetablePublic.registerTimetableNotificationPreviews();
    expect([...previews.keys()].sort()).toEqual([
      'moved_lesson',
      'moved_lesson_teacher',
      'substitution',
      'substitution_teacher',
    ]);
    for (const entry of previews.values()) {
      expect(entry.moduleId).toBe('timetable');
    }
  });

  test('registers the timetable preference module payload', () => {
    registeredModules.length = 0;
    timetablePublic.registerTimetablePreferences();
    expect(registeredModules).toHaveLength(1);
    expect(registeredModules[0]?.moduleId).toBe('timetable');
    expect(Object.keys(registeredModules[0]?.defaults ?? {})).toEqual([
      'timetableClassColors',
      'timetableGroupDisplay',
      'timetableNowHighlight',
      'timetableView',
    ]);
  });

  test('exposes the active-timetable and classroom-reference helpers', () => {
    expect(typeof timetablePublic.getActiveTimetableId).toBe('function');
    expect(typeof timetablePublic.getTimetableIdForDate).toBe('function');
    expect(typeof timetablePublic.findClassroomTimetableReference).toBe(
      'function'
    );
    expect(typeof timetablePublic.timetableImportStore.transaction).toBe(
      'function'
    );
  });
});

import { registerNotificationPreview } from '@filcdev/module-notifications/public';

import {
  buildMovedLessonNotificationContent,
  buildMovedLessonTeacherContent,
  buildSubstitutionNotificationContent,
} from './notifications';
import { loadMovedLessonNotificationPayload } from './utils/moved-lesson-notifications';
import { loadSubstitutionNotificationPayload } from './utils/substitution-notifications';
import { buildSubstitutionTeacherContent } from './utils/substitution-teacher';

/** Register the timetable module's records with the notifications preview endpoint. */
export function registerTimetableNotificationPreviews(): void {
  registerNotificationPreview(
    'substitution',
    {
      notFoundMessage: 'Substitution not found',
      resolve: async (entityId, locale) => {
        const payload = await loadSubstitutionNotificationPayload(entityId);
        if (!payload) {
          return null;
        }
        return buildSubstitutionNotificationContent(payload, locale);
      },
    },
    'timetable'
  );

  registerNotificationPreview(
    'substitution_teacher',
    {
      notFoundMessage: 'Substitution not found',
      resolve: async (entityId, locale) => {
        const payload = await loadSubstitutionNotificationPayload(entityId);
        if (!payload) {
          return null;
        }
        return buildSubstitutionTeacherContent(payload, locale);
      },
    },
    'timetable'
  );

  registerNotificationPreview(
    'moved_lesson',
    {
      notFoundMessage: 'Moved lesson not found',
      resolve: async (entityId, locale) => {
        const payload = await loadMovedLessonNotificationPayload(entityId);
        if (!payload) {
          return null;
        }
        return buildMovedLessonNotificationContent(payload, locale);
      },
    },
    'timetable'
  );

  registerNotificationPreview(
    'moved_lesson_teacher',
    {
      notFoundMessage: 'Moved lesson not found',
      resolve: async (entityId, locale) => {
        const payload = await loadMovedLessonNotificationPayload(entityId);
        if (!payload) {
          return null;
        }
        return buildMovedLessonTeacherContent(payload, locale);
      },
    },
    'timetable'
  );
}

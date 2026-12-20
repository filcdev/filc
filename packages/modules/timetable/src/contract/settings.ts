import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';

import {
  timetableSettingsSchema,
  updateTimetableSettingsSchema,
} from '../schemas';

const TIMETABLE_TAGS = ['Timetable'];

/** Per-user timetable display preferences owned by the timetable module. */
export const settingsContract = {
  settings: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Read the timetable preferences of the signed-in user',
        method: 'GET',
        operationId: 'getTimetableSettings',
        path: '/timetable/settings',
        tags: TIMETABLE_TAGS,
      })
    )
    .output(timetableSettingsSchema),
  updateSettings: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Update the timetable preferences of the signed-in user',
        method: 'PATCH',
        operationId: 'patchTimetableSettings',
        path: '/timetable/settings',
        tags: TIMETABLE_TAGS,
      })
    )
    .input(updateTimetableSettingsSchema)
    .output(timetableSettingsSchema),
};

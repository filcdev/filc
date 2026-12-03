import { oc } from '@orpc/contract';

import { listResponse } from '../../domains/list';
import {
  daySchema,
  periodSchema,
  weekSchema,
} from '../../domains/timetable/reference';
import {
  replaceDaysSchema,
  replacePeriodsSchema,
  timetableSettingSchema,
} from '../../domains/timetable/settings';
import { filcRoute } from '../route';

/** Timetable settings and the period/day/week definitions they hang off. */
export const settingsContract = {
  settings: {
    get: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Read the timetable settings.',
          method: 'GET',
          operationId: 'getTimetableSettings',
          path: '/timetable/settings',
          tags: ['Timetable', 'Settings'],
        })
      )
      .output(timetableSettingSchema),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update the timetable settings.',
          method: 'PUT',
          operationId: 'putTimetableSettings',
          path: '/timetable/settings',
          tags: ['Timetable', 'Settings'],
        })
      )
      .input(timetableSettingSchema)
      .output(timetableSettingSchema),
    periods: {
      list: oc
        .route(
          filcRoute({
            auth: true,
            description: 'List period definitions.',
            method: 'GET',
            operationId: 'getTimetableSettingsPeriods',
            path: '/timetable/settings/periods',
            tags: ['Timetable', 'Settings'],
          })
        )
        .output(listResponse(periodSchema)),
      replace: oc
        .route(
          filcRoute({
            auth: true,
            description: 'Replace the period definitions.',
            method: 'PUT',
            operationId: 'putTimetableSettingsPeriods',
            path: '/timetable/settings/periods',
            tags: ['Timetable', 'Settings'],
          })
        )
        .input(replacePeriodsSchema)
        .output(listResponse(periodSchema)),
    },
    days: {
      list: oc
        .route(
          filcRoute({
            auth: true,
            description: 'List day definitions.',
            method: 'GET',
            operationId: 'getTimetableSettingsDays',
            path: '/timetable/settings/days',
            tags: ['Timetable', 'Settings'],
          })
        )
        .output(listResponse(daySchema)),
      replace: oc
        .route(
          filcRoute({
            auth: true,
            description: 'Replace the day definitions.',
            method: 'PUT',
            operationId: 'putTimetableSettingsDays',
            path: '/timetable/settings/days',
            tags: ['Timetable', 'Settings'],
          })
        )
        .input(replaceDaysSchema)
        .output(listResponse(daySchema)),
    },
    weeks: {
      list: oc
        .route(
          filcRoute({
            auth: true,
            description: 'List the three canonical weeks.',
            method: 'GET',
            operationId: 'getTimetableSettingsWeeks',
            path: '/timetable/settings/weeks',
            tags: ['Timetable', 'Settings'],
          })
        )
        .output(listResponse(weekSchema)),
    },
  },
};

import { oc } from '@orpc/contract';
import z from 'zod';

import { listResponse } from '../../domains/list';
import {
  timeOffGetSchema,
  timeOffSchema,
  timeOffSetSchema,
} from '../../domains/timetable/time-off';
import { filcRoute } from '../route';

const okSchema = z.object({ ok: z.literal(true) });

/** The three-state time-off grid for classes, teachers, subjects and rooms. */
export const timeOffContract = {
  timeOff: {
    get: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Non-default time-off cells of a scope.',
          method: 'GET',
          operationId: 'getTimetableTimeOff',
          path: '/timetable/time-off',
          tags: ['Timetable', 'TimeOff'],
        })
      )
      .input(timeOffGetSchema)
      .output(listResponse(timeOffSchema)),
    set: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Set or clear time-off cells of a scope.',
          method: 'PUT',
          operationId: 'putTimetableTimeOff',
          path: '/timetable/time-off',
          tags: ['Timetable', 'TimeOff'],
        })
      )
      .input(timeOffSetSchema)
      .output(okSchema),
    clear: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Clear every time-off cell of a scope.',
          method: 'DELETE',
          operationId: 'deleteTimetableTimeOff',
          path: '/timetable/time-off',
          tags: ['Timetable', 'TimeOff'],
        })
      )
      .input(timeOffGetSchema)
      .output(okSchema),
  },
};

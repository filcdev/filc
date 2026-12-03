import { oc } from '@orpc/contract';
import z from 'zod';

import { listResponse } from '../../domains/list';
import {
  constraintListQuerySchema,
  constraintParamsSchema,
  constraintSchema,
  constraintWriteSchema,
  updateConstraintSchema,
} from '../../domains/timetable/constraint';
import { filcRoute } from '../route';

/** Configured relations (constraints), strict or relaxable. */
export const constraintsContract = {
  constraints: {
    list: oc
      .route(
        filcRoute({
          auth: true,
          description: 'List configured constraints.',
          method: 'GET',
          operationId: 'getTimetableConstraints',
          path: '/timetable/constraints',
          tags: ['Timetable', 'Constraint'],
        })
      )
      .input(constraintListQuerySchema)
      .output(listResponse(constraintSchema)),
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a constraint.',
          method: 'POST',
          operationId: 'postTimetableConstraints',
          path: '/timetable/constraints',
          tags: ['Timetable', 'Constraint'],
          successStatus: 201,
        })
      )
      .input(constraintWriteSchema)
      .output(constraintSchema),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a constraint.',
          method: 'PUT',
          operationId: 'putTimetableConstraintsById',
          path: '/timetable/constraints/{id}',
          tags: ['Timetable', 'Constraint'],
        })
      )
      .input(updateConstraintSchema)
      .output(constraintSchema),
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Delete a constraint.',
          method: 'DELETE',
          operationId: 'deleteTimetableConstraintsById',
          path: '/timetable/constraints/{id}',
          tags: ['Timetable', 'Constraint'],
        })
      )
      .input(constraintParamsSchema)
      .output(z.object({ id: z.uuid() })),
  },
};

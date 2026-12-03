import { oc } from '@orpc/contract';
import z from 'zod';

import { listResponse } from '../../domains/list';
import {
  createDivisionSchema,
  divisionForCohortQuerySchema,
  divisionParamsSchema,
  divisionWithGroupsSchema,
  updateDivisionSchema,
} from '../../domains/timetable/division';
import { filcRoute } from '../route';

/** Divisions and the groups they contain. The `groups` admin procedures extend the existing namespace in `people.ts`. */
export const divisionsContract = {
  divisions: {
    list: oc
      .route(
        filcRoute({
          auth: true,
          description: 'List the divisions of a cohort.',
          method: 'GET',
          operationId: 'getTimetableDivisions',
          path: '/timetable/divisions',
          tags: ['Timetable', 'Division'],
        })
      )
      .input(divisionForCohortQuerySchema)
      .output(listResponse(divisionWithGroupsSchema)),
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a division with its groups.',
          method: 'POST',
          operationId: 'postTimetableDivisions',
          path: '/timetable/divisions',
          tags: ['Timetable', 'Division'],
          successStatus: 201,
        })
      )
      .input(createDivisionSchema)
      .output(divisionWithGroupsSchema),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Rename a division and its groups.',
          method: 'PUT',
          operationId: 'putTimetableDivisionsById',
          path: '/timetable/divisions/{id}',
          tags: ['Timetable', 'Division'],
        })
      )
      .input(updateDivisionSchema)
      .output(divisionWithGroupsSchema),
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Delete a division.',
          method: 'DELETE',
          operationId: 'deleteTimetableDivisionsById',
          path: '/timetable/divisions/{id}',
          tags: ['Timetable', 'Division'],
        })
      )
      .input(divisionParamsSchema)
      .output(z.object({ id: z.uuid() })),
  },
};

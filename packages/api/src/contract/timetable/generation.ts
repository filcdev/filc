import { oc } from '@orpc/contract';

import { listResponse } from '../../domains/list';
import {
  generationListQuerySchema,
  generationParamsSchema,
  generationResultSchema,
  generationRunSchema,
  startGenerationSchema,
} from '../../domains/timetable/generation';
import { placementResultSchema } from '../../domains/timetable/placement';
import { filcRoute } from '../route';

/** Generation runs: start, poll, cancel and apply. */
export const generationContract = {
  generation: {
    start: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Start a generation run.',
          method: 'POST',
          operationId: 'postTimetableGeneration',
          path: '/timetable/generation',
          tags: ['Timetable', 'Generation'],
          successStatus: 202,
        })
      )
      .input(startGenerationSchema)
      .output(generationRunSchema),
    test: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Run a quick test generation.',
          method: 'POST',
          operationId: 'postTimetableGenerationTest',
          path: '/timetable/generation/test',
          tags: ['Timetable', 'Generation'],
        })
      )
      .input(startGenerationSchema.omit({ complexity: true }))
      .output(generationRunSchema),
    list: oc
      .route(
        filcRoute({
          auth: true,
          description: 'List the generation runs of a timetable.',
          method: 'GET',
          operationId: 'getTimetableGeneration',
          path: '/timetable/generation',
          tags: ['Timetable', 'Generation'],
        })
      )
      .input(generationListQuerySchema)
      .output(listResponse(generationRunSchema)),
    get: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Read one generation run.',
          method: 'GET',
          operationId: 'getTimetableGenerationById',
          path: '/timetable/generation/{id}',
          tags: ['Timetable', 'Generation'],
        })
      )
      .input(generationParamsSchema)
      .output(generationRunSchema),
    result: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Read the placements of a finished generation run.',
          method: 'GET',
          operationId: 'getTimetableGenerationResultById',
          path: '/timetable/generation/{id}/result',
          tags: ['Timetable', 'Generation'],
        })
      )
      .input(generationParamsSchema)
      .output(generationResultSchema),
    cancel: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Cancel a generation run.',
          method: 'POST',
          operationId: 'postTimetableGenerationCancelById',
          path: '/timetable/generation/{id}/cancel',
          tags: ['Timetable', 'Generation'],
        })
      )
      .input(generationParamsSchema)
      .output(generationRunSchema),
    apply: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Apply a finished generation run.',
          method: 'POST',
          operationId: 'postTimetableGenerationApplyById',
          path: '/timetable/generation/{id}/apply',
          tags: ['Timetable', 'Generation'],
        })
      )
      .input(generationParamsSchema)
      .output(placementResultSchema),
  },
};

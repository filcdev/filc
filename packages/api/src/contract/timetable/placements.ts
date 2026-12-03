import { oc } from '@orpc/contract';
import z from 'zod';

import { listResponse } from '../../domains/list';
import {
  editorPayloadSchema,
  placementResultSchema,
  placementTimetableParamsSchema,
  savePlacementsSchema,
  slotSuggestionSchema,
  suggestSlotsQuerySchema,
  violationSchema,
  whatFitsQuerySchema,
} from '../../domains/timetable/placement';
import { requirementSchema } from '../../domains/timetable/requirement';
import { filcRoute } from '../route';

/** The editor's cards: read the payload, save changes and ask what fits where. */
export const placementsContract = {
  placements: {
    getForTimetable: oc
      .route(
        filcRoute({
          auth: true,
          description: 'The full editor payload of a timetable.',
          method: 'GET',
          operationId: 'getTimetablePlacementsForTimetableByTimetableId',
          path: '/timetable/placements/{timetableId}',
          tags: ['Timetable', 'Placement'],
        })
      )
      .input(placementTimetableParamsSchema)
      .output(editorPayloadSchema),
    save: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Save placement changes.',
          method: 'PUT',
          operationId: 'putTimetablePlacementsByTimetableId',
          path: '/timetable/placements/{timetableId}',
          tags: ['Timetable', 'Placement'],
        })
      )
      .input(savePlacementsSchema)
      .output(placementResultSchema),
    validate: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Validate placement changes without saving them.',
          method: 'POST',
          operationId: 'postTimetablePlacementsValidateByTimetableId',
          path: '/timetable/placements/{timetableId}/validate',
          tags: ['Timetable', 'Placement'],
        })
      )
      .input(savePlacementsSchema.omit({ version: true }))
      .output(z.object({ violations: z.array(violationSchema) })),
    suggestSlots: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Slots a requirement can be placed into.',
          method: 'GET',
          operationId: 'getTimetablePlacementsSuggest',
          path: '/timetable/placements/suggest',
          tags: ['Timetable', 'Placement'],
        })
      )
      .input(suggestSlotsQuerySchema)
      .output(listResponse(slotSuggestionSchema)),
    whatFits: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Requirements that fit a given slot.',
          method: 'GET',
          operationId: 'getTimetablePlacementsWhatFits',
          path: '/timetable/placements/what-fits',
          tags: ['Timetable', 'Placement'],
        })
      )
      .input(whatFitsQuerySchema)
      .output(listResponse(requirementSchema)),
  },
};

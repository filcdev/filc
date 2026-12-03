import { oc } from '@orpc/contract';
import z from 'zod';

import { listResponse } from '../../domains/list';
import {
  createDraftSchema,
  deleteTimetablePayloadSchema,
  duplicateTimetableSchema,
  lockStateSchema,
  nameRowSchema,
  previewDeletePayloadSchema,
  publishTimetableSchema,
  statisticsSchema,
  timetableIdParamsSchema,
  timetableSelectSchema,
  updateTimetableSchema,
} from '../../domains/timetable/timetables';
import { filcRoute } from '../route';

/** Timetable lifecycle: listing, validity windows and deletion. */
export const timetablesContract = {
  timetables: {
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Delete a timetable and all its related data, including orphaned cohorts.',
          method: 'DELETE',
          operationId: 'deleteTimetableTimetablesById',
          path: '/timetable/timetables/{id}',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(deleteTimetablePayloadSchema),
    latestValid: oc
      .route(
        filcRoute({
          description: 'Get the latest valid timetable.',
          method: 'GET',
          operationId: 'getTimetableTimetablesLatestValid',
          path: '/timetable/timetables/latestValid',
          tags: ['Timetable'],
        })
      )
      .output(timetableSelectSchema.nullable()),
    list: oc
      .route(
        filcRoute({
          description: 'Get all timetables from the database.',
          method: 'GET',
          operationId: 'getTimetableTimetables',
          path: '/timetable/timetables',
          tags: ['Timetable'],
        })
      )
      .output(listResponse(timetableSelectSchema)),
    previewDelete: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Preview the impact of deleting a timetable. Orphaned cohorts will be deleted along with the timetable.',
          method: 'GET',
          operationId: 'getTimetableTimetablesByIdPreviewDelete',
          path: '/timetable/timetables/{id}/preview-delete',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(previewDeletePayloadSchema),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a timetable validity dates.',
          method: 'PATCH',
          operationId: 'patchTimetableTimetablesById',
          path: '/timetable/timetables/{id}',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema.extend(updateTimetableSchema.shape))
      .output(timetableSelectSchema),
    valid: oc
      .route(
        filcRoute({
          description: 'Get all the latest valid timetables.',
          method: 'GET',
          operationId: 'getTimetableTimetablesValid',
          path: '/timetable/timetables/valid',
          tags: ['Timetable'],
        })
      )
      .output(listResponse(timetableSelectSchema)),
    publish: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Publish a draft timetable.',
          method: 'POST',
          operationId: 'postTimetableTimetablesPublishById',
          path: '/timetable/timetables/{id}/publish',
          tags: ['Timetable'],
        })
      )
      .input(publishTimetableSchema)
      .output(timetableSelectSchema),
    createDraft: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a draft copy of a timetable.',
          method: 'POST',
          operationId: 'postTimetableTimetablesDraftById',
          path: '/timetable/timetables/{id}/draft',
          tags: ['Timetable'],
        })
      )
      .input(createDraftSchema)
      .output(timetableSelectSchema),
    duplicate: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Duplicate a timetable as a draft.',
          method: 'POST',
          operationId: 'postTimetableTimetablesDuplicateById',
          path: '/timetable/timetables/{id}/duplicate',
          tags: ['Timetable'],
          successStatus: 201,
        })
      )
      .input(duplicateTimetableSchema)
      .output(timetableSelectSchema),
    statistics: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Statistics for a timetable.',
          method: 'GET',
          operationId: 'getTimetableTimetablesStatisticsById',
          path: '/timetable/timetables/{id}/statistics',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(statisticsSchema),
    lock: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Acquire the edit lock of a draft timetable.',
          method: 'POST',
          operationId: 'postTimetableTimetablesLockById',
          path: '/timetable/timetables/{id}/lock',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(lockStateSchema),
    heartbeat: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Refresh the edit lock heartbeat.',
          method: 'POST',
          operationId: 'postTimetableTimetablesHeartbeatById',
          path: '/timetable/timetables/{id}/heartbeat',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(lockStateSchema),
    unlock: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Release the edit lock held by the caller.',
          method: 'POST',
          operationId: 'postTimetableTimetablesUnlockById',
          path: '/timetable/timetables/{id}/unlock',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(lockStateSchema),
    forceUnlock: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Release another user\u2019s edit lock.',
          method: 'POST',
          operationId: 'postTimetableTimetablesForceUnlockById',
          path: '/timetable/timetables/{id}/force-unlock',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(lockStateSchema),
    exportKreta: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Export a timetable as the KR\u00c9TA Excel sheet.',
          method: 'GET',
          operationId: 'getTimetableTimetablesExportKretaById',
          path: '/timetable/timetables/{id}/export/kreta',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(z.file()),
    exportAsc: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Export a timetable as aSc 2012 XML.',
          method: 'GET',
          operationId: 'getTimetableTimetablesExportAscById',
          path: '/timetable/timetables/{id}/export/asc',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(z.file()),
    nameReport: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Compare timetable names against the KR\u00c9TA dictionaries.',
          method: 'GET',
          operationId: 'getTimetableTimetablesNameReportById',
          path: '/timetable/timetables/{id}/name-report',
          tags: ['Timetable'],
        })
      )
      .input(timetableIdParamsSchema)
      .output(listResponse(nameRowSchema)),
  },
};

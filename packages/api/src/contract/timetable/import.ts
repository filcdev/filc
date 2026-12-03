import { oc } from '@orpc/contract';

import {
  importCommitResultSchema,
  importCommitSchema,
  importPreviewResultSchema,
  importPreviewSchema,
} from '../../domains/timetable/base-import';
import { filcRoute } from '../route';

/** Yearly base-data import: parse a pasted or uploaded list, then commit it. */
export const importContract = {
  import: {
    preview: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Parse a subjects, classes, teachers or rooms list and classify every row before committing it.',
          method: 'POST',
          operationId: 'postTimetableImportPreview',
          path: '/timetable/import/preview',
          tags: ['Timetable', 'Import'],
        })
      )
      .input(importPreviewSchema)
      .output(importPreviewResultSchema),
    commit: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Upsert the previewed rows by normalized name, skipping conflict and invalid rows.',
          method: 'POST',
          operationId: 'postTimetableImportCommit',
          path: '/timetable/import/commit',
          tags: ['Timetable', 'Import'],
        })
      )
      .input(importCommitSchema)
      .output(importCommitResultSchema),
  },
};

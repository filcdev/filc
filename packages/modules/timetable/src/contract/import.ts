import { filcRoute } from '@filcdev/kernel/contracts/route';
import { oc } from '@orpc/contract';

import { importPayloadSchema, importSchema } from '../schemas';

/** Timetable XML import (Oman or aSc 2012). */
export const importContract = {
  import: oc
    .route(
      filcRoute({
        auth: true,
        description: 'Import a timetable from an Oman or aSc 2012 XML file.',
        method: 'POST',
        operationId: 'postTimetableImport',
        path: '/timetable/import',
        tags: ['Timetable', 'Import'],
      })
    )
    .input(importSchema)
    .output(importPayloadSchema),
};

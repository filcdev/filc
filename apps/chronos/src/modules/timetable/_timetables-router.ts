import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

import { createDraft, duplicate } from './draft';
import { forceUnlock, heartbeat, lock, unlock } from './edit-lock';
import { publish } from './publish';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Publish, drafts, locks, statistics and exports. Drafts and exports land in W5. */
export const timetablesRouter = {
  timetables: {
    createDraft,
    duplicate,
    exportAsc: base.timetable.timetables.exportAsc.handler(notImplemented),
    exportKreta: base.timetable.timetables.exportKreta.handler(notImplemented),
    forceUnlock,
    heartbeat,
    lock,
    nameReport: base.timetable.timetables.nameReport.handler(notImplemented),
    publish,
    statistics: base.timetable.timetables.statistics.handler(notImplemented),
    unlock,
  },
};

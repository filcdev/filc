import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

import { forceUnlock, heartbeat, lock, unlock } from './edit-lock';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Publish, drafts, locks, statistics and exports. Drafts and exports land in W5. */
export const timetablesRouter = {
  timetables: {
    createDraft: base.timetable.timetables.createDraft.handler(notImplemented),
    duplicate: base.timetable.timetables.duplicate.handler(notImplemented),
    exportAsc: base.timetable.timetables.exportAsc.handler(notImplemented),
    exportKreta: base.timetable.timetables.exportKreta.handler(notImplemented),
    forceUnlock,
    heartbeat,
    lock,
    nameReport: base.timetable.timetables.nameReport.handler(notImplemented),
    publish: base.timetable.timetables.publish.handler(notImplemented),
    statistics: base.timetable.timetables.statistics.handler(notImplemented),
    unlock,
  },
};

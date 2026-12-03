import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Publish, drafts, locks, statistics and exports. Implemented by W2.1 and W5. */
export const timetablesRouter = {
  timetables: {
    createDraft: base.timetable.timetables.createDraft.handler(notImplemented),
    duplicate: base.timetable.timetables.duplicate.handler(notImplemented),
    exportAsc: base.timetable.timetables.exportAsc.handler(notImplemented),
    exportKreta: base.timetable.timetables.exportKreta.handler(notImplemented),
    forceUnlock: base.timetable.timetables.forceUnlock.handler(notImplemented),
    heartbeat: base.timetable.timetables.heartbeat.handler(notImplemented),
    lock: base.timetable.timetables.lock.handler(notImplemented),
    nameReport: base.timetable.timetables.nameReport.handler(notImplemented),
    publish: base.timetable.timetables.publish.handler(notImplemented),
    statistics: base.timetable.timetables.statistics.handler(notImplemented),
    unlock: base.timetable.timetables.unlock.handler(notImplemented),
  },
};

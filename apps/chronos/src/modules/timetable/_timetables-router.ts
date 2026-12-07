import { createDraft, duplicate } from './draft';
import { forceUnlock, heartbeat, lock, unlock } from './edit-lock';
import { exportAscRoute, exportKretaRoute, nameReportRoute } from './export';
import { publish } from './publish';
import { statistics } from './statistics';

/** Publish, drafts, locks, statistics and exports. */
export const timetablesRouter = {
  timetables: {
    createDraft,
    duplicate,
    exportAsc: exportAscRoute,
    exportKreta: exportKretaRoute,
    forceUnlock,
    heartbeat,
    lock,
    nameReport: nameReportRoute,
    publish,
    statistics,
    unlock,
  },
};

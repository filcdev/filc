import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** M1 lesson grid procedures. Implemented by W1.2. */
export const requirementsRouter = {
  curriculum: {
    contracts: base.timetable.curriculum.contracts.handler(notImplemented),
    copy: base.timetable.curriculum.copy.handler(notImplemented),
    createLesson:
      base.timetable.curriculum.createLesson.handler(notImplemented),
    deleteLesson:
      base.timetable.curriculum.deleteLesson.handler(notImplemented),
    grid: base.timetable.curriculum.grid.handler(notImplemented),
    join: base.timetable.curriculum.join.handler(notImplemented),
    list: base.timetable.curriculum.list.handler(notImplemented),
    removeCell: base.timetable.curriculum.removeCell.handler(notImplemented),
    split: base.timetable.curriculum.split.handler(notImplemented),
    unjoin: base.timetable.curriculum.unjoin.handler(notImplemented),
    updateLesson:
      base.timetable.curriculum.updateLesson.handler(notImplemented),
    upsertCell: base.timetable.curriculum.upsertCell.handler(notImplemented),
  },
};

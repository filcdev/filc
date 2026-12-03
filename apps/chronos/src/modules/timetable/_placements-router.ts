import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Placement reads, saves and slot suggestions. Implemented by W2.1. */
export const placementsRouter = {
  placements: {
    getForTimetable:
      base.timetable.placements.getForTimetable.handler(notImplemented),
    save: base.timetable.placements.save.handler(notImplemented),
    suggestSlots:
      base.timetable.placements.suggestSlots.handler(notImplemented),
    validate: base.timetable.placements.validate.handler(notImplemented),
    whatFits: base.timetable.placements.whatFits.handler(notImplemented),
  },
};

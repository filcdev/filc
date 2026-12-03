import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** The time-off grid. Implemented by W3.1. */
export const timeOffRouter = {
  timeOff: {
    clear: base.timetable.timeOff.clear.handler(notImplemented),
    get: base.timetable.timeOff.get.handler(notImplemented),
    set: base.timetable.timeOff.set.handler(notImplemented),
  },
};

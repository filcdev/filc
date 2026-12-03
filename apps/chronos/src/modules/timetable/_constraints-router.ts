import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Configured relations. Implemented by W3.2. */
export const constraintsRouter = {
  constraints: {
    create: base.timetable.constraints.create.handler(notImplemented),
    delete: base.timetable.constraints.delete.handler(notImplemented),
    list: base.timetable.constraints.list.handler(notImplemented),
    update: base.timetable.constraints.update.handler(notImplemented),
  },
};

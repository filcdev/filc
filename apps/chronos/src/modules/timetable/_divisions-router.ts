import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Divisions and the admin group procedures. Implemented by W1.2. */
export const divisionsRouter = {
  divisions: {
    create: base.timetable.divisions.create.handler(notImplemented),
    delete: base.timetable.divisions.delete.handler(notImplemented),
    list: base.timetable.divisions.list.handler(notImplemented),
    update: base.timetable.divisions.update.handler(notImplemented),
  },
  groups: {
    create: base.timetable.groups.create.handler(notImplemented),
    delete: base.timetable.groups.delete.handler(notImplemented),
    update: base.timetable.groups.update.handler(notImplemented),
  },
};

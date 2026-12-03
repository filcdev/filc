import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Generation runs. Implemented by W4.2. */
export const generationRouter = {
  generation: {
    apply: base.timetable.generation.apply.handler(notImplemented),
    cancel: base.timetable.generation.cancel.handler(notImplemented),
    get: base.timetable.generation.get.handler(notImplemented),
    list: base.timetable.generation.list.handler(notImplemented),
    start: base.timetable.generation.start.handler(notImplemented),
    test: base.timetable.generation.test.handler(notImplemented),
  },
};

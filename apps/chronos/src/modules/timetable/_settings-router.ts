import { ORPCError } from '@orpc/server';

import { base } from '@/orpc';

const notImplemented = (): never => {
  throw new ORPCError('INTERNAL', { message: 'not implemented' });
};

/** Timetable settings and the definitions they own. Implemented by W3.3. */
export const settingsRouter = {
  settings: {
    days: {
      list: base.timetable.settings.days.list.handler(notImplemented),
      replace: base.timetable.settings.days.replace.handler(notImplemented),
    },
    get: base.timetable.settings.get.handler(notImplemented),
    periods: {
      list: base.timetable.settings.periods.list.handler(notImplemented),
      replace: base.timetable.settings.periods.replace.handler(notImplemented),
    },
    update: base.timetable.settings.update.handler(notImplemented),
    weeks: {
      list: base.timetable.settings.weeks.list.handler(notImplemented),
    },
  },
};

import { clearTimeOff, getTimeOff, setTimeOff } from './time-off';

/** The three-state time-off grid. */
export const timeOffRouter = {
  timeOff: {
    clear: clearTimeOff,
    get: getTimeOff,
    set: setTimeOff,
  },
};

import {
  getForTimetable,
  save,
  suggestSlots,
  validate,
  whatFits,
} from './placement';

/** Placement reads, saves and slot suggestions. */
export const placementsRouter = {
  placements: {
    getForTimetable,
    save,
    suggestSlots,
    validate,
    whatFits,
  },
};

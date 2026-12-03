import {
  createConstraint,
  deleteConstraint,
  listConstraints,
  updateConstraint,
} from '@/modules/timetable/constraint';

/** Configured relations. */
export const constraintsRouter = {
  constraints: {
    create: createConstraint,
    delete: deleteConstraint,
    list: listConstraints,
    update: updateConstraint,
  },
};

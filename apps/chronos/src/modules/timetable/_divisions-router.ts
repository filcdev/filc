import {
  createDivision,
  deleteDivision,
  listDivisions,
  updateDivision,
} from '@/modules/timetable/divisions';
import {
  createGroup,
  deleteGroup,
  updateGroup,
} from '@/modules/timetable/groups';

/** Divisions and the admin group procedures. */
export const divisionsRouter = {
  divisions: {
    create: createDivision,
    delete: deleteDivision,
    list: listDivisions,
    update: updateDivision,
  },
  groups: {
    create: createGroup,
    delete: deleteGroup,
    update: updateGroup,
  },
};

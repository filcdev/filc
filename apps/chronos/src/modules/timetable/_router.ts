import { constraintsRouter } from './_constraints-router';
import { curriculumRouter } from './_curriculum-router';
import { divisionsRouter } from './_divisions-router';
import { generationRouter } from './_generation-router';
import { importRouter } from './_import-router';
import { placementsRouter } from './_placements-router';
import { requirementsRouter } from './_requirements-router';
import { settingsRouter } from './_settings-router';
import { timeOffRouter } from './_timeoff-router';
import { timetablesRouter } from './_timetables-router';
import { getCohortsForTimetable } from './cohort';
import { getGroupsForCohort, selectGroup } from './groups';
import {
  deleteTimetable,
  getAllTimetables,
  getAllValidTimetables,
  getLatestValidTimetable,
  previewDeleteTimetable,
  updateTimetable,
} from './index';
import { getSubjects } from './lesson';
import { getPeriodsForTimetable } from './period';
import { getAvailableClassrooms } from './room';
import {
  createTeacher,
  getMyTeacher,
  getTeachers,
  listTeachersAdmin,
  updateTeacher,
} from './teacher';

const timetables = {
  timetables: {
    delete: deleteTimetable,
    latestValid: getLatestValidTimetable,
    list: getAllTimetables,
    previewDelete: previewDeleteTimetable,
    update: updateTimetable,
    valid: getAllValidTimetables,
    ...timetablesRouter.timetables,
  },
};

const peopleRouter = {
  classrooms: {
    getAvailable: getAvailableClassrooms,
  },
  cohorts: {
    getAllForTimetable: getCohortsForTimetable,
  },
  groups: {
    getForCohort: getGroupsForCohort,
    select: selectGroup,
    ...divisionsRouter.groups,
  },
  periods: {
    getAll: getPeriodsForTimetable,
  },
  subjects: getSubjects,
  teachers: {
    create: createTeacher,
    getAll: getTeachers,
    list: listTeachersAdmin,
    me: getMyTeacher,
    update: updateTeacher,
  },
};

/**
 * Every `timetable.*` procedure, mirroring the contract's nesting: the
 * timetables themselves, the people and rooms behind them, the curriculum
 * taught in them, and the v0 editor/constraint/generation slices.
 */
export const timetableRouter = {
  ...timetables,
  ...peopleRouter,
  ...curriculumRouter,
  ...requirementsRouter,
  divisions: divisionsRouter.divisions,
  ...placementsRouter,
  ...timeOffRouter,
  ...constraintsRouter,
  ...generationRouter,
  ...settingsRouter,
  ...importRouter,
};

import { getCohortsForTimetable } from './handlers/cohort';
import {
  exportMovedLessonsRoute,
  exportSubstitutionsRoute,
} from './handlers/export';
import { getGroupsForCohort, selectGroup } from './handlers/groups';
import { importRoute } from './handlers/import';
import {
  cleanupOrphanedCohortsHandler,
  deleteTimetable,
  getAllTimetables,
  getAllValidTimetables,
  getLatestValidTimetable,
  previewDeleteTimetable,
  updateTimetable,
} from './handlers/index';
import {
  getLessonForId,
  getLessonsForCohort,
  getLessonsForRoom,
  getLessonsForTeacher,
  getLessonsForTeachers,
  getSubjects,
  getSubstitutionCandidates,
} from './handlers/lesson';
import {
  createMovedLesson,
  deleteMovedLesson,
  getAllMovedLessons,
  getMovedLessonsForCohort,
  getRelevantMovedLessons,
  getRelevantMovedLessonsForCohort,
  updateMovedLesson,
} from './handlers/moved-lesson';
import { getPeriodsForTimetable } from './handlers/period';
import { getAvailableClassrooms, getClassrooms } from './handlers/room';
import {
  getTimetableSettings,
  updateTimetableSettings,
} from './handlers/settings';
import {
  createManualSubstitution,
  createSubstitution,
  deleteSubstitution,
  getAllSubstitutions,
  getRelevantSubstitutions,
  getRelevantSubstitutionsForCohort,
  updateSubstitution,
} from './handlers/substitution';
import {
  getMyTeacher,
  getTeachers,
  listTeachersAdmin,
  updateTeacher,
} from './handlers/teacher';

export const timetableRouter = {
  classrooms: {
    getAll: getClassrooms,
    getAvailable: getAvailableClassrooms,
  },
  cohorts: {
    getAllForTimetable: getCohortsForTimetable,
  },
  groups: {
    getForCohort: getGroupsForCohort,
    select: selectGroup,
  },
  import: importRoute,
  lessons: {
    getForCohort: getLessonsForCohort,
    getForId: getLessonForId,
    getForRoom: getLessonsForRoom,
    getForTeacher: getLessonsForTeacher,
    getForTeachers: getLessonsForTeachers,
    getSubstitutionCandidates,
  },
  movedLessons: {
    create: createMovedLesson,
    delete: deleteMovedLesson,
    export: exportMovedLessonsRoute,
    forCohort: getMovedLessonsForCohort,
    list: getAllMovedLessons,
    relevant: getRelevantMovedLessons,
    relevantForCohort: getRelevantMovedLessonsForCohort,
    update: updateMovedLesson,
  },
  periods: {
    getAll: getPeriodsForTimetable,
  },
  settings: getTimetableSettings,
  subjects: getSubjects,
  substitutions: {
    create: createSubstitution,
    delete: deleteSubstitution,
    export: exportSubstitutionsRoute,
    list: getAllSubstitutions,
    manual: createManualSubstitution,
    relevant: getRelevantSubstitutions,
    relevantForCohort: getRelevantSubstitutionsForCohort,
    update: updateSubstitution,
  },
  teachers: {
    getAll: getTeachers,
    list: listTeachersAdmin,
    me: getMyTeacher,
    update: updateTeacher,
  },
  updateSettings: updateTimetableSettings,
  timetables: {
    cleanupOrphanedCohorts: cleanupOrphanedCohortsHandler,
    delete: deleteTimetable,
    latestValid: getLatestValidTimetable,
    list: getAllTimetables,
    previewDelete: previewDeleteTimetable,
    update: updateTimetable,
    valid: getAllValidTimetables,
  },
};

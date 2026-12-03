import { constraintsContract } from './constraints';
import { curriculumContract } from './curriculum';
import { divisionsContract } from './divisions';
import { generationContract } from './generation';
import { importContract } from './import';
import { lessonsContract } from './lessons';
import { movedLessonsContract } from './moved-lessons';
import { peopleContract } from './people';
import { placementsContract } from './placements';
import { settingsContract } from './settings';
import { substitutionsContract } from './substitutions';
import { timeOffContract } from './timeoff';
import { timetablesContract } from './timetables';

/**
 * The whole `timetable` feature: the timetable lifecycle, the XML import, the
 * rooms/cohorts/groups/periods/subjects/teachers it is built from, and the
 * curriculum (lessons, substitutions, moved lessons) taught in it.
 */
export const timetableContract = {
  ...timetablesContract,
  ...peopleContract,
  ...lessonsContract,
  ...substitutionsContract,
  ...movedLessonsContract,
  ...curriculumContract,
  ...divisionsContract,
  ...placementsContract,
  ...timeOffContract,
  ...constraintsContract,
  ...generationContract,
  ...settingsContract,
  ...importContract,
};

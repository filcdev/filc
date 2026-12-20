import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { oc } from '@orpc/contract';

import { importContract } from './contract/import';
import { lessonsContract } from './contract/lessons';
import { movedLessonsContract } from './contract/moved-lessons';
import { peopleContract } from './contract/people';
import { settingsContract } from './contract/settings';
import { substitutionsContract } from './contract/substitutions';
import { timetablesContract } from './contract/timetables';

/**
 * The whole `timetable` feature: the timetable lifecycle, the XML import, the
 * rooms/cohorts/groups/periods/subjects/teachers it is built from, and the
 * curriculum (lessons, substitutions, moved lessons) taught in it.
 */
export const timetableContract = oc.errors(apiErrors).router({
  ...timetablesContract,
  ...importContract,
  ...peopleContract,
  ...lessonsContract,
  ...substitutionsContract,
  ...movedLessonsContract,
  ...settingsContract,
});

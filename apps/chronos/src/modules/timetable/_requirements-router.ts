import {
  copyRequirements,
  createLesson,
  deleteLesson,
  getCurriculumGrid,
  getTeacherContracts,
  joinRequirements,
  listRequirements,
  removeCell,
  splitRequirement,
  unjoinRequirement,
  updateLesson,
  upsertCell,
} from '@/modules/timetable/requirement';

/** M1 lesson grid procedures. */
export const requirementsRouter = {
  curriculum: {
    contracts: getTeacherContracts,
    copy: copyRequirements,
    createLesson,
    deleteLesson,
    grid: getCurriculumGrid,
    join: joinRequirements,
    list: listRequirements,
    removeCell,
    split: splitRequirement,
    unjoin: unjoinRequirement,
    updateLesson,
    upsertCell,
  },
};

import {
  createBuildingRoute,
  deleteBuildingRoute,
  listBuildingsRoute,
  updateBuildingRoute,
} from './handlers/buildings';
import {
  createClassroomTypeRoute,
  deleteClassroomTypeRoute,
  listClassroomTypesRoute,
  updateClassroomTypeRoute,
} from './handlers/classroom-types';
import {
  createClassroomRoute,
  deleteClassroomRoute,
  listClassroomsRoute,
  updateClassroomRoute,
} from './handlers/classrooms';
import {
  createCorridorRoute,
  deleteCorridorRoute,
  listCorridorsRoute,
  updateCorridorRoute,
} from './handlers/corridors';
import { graphRoute } from './handlers/graph';
import {
  createLiftRoute,
  deleteLiftRoute,
  listLiftsRoute,
  updateLiftRoute,
} from './handlers/lifts';
import { petrikNews } from './handlers/petrik-news';
import {
  createStairRoute,
  deleteStairRoute,
  listStairsRoute,
  updateStairRoute,
} from './handlers/stairs';
import {
  exportNavigatorRoute,
  importNavigatorRoute,
} from './handlers/transfer';
import {
  createTranslationRoute,
  deleteTranslationRoute,
  getTranslationBundleRoute,
  listTranslationLanguagesRoute,
  listTranslationsRoute,
  updateTranslationRoute,
} from './handlers/translations';

export const navigatorRouter = {
  buildings: {
    create: createBuildingRoute,
    delete: deleteBuildingRoute,
    list: listBuildingsRoute,
    update: updateBuildingRoute,
  },
  classrooms: {
    create: createClassroomRoute,
    delete: deleteClassroomRoute,
    list: listClassroomsRoute,
    update: updateClassroomRoute,
  },
  classroomTypes: {
    create: createClassroomTypeRoute,
    delete: deleteClassroomTypeRoute,
    list: listClassroomTypesRoute,
    update: updateClassroomTypeRoute,
  },
  corridors: {
    create: createCorridorRoute,
    delete: deleteCorridorRoute,
    list: listCorridorsRoute,
    update: updateCorridorRoute,
  },
  export: exportNavigatorRoute,
  graph: graphRoute,
  import: importNavigatorRoute,
  lifts: {
    create: createLiftRoute,
    delete: deleteLiftRoute,
    list: listLiftsRoute,
    update: updateLiftRoute,
  },
  petrikNews,
  stairs: {
    create: createStairRoute,
    delete: deleteStairRoute,
    list: listStairsRoute,
    update: updateStairRoute,
  },
  translations: {
    available: listTranslationLanguagesRoute,
    create: createTranslationRoute,
    delete: deleteTranslationRoute,
    lang: getTranslationBundleRoute,
    list: listTranslationsRoute,
    update: updateTranslationRoute,
  },
};

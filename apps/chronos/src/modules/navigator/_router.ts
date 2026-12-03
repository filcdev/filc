import {
  createCorridorRoute,
  deleteCorridorRoute,
  listCorridorsRoute,
  updateCorridorRoute,
} from '@/modules/navigator/corridors';
import { graphRoute } from '@/modules/navigator/graph';
import {
  createLiftRoute,
  deleteLiftRoute,
  listLiftsRoute,
  updateLiftRoute,
} from '@/modules/navigator/lifts';
import {
  createStairRoute,
  deleteStairRoute,
  listStairsRoute,
  updateStairRoute,
} from '@/modules/navigator/stairs';
import {
  exportNavigatorRoute,
  importNavigatorRoute,
} from '@/modules/navigator/transfer';
import {
  createTranslationRoute,
  deleteTranslationRoute,
  getTranslationBundleRoute,
  listTranslationLanguagesRoute,
  listTranslationsRoute,
  updateTranslationRoute,
} from '@/modules/navigator/translations';

export const navigatorRouter = {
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

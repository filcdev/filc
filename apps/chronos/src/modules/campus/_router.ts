import {
  createBuildingRoute,
  deleteBuildingRoute,
  listBuildingsRoute,
  updateBuildingRoute,
} from '@/modules/navigator/buildings';
import {
  createClassroomTypeRoute,
  deleteClassroomTypeRoute,
  listClassroomTypesRoute,
  updateClassroomTypeRoute,
} from '@/modules/navigator/classroom-types';
import {
  createClassroomRoute,
  deleteClassroomRoute,
  listClassroomsRoute,
  updateClassroomRoute,
} from '@/modules/navigator/classrooms';

/** The campus entities: buildings, rooms and room types. */
export const campusRouter = {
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
};

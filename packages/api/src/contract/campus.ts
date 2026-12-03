import { oc } from '@orpc/contract';
import z from 'zod';

import {
  buildingRowSchema,
  createBuildingSchema,
  updateBuildingSchema,
} from '../domains/campus/building';
import {
  classroomRowSchema,
  createClassroomSchema,
  updateClassroomSchema,
} from '../domains/campus/classroom';
import {
  classroomTypeRowSchema,
  createClassroomTypeSchema,
  updateClassroomTypeSchema,
} from '../domains/campus/classroom-type';
import { listResponse } from '../domains/list';
import { navigatorIdParamsSchema } from '../domains/navigator/params';
import { filcRoute } from './route';

const deleteResponseSchema = z.object({ id: z.string() });

/**
 * The campus entities themselves: buildings, rooms and room types, with the
 * admin CRUD behind `campus:manage`. The graph, import/export and the routing
 * structures stay in the navigator contract.
 */
export const campusContract = {
  buildings: {
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a campus building',
          method: 'POST',
          operationId: 'postCampusBuildings',
          path: '/campus/buildings',
          successStatus: 201,
          tags: ['Campus'],
        })
      )
      .input(createBuildingSchema)
      .output(buildingRowSchema),
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Delete a campus building; its corridors, lifts and stairs cascade with it, but rooms still assigned to it refuse the delete',
          method: 'DELETE',
          operationId: 'deleteCampusBuildingsById',
          path: '/campus/buildings/{id}',
          tags: ['Campus'],
        })
      )
      .input(navigatorIdParamsSchema)
      .output(deleteResponseSchema),
    list: oc
      .route(
        filcRoute({
          description: 'List the campus buildings',
          method: 'GET',
          operationId: 'getCampusBuildings',
          path: '/campus/buildings',
          tags: ['Campus'],
        })
      )
      .output(listResponse(buildingRowSchema)),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a campus building',
          method: 'PUT',
          operationId: 'putCampusBuildingsById',
          path: '/campus/buildings/{id}',
          tags: ['Campus'],
        })
      )
      .input(navigatorIdParamsSchema.extend(updateBuildingSchema.shape))
      .output(buildingRowSchema),
  },
  classrooms: {
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a classroom',
          method: 'POST',
          operationId: 'postCampusClassrooms',
          path: '/campus/classrooms',
          successStatus: 201,
          tags: ['Campus'],
        })
      )
      .input(createClassroomSchema)
      .output(classroomRowSchema),
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Delete a classroom; rooms the timetable still uses are refused',
          method: 'DELETE',
          operationId: 'deleteCampusClassroomsById',
          path: '/campus/classrooms/{id}',
          tags: ['Campus'],
        })
      )
      .input(navigatorIdParamsSchema)
      .output(deleteResponseSchema),
    list: oc
      .route(
        filcRoute({
          description:
            'List the classrooms, including the ones the campus has not placed yet',
          method: 'GET',
          operationId: 'getCampusClassrooms',
          path: '/campus/classrooms',
          tags: ['Campus'],
        })
      )
      .output(listResponse(classroomRowSchema)),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a classroom',
          method: 'PUT',
          operationId: 'putCampusClassroomsById',
          path: '/campus/classrooms/{id}',
          tags: ['Campus'],
        })
      )
      .input(navigatorIdParamsSchema.extend(updateClassroomSchema.shape))
      .output(classroomRowSchema),
  },
  classroomTypes: {
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a classroom type',
          method: 'POST',
          operationId: 'postCampusClassroomTypes',
          path: '/campus/classroom-types',
          successStatus: 201,
          tags: ['Campus'],
        })
      )
      .input(createClassroomTypeSchema)
      .output(classroomTypeRowSchema),
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Delete a classroom type; types still assigned to a classroom are refused',
          method: 'DELETE',
          operationId: 'deleteCampusClassroomTypesById',
          path: '/campus/classroom-types/{id}',
          tags: ['Campus'],
        })
      )
      .input(navigatorIdParamsSchema)
      .output(deleteResponseSchema),
    list: oc
      .route(
        filcRoute({
          description: 'List the classroom types',
          method: 'GET',
          operationId: 'getCampusClassroomTypes',
          path: '/campus/classroom-types',
          tags: ['Campus'],
        })
      )
      .output(listResponse(classroomTypeRowSchema)),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a classroom type',
          method: 'PUT',
          operationId: 'putCampusClassroomTypesById',
          path: '/campus/classroom-types/{id}',
          tags: ['Campus'],
        })
      )
      .input(navigatorIdParamsSchema.extend(updateClassroomTypeSchema.shape))
      .output(classroomTypeRowSchema),
  },
};

import { oc } from '@orpc/contract';
import z from 'zod';

import { cohortSelectSchema } from '../../domains/cohort';
import { listResponse } from '../../domains/list';
import { getCohortsForTimetableParamsSchema } from '../../domains/timetable/cohort';
import {
  createGroupSchema,
  groupParamsSchema,
  updateGroupSchema,
} from '../../domains/timetable/division';
import {
  getGroupsForCohortParamsSchema,
  groupAdminSchema,
  groupResponseSchema,
  selectGroupPayloadSchema,
  selectGroupRequestSchema,
} from '../../domains/timetable/groups';
import {
  getPeriodsQuerySchema,
  periodSelectSchema,
} from '../../domains/timetable/period';
import {
  classroomSelectSchema,
  getAvailableClassroomsQuerySchema,
} from '../../domains/timetable/room';
import { subjectSelectSchema } from '../../domains/timetable/subject';
import {
  createTeacherPayload,
  getTeacherParamsSchema,
  publicTeacherSchema,
  teacherListItemSchema,
  updateTeacherPayload,
} from '../../domains/timetable/teacher';
import { filcRoute } from '../route';

/** The people and rooms that hang off a timetable: rooms, cohorts, groups, periods, subjects and teachers. */
export const peopleContract = {
  classrooms: {
    getAvailable: oc
      .route(
        filcRoute({
          description:
            'Get classrooms that are free for a given date, day and period.',
          method: 'GET',
          operationId: 'getTimetableClassroomsGetAvailable',
          path: '/timetable/classrooms/getAvailable',
          tags: ['Classroom'],
        })
      )
      .input(getAvailableClassroomsQuerySchema)
      .output(listResponse(classroomSelectSchema)),
  },
  cohorts: {
    getAllForTimetable: oc
      .route(
        filcRoute({
          description: 'Get cohorts for a given timetable from the database.',
          method: 'GET',
          operationId: 'getTimetableCohortsGetAllForTimetableByTimetableId',
          path: '/timetable/cohorts/getAllForTimetable/{timetableId}',
          tags: ['Cohort'],
        })
      )
      .input(getCohortsForTimetableParamsSchema)
      .output(listResponse(cohortSelectSchema)),
  },
  groups: {
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a group in a division.',
          method: 'POST',
          operationId: 'postTimetableGroups',
          path: '/timetable/groups',
          tags: ['Group'],
          successStatus: 201,
        })
      )
      .input(createGroupSchema)
      .output(groupAdminSchema),
    delete: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Delete a group.',
          method: 'DELETE',
          operationId: 'deleteTimetableGroupsById',
          path: '/timetable/groups/{id}',
          tags: ['Group'],
        })
      )
      .input(groupParamsSchema)
      .output(z.object({ id: z.string() })),
    getForCohort: oc
      .route(
        filcRoute({
          description:
            'Get the groups of a cohort, marking the current user selection.',
          method: 'GET',
          operationId: 'getTimetableGroupsGetForCohortByCohortId',
          path: '/timetable/groups/getForCohort/{cohortId}',
          tags: ['Group'],
        })
      )
      .input(getGroupsForCohortParamsSchema)
      .output(listResponse(groupResponseSchema)),
    select: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Select the group the current user belongs to for a division. Replaces any previous membership in that division.',
          method: 'POST',
          operationId: 'postTimetableGroupsSelect',
          path: '/timetable/groups/select',
          tags: ['Group'],
        })
      )
      .input(selectGroupRequestSchema)
      .output(selectGroupPayloadSchema),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a group.',
          method: 'PUT',
          operationId: 'putTimetableGroupsById',
          path: '/timetable/groups/{id}',
          tags: ['Group'],
        })
      )
      .input(updateGroupSchema)
      .output(groupAdminSchema),
  },
  periods: {
    getAll: oc
      .route(
        filcRoute({
          description:
            'Get all period definitions used in a given timetable, sorted by period number.',
          method: 'GET',
          operationId: 'getTimetablePeriodsGetAll',
          path: '/timetable/periods/getAll',
          tags: ['Period'],
        })
      )
      .input(getPeriodsQuerySchema)
      .output(listResponse(periodSelectSchema)),
  },
  subjects: oc
    .route(
      filcRoute({
        description: 'Get all subjects from the database.',
        method: 'GET',
        operationId: 'getTimetableSubjects',
        path: '/timetable/subjects',
        tags: ['Subject'],
      })
    )
    .output(listResponse(subjectSelectSchema)),
  teachers: {
    create: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a teacher.',
          method: 'POST',
          operationId: 'postTimetableTeachers',
          path: '/timetable/teachers',
          tags: ['Teacher'],
          successStatus: 201,
        })
      )
      .input(createTeacherPayload)
      .output(teacherListItemSchema),
    getAll: oc
      .route(
        filcRoute({
          description: 'Get all teachers from the database.',
          method: 'GET',
          operationId: 'getTimetableTeachersGetAll',
          path: '/timetable/teachers/getAll',
          tags: ['Teacher'],
        })
      )
      .output(listResponse(publicTeacherSchema)),
    list: oc
      .route(
        filcRoute({
          auth: true,
          description: 'List all teachers with their email and linked user.',
          method: 'GET',
          operationId: 'getTimetableTeachers',
          path: '/timetable/teachers',
          tags: ['Teacher'],
        })
      )
      .output(listResponse(teacherListItemSchema)),
    me: oc
      .route(
        filcRoute({
          auth: true,
          description: "Get the signed-in user's linked teacher, if any.",
          method: 'GET',
          operationId: 'getTimetableTeachersMe',
          path: '/timetable/teachers/me',
          tags: ['Teacher'],
        })
      )
      .output(publicTeacherSchema.nullable()),
    update: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a teacher email and/or linked user.',
          method: 'PATCH',
          operationId: 'patchTimetableTeachersById',
          path: '/timetable/teachers/{id}',
          tags: ['Teacher'],
        })
      )
      .input(getTeacherParamsSchema.extend(updateTeacherPayload.shape))
      .output(teacherListItemSchema),
  },
};

import { oc } from '@orpc/contract';
import z from 'zod';

import { listResponse, paginationSchema } from '../../domains/list';
import {
  copyRequirementsSchema,
  gridSchema,
  joinRequirementsSchema,
  removeCellSchema,
  requirementContractsParamsSchema,
  requirementContractsQuerySchema,
  requirementIdParamsSchema,
  requirementSchema,
  requirementWriteSchema,
  splitRequirementSchema,
  updateLessonSchema,
  upsertCellSchema,
} from '../../domains/timetable/requirement';
import { filcRoute } from '../route';

const gridQuerySchema = z.object({
  schoolYear: z.number().int().optional(),
});

const listRequirementsQuerySchema = paginationSchema.extend({
  schoolYear: z.number().int().optional(),
  cohortId: z.string().optional(),
  subjectId: z.string().optional(),
  teacherId: z.string().optional(),
});

const contractsQuerySchema = requirementContractsParamsSchema.extend(
  requirementContractsQuerySchema.shape
);

/** The M1 lesson grid: requirements, their cells and the divisions they split into. */
export const curriculumContract = {
  curriculum: {
    grid: oc
      .route(
        filcRoute({
          auth: true,
          description: 'The lesson grid for a school year.',
          method: 'GET',
          operationId: 'getTimetableCurriculumGrid',
          path: '/timetable/curriculum/grid',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(gridQuerySchema)
      .output(gridSchema),
    list: oc
      .route(
        filcRoute({
          auth: true,
          description: 'List lesson requirements.',
          method: 'GET',
          operationId: 'getTimetableCurriculum',
          path: '/timetable/curriculum',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(listRequirementsQuerySchema)
      .output(listResponse(requirementSchema)),
    upsertCell: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create or update one grid cell.',
          method: 'PUT',
          operationId: 'putTimetableCurriculumCell',
          path: '/timetable/curriculum/cell',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(upsertCellSchema)
      .output(requirementSchema),
    createLesson: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Create a lesson requirement.',
          method: 'POST',
          operationId: 'postTimetableCurriculumLessons',
          path: '/timetable/curriculum/lessons',
          tags: ['Timetable', 'Curriculum'],
          successStatus: 201,
        })
      )
      .input(requirementWriteSchema)
      .output(requirementSchema),
    updateLesson: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Update a lesson requirement.',
          method: 'PUT',
          operationId: 'putTimetableCurriculumLessonsById',
          path: '/timetable/curriculum/lessons/{id}',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(updateLessonSchema)
      .output(requirementSchema),
    deleteLesson: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Delete a lesson requirement.',
          method: 'DELETE',
          operationId: 'deleteTimetableCurriculumLessonsById',
          path: '/timetable/curriculum/lessons/{id}',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(requirementIdParamsSchema)
      .output(z.object({ id: z.uuid() })),
    copy: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Copy lesson requirements to other cohorts.',
          method: 'POST',
          operationId: 'postTimetableCurriculumCopy',
          path: '/timetable/curriculum/copy',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(copyRequirementsSchema)
      .output(
        z.object({
          created: z.number().int(),
          skipped: z.number().int(),
        })
      ),
    split: oc
      .route(
        filcRoute({
          auth: true,
          description:
            'Split a requirement into one lesson per group of a division.',
          method: 'POST',
          operationId: 'postTimetableCurriculumLessonsSplitById',
          path: '/timetable/curriculum/lessons/{id}/split',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(splitRequirementSchema)
      .output(listResponse(requirementSchema)),
    join: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Join lesson requirements into one.',
          method: 'POST',
          operationId: 'postTimetableCurriculumJoin',
          path: '/timetable/curriculum/join',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(joinRequirementsSchema)
      .output(requirementSchema),
    unjoin: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Unjoin a joint lesson requirement.',
          method: 'POST',
          operationId: 'postTimetableCurriculumLessonsUnjoinById',
          path: '/timetable/curriculum/lessons/{id}/unjoin',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(requirementIdParamsSchema)
      .output(listResponse(requirementSchema)),
    contracts: oc
      .route(
        filcRoute({
          auth: true,
          description: "A teacher's lesson requirements.",
          method: 'GET',
          operationId: 'getTimetableCurriculumContractsByTeacherId',
          path: '/timetable/curriculum/contracts/{teacherId}',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(contractsQuerySchema)
      .output(listResponse(requirementSchema)),
    removeCell: oc
      .route(
        filcRoute({
          auth: true,
          description: 'Remove one grid cell.',
          method: 'DELETE',
          operationId: 'deleteTimetableCurriculumCell',
          path: '/timetable/curriculum/cell',
          tags: ['Timetable', 'Curriculum'],
        })
      )
      .input(removeCellSchema)
      .output(z.object({ ok: z.boolean() })),
  },
};

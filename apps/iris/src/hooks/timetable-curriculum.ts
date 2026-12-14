import { parseCount } from '@filcdev/timetable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import z from 'zod';

import type { api } from '@/utils/orpc';
import { orpc } from '@/utils/orpc';

import type { MutationCallbacks } from './types';

type GridData = Awaited<ReturnType<typeof api.timetable.curriculum.grid>>;

/** An input to `curriculum.upsertCell`. */
export type UpsertCellInput = Parameters<
  typeof api.timetable.curriculum.upsertCell
>[0];

type Requirement = GridData['requirements'][number];

/** Search params of the lesson grid; kept out of the route module (Fast Refresh). */
export const lessonsSearchSchema = z.object({
  year: z.number().int().optional(),
  subject: z.string().optional(),
  class: z.string().optional(),
  teacher: z.string().optional(),
});

export type LessonsSearch = z.infer<typeof lessonsSearchSchema>;

/** The whole curriculum grid of a school year (current when omitted). */
export function useCurriculumGrid(schoolYear?: number) {
  return useQuery(
    orpc.timetable.curriculum.grid.queryOptions({
      input: schoolYear === undefined ? {} : { schoolYear },
    })
  );
}

/** Teachers with the `short` the grid shows and cycles through. */
export function useCurriculumTeachers() {
  return useQuery({
    ...orpc.timetable.teachers.getAll.queryOptions(),
    select: (data) => data.items,
  });
}

/** The three canonical weeks. */
export function useCurriculumWeeks() {
  return useQuery({
    ...orpc.timetable.settings.weeks.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Day definitions the lesson grid can pin a lesson to. */
export function useCurriculumDays() {
  return useQuery({
    ...orpc.timetable.settings.days.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Period definitions the lesson grid can pin a lesson to. */
export function useCurriculumPeriods() {
  return useQuery({
    ...orpc.timetable.settings.periods.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Every classroom the timetable knows, including imported unplaced rooms. */
export function useCurriculumClassrooms() {
  return useQuery({
    ...orpc.campus.classrooms.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Classroom categories used for the room-type requirement. */
export function useCurriculumRoomTypes() {
  return useQuery({
    ...orpc.campus.classroomTypes.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** A teacher's lesson contracts (the contracts page). */
export function useCurriculumContracts(
  teacherId: string | null,
  schoolYear?: number
) {
  return useQuery({
    ...orpc.timetable.curriculum.contracts.queryOptions({
      input: {
        teacherId: teacherId ?? '',
        ...(schoolYear === undefined ? {} : { schoolYear }),
      },
    }),
    enabled: !!teacherId,
    select: (data) => data.items,
  });
}

/** Divisions of one cohort with their groups. */
export function useDivisions(cohortId: string | null) {
  return useQuery({
    ...orpc.timetable.divisions.list.queryOptions({
      input: { cohortId: cohortId ?? '' },
    }),
    enabled: !!cohortId,
    select: (data) => data.items,
  });
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Every read that renders the grid or a contract hangs off the `curriculum`
 * family, and a split/join also moves divisions and groups, so one sweep keeps
 * all of them honest.
 */
function useInvalidateCurriculum() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.curriculum.key(),
    });
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.divisions.key(),
    });
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.groups.key(),
    });
    // The editor payload embeds requirements, divisions and groups.
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.placements.key(),
    });
  };
}

const sortedIds = (ids: string[]) => [...ids].sort().join(',');

/**
 * The optimistic half of `upsertCell`: replace the requirement with the same
 * identity, or append one. Kept pure so the grid cache update is testable.
 */
export function applyUpsert(grid: GridData, input: UpsertCellInput): GridData {
  const index = grid.requirements.findIndex(
    (requirement) =>
      requirement.subjectId === input.subjectId &&
      requirement.weekDefinitionId === input.weekDefinitionId &&
      sortedIds(requirement.cohortIds) === sortedIds(input.cohortIds) &&
      sortedIds(requirement.groupIds) === sortedIds(input.groupIds)
  );

  const previous = index === -1 ? null : (grid.requirements[index] ?? null);
  const now = new Date();
  const next: Requirement = {
    allowedClassroomIds:
      input.allowedClassroomIds ?? previous?.allowedClassroomIds ?? [],
    blockLengths: input.blockLengths,
    cohortIds: input.cohortIds,
    createdAt: previous?.createdAt ?? now,
    groupIds: input.groupIds,
    id: previous?.id ?? crypto.randomUUID(),
    minCapacity: input.minCapacity ?? previous?.minCapacity ?? null,
    notes: previous?.notes ?? null,
    pinnedDayId: previous?.pinnedDayId ?? null,
    pinnedPeriodId: previous?.pinnedPeriodId ?? null,
    priority: previous?.priority ?? 0,
    requiredRoomTypeId:
      input.requiredRoomTypeId ?? previous?.requiredRoomTypeId ?? null,
    schoolYear: previous?.schoolYear ?? grid.schoolYear,
    subjectId: input.subjectId,
    teacherIds: input.teacherIds ?? previous?.teacherIds ?? [],
    updatedAt: now,
    weekDefinitionId: input.weekDefinitionId,
  };

  if (index === -1) {
    return { ...grid, requirements: [...grid.requirements, next] };
  }
  const requirements = [...grid.requirements];
  requirements[index] = next;
  return { ...grid, requirements };
}

/** The optimistic half of `removeCell`. */
export function applyRemoveCell(
  grid: GridData,
  input: { subjectId: string; cohortId: string; weekDefinitionId?: string }
): GridData {
  return {
    ...grid,
    requirements: grid.requirements.filter(
      (requirement) =>
        !(
          requirement.subjectId === input.subjectId &&
          requirement.cohortIds.includes(input.cohortId) &&
          (input.weekDefinitionId === undefined ||
            requirement.weekDefinitionId === input.weekDefinitionId)
        )
    ),
  };
}

type UpsertContext = {
  snapshots: Array<[readonly unknown[], GridData | undefined]>;
};

/** Write one grid cell; the cache updates before the server answers. */
export function useUpsertCell({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();

  return useMutation({
    ...orpc.timetable.curriculum.upsertCell.mutationOptions(),
    onMutate: async (input): Promise<UpsertContext> => {
      await queryClient.cancelQueries({
        queryKey: orpc.timetable.curriculum.grid.key(),
      });
      const snapshots = queryClient.getQueriesData<GridData>({
        queryKey: orpc.timetable.curriculum.grid.key(),
      });
      for (const [key, data] of snapshots) {
        if (data) {
          queryClient.setQueryData(key, applyUpsert(data, input));
        }
      }
      return { snapshots };
    },
    onError: (error, _input, context) => {
      for (const [key, data] of context?.snapshots ?? []) {
        queryClient.setQueryData(key, data);
      }
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      onSaved?.();
    },
    onSettled: () => {
      invalidate();
    },
  });
}

/** Delete every requirement behind one cell. */
export function useRemoveCell({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();

  return useMutation({
    ...orpc.timetable.curriculum.removeCell.mutationOptions(),
    onMutate: async (input) => {
      await queryClient.cancelQueries({
        queryKey: orpc.timetable.curriculum.grid.key(),
      });
      const snapshots = queryClient.getQueriesData<GridData>({
        queryKey: orpc.timetable.curriculum.grid.key(),
      });
      for (const [key, data] of snapshots) {
        if (data) {
          queryClient.setQueryData(key, applyRemoveCell(data, input));
        }
      }
      return { snapshots };
    },
    onError: (error, _input, context) => {
      for (const [key, data] of context?.snapshots ?? []) {
        queryClient.setQueryData(key, data);
      }
      toast.error(errorMessage(error, t('timetable.lessons.errors.delete')));
    },
    onSuccess: () => {
      onSaved?.();
    },
    onSettled: () => {
      invalidate();
    },
  });
}

/** Create a requirement from the lesson dialog. */
export function useCreateLesson({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.createLesson.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Update a requirement from the lesson dialog or the top panel. */
export function useUpdateLesson({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.updateLesson.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Delete one requirement (a part, a whole cell, or one side of a join). */
export function useDeleteLesson({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.deleteLesson.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.delete')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Split a whole-class requirement into one requirement per group. */
export function useSplitLesson({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.split.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Merge requirements of one subject into one joined lesson. */
export function useJoinLessons({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.join.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Turn a joined requirement back into one requirement per cohort. */
export function useUnjoinLesson({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.unjoin.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Copy requirements to other cohorts. */
export function useCopyLessons({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.curriculum.copy.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Create a division with its first groups. */
export function useCreateDivision({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.divisions.create.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.errors.save')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Save a division's full desired state (names, order, groups). */
export function useUpdateDivision({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.divisions.update.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.divisionConflict')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Delete a division (refused with CONFLICT while a requirement uses it). */
export function useDeleteDivision({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateCurriculum();
  return useMutation({
    ...orpc.timetable.divisions.delete.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.lessons.divisionConflict')));
    },
    onSuccess: () => {
      invalidate();
      onSaved?.();
    },
  });
}

/** Parse a count editor value, or the message to show under it. */
export function parseCountInput(
  value: string
): { blocks: number[]; error: null } | { blocks: null; error: string } {
  try {
    return { blocks: parseCount(value), error: null };
  } catch {
    return { blocks: null, error: 'invalid' };
  }
}

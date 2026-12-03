import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { sortCohorts } from '@/utils/cohort';
import { api, orpc } from '@/utils/orpc';

import type { MutationCallbacks } from './types';

type TimetablesResponse = Awaited<
  ReturnType<typeof api.timetable.timetables.list>
>['items'];

export type TimetableRow = TimetablesResponse[number];

type CohortsData = Awaited<
  ReturnType<typeof api.timetable.cohorts.getAllForTimetable>
>['items'];

/** All timetables. */
export function useTimetables() {
  return useQuery({
    ...orpc.timetable.timetables.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Active timetable (when the user has no cohort) plus the cohort options. */
export function useCohortSelector(userCohortId: string | null) {
  const activeTimetableQuery = useQuery({
    ...orpc.timetable.timetables.latestValid.queryOptions(),
    enabled: !userCohortId,
  });

  const timetableId = userCohortId ?? activeTimetableQuery.data?.id ?? null;

  const cohortQuery = useQuery({
    enabled: !!timetableId,
    queryFn: async (): Promise<CohortsData> => {
      if (!timetableId) {
        throw new Error('Failed to load cohorts');
      }
      return sortCohorts(
        (userCohortId
          ? await api.cohort.cohort()
          : await api.timetable.cohorts.getAllForTimetable({ timetableId })
        ).items
      );
    },
    // One key for either branch: the payload is a cohort list, scoped to the
    // timetable the selector is showing.
    queryKey: [...orpc.cohort.cohort.key(), timetableId],
  });

  return { activeTimetableQuery, cohortQuery };
}

/** Preview of what deleting a timetable would remove. */
export function useDeletePreview(timetableId: string | null | undefined) {
  return useQuery({
    ...orpc.timetable.timetables.previewDelete.queryOptions({
      input: { id: timetableId ?? '' },
    }),
    enabled: !!timetableId,
  });
}

/**
 * Everything a timetable write can move: the timetables themselves, the public
 * teacher list and the admin one, and every lesson view (all but the cohorts
 * live under the `timetable` family, so one sweep covers them).
 */
function useInvalidateTimetableGraph() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: orpc.timetable.key() });
    queryClient.invalidateQueries({ queryKey: orpc.cohort.cohort.key() });
  };
}

/** Update a timetable's name or validity window. */
export function useUpdateTimetable({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.update.mutationOptions({
      onError: () => {
        toast.error(t('timetable.updateError'));
      },
      onSuccess: () => {
        toast.success(t('timetable.updateSuccess'));
        queryClient.invalidateQueries({
          queryKey: orpc.timetable.timetables.list.key(),
        });
        onSaved?.();
      },
    })
  );
}

/** Delete a timetable and everything hanging off it. */
export function useDeleteTimetable({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateTimetableGraph();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.delete.mutationOptions({
      onError: () => {
        toast.error(t('timetable.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('timetable.deleteSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

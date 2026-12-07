import { ERROR_CODE } from '@filcdev/api/errors';
import { isDefinedError } from '@orpc/client';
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
  const invalidate = useInvalidateTimetableGraph();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.update.mutationOptions({
      onError: () => {
        toast.error(t('timetable.updateError'));
      },
      onSuccess: () => {
        toast.success(t('timetable.updateSuccess'));
        invalidate();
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

type TimetableMutationCallbacks = {
  /** The created row, so the caller can open it in the editor. */
  onSaved?: (timetable: TimetableRow) => void;
};

/** Fork a published or archived timetable into a new draft. */
export function useCreateTimetableDraft({
  onSaved,
}: TimetableMutationCallbacks = {}) {
  const invalidate = useInvalidateTimetableGraph();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.createDraft.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('timetable.createDraftError'));
      },
      onSuccess: (created) => {
        toast.success(t('timetable.createDraftSuccess'));
        invalidate();
        onSaved?.(created);
      },
    })
  );
}

/** Copy any timetable into an independent draft. */
export function useDuplicateTimetable({
  onSaved,
}: TimetableMutationCallbacks = {}) {
  const invalidate = useInvalidateTimetableGraph();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.duplicate.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('timetable.duplicateError'));
      },
      onSuccess: (created) => {
        toast.success(t('timetable.duplicateSuccess'));
        invalidate();
        onSaved?.(created);
      },
    })
  );
}

type PublishCallbacks = {
  /** A strict violation refused the publish; show the violation list. */
  onConflict?: () => void;
  onSaved?: () => void;
};

/** Publish a draft; CONFLICT means strict violations unless `force` is set. */
export function usePublishTimetable({
  onConflict,
  onSaved,
}: PublishCallbacks = {}) {
  const invalidate = useInvalidateTimetableGraph();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.publish.mutationOptions({
      onError: (error) => {
        if (isDefinedError(error) && error.code === ERROR_CODE.CONFLICT) {
          onConflict?.();
          return;
        }
        toast.error(error.message || t('timetable.publishError'));
      },
      onSuccess: () => {
        toast.success(t('timetable.publishSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

function saveDownloadedFile(file: File) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.download = file.name;
  anchor.href = url;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Download the timetable as the KRÉTA Excel sheet. */
export function useExportKretaTimetable() {
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.exportKreta.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('timetable.exportError'));
      },
      onSuccess: (file) => {
        saveDownloadedFile(file);
        toast.success(t('timetable.exportSuccess'));
      },
    })
  );
}

/** Download the timetable as aSc 2012 XML. */
export function useExportAscTimetable() {
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.timetables.exportAsc.mutationOptions({
      onError: (error) => {
        toast.error(error.message || t('timetable.exportError'));
      },
      onSuccess: (file) => {
        saveDownloadedFile(file);
        toast.success(t('timetable.exportSuccess'));
      },
    })
  );
}

/** Names that do not match the KRÉTA dictionaries. */
export function useNameReport(timetableId: string | null | undefined) {
  return useQuery({
    ...orpc.timetable.timetables.nameReport.queryOptions({
      input: { id: timetableId ?? '' },
    }),
    enabled: !!timetableId,
  });
}

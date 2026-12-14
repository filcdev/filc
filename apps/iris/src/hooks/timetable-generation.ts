import { ERROR_CODE } from '@filcdev/api/errors';
import { isDefinedError } from '@orpc/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { api } from '@/utils/orpc';
import { orpc } from '@/utils/orpc';

export type GenerationRun = Awaited<
  ReturnType<typeof api.timetable.generation.get>
>;
export type GenerationResult = Awaited<
  ReturnType<typeof api.timetable.generation.result>
>;
export type StartGenerationInput = Parameters<
  typeof api.timetable.generation.start
>[0];

/** One run, polled while it is queued or running. */
export function useGenerationRun(id: string | null) {
  return useQuery({
    ...orpc.timetable.generation.get.queryOptions({
      input: { id: id ?? '' },
    }),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'queued' || status === 'running' ? 1_000 : false;
    },
  });
}

/** The placements of a finished run, for the editor preview. */
export function useGenerationResult(id: string | null, enabled: boolean) {
  return useQuery({
    ...orpc.timetable.generation.result.queryOptions({
      input: { id: id ?? '' },
    }),
    enabled: Boolean(id) && enabled,
  });
}

type StartCallbacks = {
  onStarted?: (run: GenerationRun) => void;
};

function useGenerationInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.generation.key(),
    });
  };
}

/** Start a normal generation run. */
export function useStartGeneration({ onStarted }: StartCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useGenerationInvalidate();
  return useMutation(
    orpc.timetable.generation.start.mutationOptions({
      onError: () =>
        toast.error(t('timetable.timetable.generation.startError')),
      onSuccess: (run) => {
        invalidate();
        onStarted?.(run);
      },
    })
  );
}

/** Start the short test run behind F5. */
export function useTestGeneration({ onStarted }: StartCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useGenerationInvalidate();
  return useMutation(
    orpc.timetable.generation.test.mutationOptions({
      onError: () =>
        toast.error(t('timetable.timetable.generation.startError')),
      onSuccess: (run) => {
        invalidate();
        onStarted?.(run);
      },
    })
  );
}

export function useCancelGeneration() {
  const { t } = useTranslation();
  const invalidate = useGenerationInvalidate();
  return useMutation(
    orpc.timetable.generation.cancel.mutationOptions({
      onError: () =>
        toast.error(t('timetable.timetable.generation.cancelError')),
      onSuccess: () => invalidate(),
    })
  );
}

type ApplyCallbacks = {
  onSaved?: () => void;
  onStale?: () => void;
};

/** Write a finished run onto the draft. Nothing changes before this call. */
export function useApplyGeneration({ onSaved, onStale }: ApplyCallbacks = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation(
    orpc.timetable.generation.apply.mutationOptions({
      onError: (error) => {
        if (isDefinedError(error) && error.code === ERROR_CODE.CONFLICT) {
          onStale?.();
          return;
        }
        toast.error(t('timetable.timetable.generation.applyError'));
      },
      onSuccess: () => {
        toast.success(t('timetable.timetable.generation.applySuccess'));
        queryClient.invalidateQueries({
          queryKey: orpc.timetable.placements.getForTimetable.key(),
        });
        queryClient.invalidateQueries({
          queryKey: orpc.timetable.generation.key(),
        });
        queryClient.invalidateQueries({
          queryKey: orpc.timetable.timetables.key(),
        });
        onSaved?.();
      },
    })
  );
}

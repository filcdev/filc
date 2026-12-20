import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import { ERROR_CODE } from '@filcdev/kernel/contracts/errors';
import { isDefinedError } from '@orpc/client';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import type { navigatorContract } from '../contract';
import type { MutationCallbacks } from './types';

/**
 * A room row as the campus list returns it. The list also carries the rooms the
 * timetable imported, and those have no campus capacity or type until someone
 * places them on the map: only the graph normalizes those two away.
 */
export type { ClassroomRow } from '../schemas';

export type NavigatorApi = ContractRouterClient<{
  navigator: typeof navigatorContract;
}>;

export type NavigatorOrpc = ReturnType<
  typeof createTanstackQueryUtils<NavigatorApi>
>;

const useRuntime = () => getIrisRuntime<NavigatorOrpc, NavigatorApi>();

/** The whole campus in one payload; the canvas builds its scene from this. */
export function useNavigatorGraph() {
  const { orpc } = useRuntime();
  return useQuery(orpc.navigator.graph.queryOptions());
}

/** All campus buildings. */
export function useBuildings() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.buildings.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All classroom categories. */
export function useClassroomTypes() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.classroomTypes.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All classrooms, including the ones the campus has not placed yet. */
export function useClassrooms() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.classrooms.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All corridor segments. */
export function useCorridors() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.corridors.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All lift shafts. */
export function useLifts() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.lifts.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All staircases. */
export function useStairs() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.stairs.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** Every translation row (auth-only admin view). */
export function useNavigatorTranslations() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.translations.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** Languages that currently have at least one translation row. */
export function useAvailableLanguages() {
  const { orpc } = useRuntime();
  return useQuery({
    ...orpc.navigator.translations.available.queryOptions(),
    select: (payload) => payload.items,
  });
}

/**
 * Invalidate the campus graph and an arbitrary set of navigator collections.
 * Every such write changes the graph's shape, so the graph key always goes.
 */
function useInvalidateNavigator() {
  const { orpc } = useRuntime();
  const queryClient = useQueryClient();
  return (keys: readonly (readonly unknown[])[]) => {
    void queryClient.invalidateQueries({
      queryKey: orpc.navigator.graph.key(),
    });
    for (const key of keys) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

/** Create a building; the campus graph gains a new building node. */
export function useCreateBuilding({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.buildings.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.navigator.buildings.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a building's name, description or origin. */
export function useUpdateBuilding({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.buildings.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.navigator.buildings.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a building. Corridors, lifts and stairs cascade at the database; the
 *  rooms do not (deleting them also means cleaning up timetable references), so
 *  the backend answers 409 ("Building still has rooms; delete them first") while
 *  any room is still attached. */
export function useDeleteBuilding({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.buildings.delete.mutationOptions({
      onError: (error) => {
        // The 409 ("Building still has rooms; delete them first") is the
        // expected refusal; show it translated, fall back to backend otherwise.
        toast.error(
          isDefinedError(error) && error.code === ERROR_CODE.CONFLICT
            ? t('navigator.deleteConflictError')
            : error.message || t('navigator.deleteError')
        );
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([
          orpc.navigator.buildings.list.key(),
          orpc.navigator.classrooms.list.key(),
          orpc.navigator.corridors.list.key(),
          orpc.navigator.lifts.list.key(),
          orpc.navigator.stairs.list.key(),
        ]);
        onSaved?.();
      },
    })
  );
}

/** Create a classroom category. */
export function useCreateClassroomType({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.classroomTypes.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.navigator.classroomTypes.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a classroom category. */
export function useUpdateClassroomType({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.classroomTypes.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.navigator.classroomTypes.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a category; rejected with a conflict while classrooms still use it. */
export function useDeleteClassroomType({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.classroomTypes.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([
          orpc.navigator.classroomTypes.list.key(),
          orpc.navigator.classrooms.list.key(),
        ]);
        onSaved?.();
      },
    })
  );
}

/** Create a classroom. */
export function useCreateClassroom({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.classrooms.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.navigator.classrooms.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a classroom. */
export function useUpdateClassroom({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.classrooms.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.navigator.classrooms.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a classroom. */
export function useDeleteClassroom({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.classrooms.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([orpc.navigator.classrooms.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Create a corridor segment. */
export function useCreateCorridor({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.corridors.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.navigator.corridors.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a corridor segment. */
export function useUpdateCorridor({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.corridors.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.navigator.corridors.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a corridor segment. */
export function useDeleteCorridor({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.corridors.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([orpc.navigator.corridors.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Create a lift shaft. */
export function useCreateLift({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.lifts.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.navigator.lifts.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a lift shaft. */
export function useUpdateLift({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.lifts.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.navigator.lifts.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a lift shaft. */
export function useDeleteLift({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.lifts.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([orpc.navigator.lifts.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Create a staircase. */
export function useCreateStair({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.stairs.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.navigator.stairs.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a staircase. */
export function useUpdateStair({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.stairs.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.navigator.stairs.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a staircase. */
export function useDeleteStair({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.stairs.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([orpc.navigator.stairs.list.key()]);
        onSaved?.();
      },
    })
  );
}

function useInvalidateTranslations() {
  const { orpc } = useRuntime();
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({
      queryKey: orpc.navigator.translations.list.key(),
    });
  };
}

/** Create or replace one codename across every provided language. */
export function useSaveNavigatorTranslation({
  onSaved,
}: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateTranslations();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.translations.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.translations.saveError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.translations.saveSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Update one codename's text in one language. */
export function useUpdateNavigatorTranslation({
  onSaved,
}: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateTranslations();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.translations.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.translations.saveError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.translations.saveSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Delete one codename's text in one language. */
export function useDeleteNavigatorTranslation({
  onSaved,
}: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateTranslations();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.translations.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.translations.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.translations.deleteSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** The multipart body the import endpoint accepts. */
export type NavigatorImportPayload = Parameters<
  NavigatorApi['navigator']['import']
>[0];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Download the full navigator data as a JSON file. Not a React hook: the
 * caller drives the busy state and surfaces errors via a toast.
 */
export async function exportNavigatorJson(): Promise<void> {
  const { api } = getIrisRuntime<NavigatorOrpc, NavigatorApi>();
  const exportFile = await api.navigator.export();
  downloadBlob(
    exportFile,
    `navigator-export-${new Date().toISOString().slice(0, 10)}.json`
  );
}

/** Insert or update all navigator data from an export JSON file. */
export function useImportNavigator({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = useRuntime();
  const invalidate = useInvalidateNavigator();
  const { t } = useTranslation();
  return useMutation(
    orpc.navigator.import.mutationOptions({
      onError: () => {
        toast.error(t('navigator.transfer.importError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.transfer.importSuccess'));
        invalidate([
          orpc.navigator.buildings.list.key(),
          orpc.navigator.classroomTypes.list.key(),
          orpc.navigator.classrooms.list.key(),
          orpc.navigator.corridors.list.key(),
          orpc.navigator.lifts.list.key(),
          orpc.navigator.stairs.list.key(),
          orpc.navigator.translations.list.key(),
          orpc.navigator.translations.available.key(),
        ]);
        onSaved?.();
      },
    })
  );
}

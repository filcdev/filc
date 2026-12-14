import { ERROR_CODE } from '@filcdev/api/errors';
import { isDefinedError } from '@orpc/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/utils/orpc';

import type { MutationCallbacks } from './types';

/**
 * A room row as the campus list returns it. The list also carries the rooms the
 * timetable imported, and those have no campus capacity or type until someone
 * places them on the map: only the graph normalizes those two away.
 */
export type { ClassroomRow } from '@filcdev/api/domains/campus/classroom';

/** All campus buildings. */
export function useBuildings() {
  return useQuery({
    ...orpc.campus.buildings.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All classroom categories. */
export function useClassroomTypes() {
  return useQuery({
    ...orpc.campus.classroomTypes.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** All classrooms, including the ones the campus has not placed yet. */
export function useClassrooms() {
  return useQuery({
    ...orpc.campus.classrooms.list.queryOptions(),
    select: (payload) => payload.items,
  });
}

/**
 * Invalidate the campus graph and an arbitrary set of collections. Every
 * campus write changes the graph's shape, so the graph key always goes.
 */
function useInvalidateCampus() {
  const queryClient = useQueryClient();
  return (keys: readonly (readonly unknown[])[]) => {
    queryClient.invalidateQueries({ queryKey: orpc.navigator.graph.key() });
    // The editor payload embeds classrooms and classroom types.
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.placements.key(),
    });
    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

/** Create a building; the campus graph gains a new building node. */
export function useCreateBuilding({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.buildings.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.campus.buildings.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a building's name, description or origin. */
export function useUpdateBuilding({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.buildings.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.campus.buildings.list.key()]);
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
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.buildings.delete.mutationOptions({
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
          orpc.campus.buildings.list.key(),
          orpc.campus.classrooms.list.key(),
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
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.classroomTypes.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.campus.classroomTypes.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a classroom category. */
export function useUpdateClassroomType({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.classroomTypes.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.campus.classroomTypes.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a category; rejected with a conflict while classrooms still use it. */
export function useDeleteClassroomType({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.classroomTypes.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([
          orpc.campus.classroomTypes.list.key(),
          orpc.campus.classrooms.list.key(),
        ]);
        onSaved?.();
      },
    })
  );
}

/** Create a classroom. */
export function useCreateClassroom({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.classrooms.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.createError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.createSuccess'));
        invalidate([orpc.campus.classrooms.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Update a classroom. */
export function useUpdateClassroom({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.classrooms.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.updateError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.updateSuccess'));
        invalidate([orpc.campus.classrooms.list.key()]);
        onSaved?.();
      },
    })
  );
}

/** Delete a classroom. */
export function useDeleteClassroom({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateCampus();
  const { t } = useTranslation();
  return useMutation(
    orpc.campus.classrooms.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('navigator.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('navigator.deleteSuccess'));
        invalidate([orpc.campus.classrooms.list.key()]);
        onSaved?.();
      },
    })
  );
}

import type { ConstraintKind } from '@filcdev/timetable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { MutationCallbacks } from '@/hooks/types';
import { type api, orpc } from '@/utils/orpc';

/** A configured relation row. */
export type ConstraintItem = Awaited<
  ReturnType<typeof api.timetable.constraints.list>
>['items'][number];

/** An input to `constraints.create`. */
export type ConstraintWriteInput = Parameters<
  typeof api.timetable.constraints.create
>[0];

export type ConstraintScopeType = ConstraintItem['scopeType'];

export type ConstraintFilters = {
  kind?: ConstraintKind;
  scopeType?: ConstraintScopeType;
  scopeId?: string;
};

type EditorPayload = Awaited<
  ReturnType<typeof api.timetable.placements.getForTimetable>
>;

/** The reference data the dialog's id pickers and the list's summaries read. */
export type ConstraintReference = {
  cohorts: EditorPayload['cohorts'];
  subjects: EditorPayload['subjects'];
  teachers: EditorPayload['teachers'];
  classrooms: EditorPayload['classrooms'];
  days: EditorPayload['days'];
  weeks: EditorPayload['weeks'];
  requirements: EditorPayload['requirements'];
};

const EMPTY_REFERENCE: ConstraintReference = {
  classrooms: [],
  cohorts: [],
  days: [],
  requirements: [],
  subjects: [],
  teachers: [],
  weeks: [],
};

export function useConstraints(filters: ConstraintFilters = {}) {
  const input: ConstraintFilters = {};
  if (filters.kind) {
    input.kind = filters.kind;
  }
  if (filters.scopeType) {
    input.scopeType = filters.scopeType;
  }
  if (filters.scopeId) {
    input.scopeId = filters.scopeId;
  }

  return useQuery({
    ...orpc.timetable.constraints.list.queryOptions({ input }),
    select: (data) => data.items,
  });
}

/**
 * Days, weeks, cohorts, teachers, subjects, rooms and requirements for the
 * relation form. They come from a timetable's editor payload because the day
 * list has no standalone read yet; the editor payload is the same reference
 * set the constraints table is applied to.
 */
export function useConstraintReference() {
  const timetablesQuery = useQuery({
    ...orpc.timetable.timetables.list.queryOptions(),
    select: (data) => data.items,
  });

  const timetableId = useMemo(() => {
    const items = timetablesQuery.data ?? [];
    return (items.find((item) => item.status === 'draft') ?? items[0])?.id;
  }, [timetablesQuery.data]);

  const payloadQuery = useQuery({
    ...orpc.timetable.placements.getForTimetable.queryOptions({
      input: { timetableId: timetableId ?? '' },
    }),
    enabled: Boolean(timetableId),
  });

  return {
    data: payloadQuery.data ?? EMPTY_REFERENCE,
    isLoading:
      timetablesQuery.isLoading ||
      (Boolean(timetableId) && payloadQuery.isLoading),
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function useInvalidateRelations() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.constraints.key(),
    });
    // The editor payload embeds the constraint rows.
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.placements.key(),
    });
  };
}

export function useCreateConstraint({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateRelations();
  return useMutation({
    ...orpc.timetable.constraints.create.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.relations.errors.create')));
    },
    onSuccess: () => {
      toast.success(t('timetable.relations.saved'));
      invalidate();
      onSaved?.();
    },
  });
}

export function useUpdateConstraint({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateRelations();
  return useMutation({
    ...orpc.timetable.constraints.update.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.relations.errors.update')));
    },
    onSuccess: () => {
      toast.success(t('timetable.relations.saved'));
      invalidate();
      onSaved?.();
    },
  });
}

export function useDeleteConstraint({ onSaved }: MutationCallbacks = {}) {
  const { t } = useTranslation();
  const invalidate = useInvalidateRelations();
  return useMutation({
    ...orpc.timetable.constraints.delete.mutationOptions(),
    onError: (error) => {
      toast.error(errorMessage(error, t('timetable.relations.errors.delete')));
    },
    onSuccess: () => {
      toast.success(t('timetable.relations.deleted'));
      invalidate();
      onSaved?.();
    },
  });
}
